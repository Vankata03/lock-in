import {
    Component,
    Show,
    createEffect,
    createSignal,
    on,
    onCleanup,
} from "solid-js";
import { isTauri } from "@tauri-apps/api/core";
import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
import {
    INGAME_WINDOW_LABEL,
    inGameWindowAction,
    inGameWindowUrl,
} from "@draftgap/core/src/ingame/window-lifecycle";
import { useLolClient } from "../contexts/LolClientContext";

async function openInGameWindow(gameId: number | undefined) {
    const existing = await WebviewWindow.getByLabel(INGAME_WINDOW_LABEL);
    if (existing) return existing;
    // A normal window: decorated, not transparent, not always on top, and it
    // does not take focus from the game when it opens.
    const win = new WebviewWindow(INGAME_WINDOW_LABEL, {
        url: inGameWindowUrl(gameId),
        title: "WPA Helper · In game",
        width: 400,
        height: 680,
        resizable: true,
        decorations: true,
        transparent: false,
        alwaysOnTop: false,
        focus: false,
        useHttpsScheme: true,
    });
    return await new Promise<WebviewWindow | null>((resolve) => {
        void win.once("tauri://created", () => resolve(win));
        void win.once("tauri://error", () => resolve(null));
    });
}

async function closeInGameWindow() {
    const existing = await WebviewWindow.getByLabel(INGAME_WINDOW_LABEL);
    await existing?.close();
}

/**
 * Opens the in-game window when a game starts and closes it when the game is
 * over. If the Player closes it during the game, a button reopens it.
 * Desktop only.
 */
export const InGameWindowLauncher: Component = () => (
    <Show when={isTauri()}>
        <Launcher />
    </Show>
);

const Launcher: Component = () => {
    const { gameflowPhase, gameflowSession } = useLolClient();
    const [open, setOpen] = createSignal(false);
    const gameId = () => gameflowSession()?.gameData?.gameId;
    let unlistenDestroyed: (() => void) | undefined;
    // Opened automatically once per game, so closing it by hand sticks.
    let autoOpened = false;

    const show = async () => {
        const win = await openInGameWindow(gameId());
        if (!win) return;
        setOpen(true);
        unlistenDestroyed?.();
        unlistenDestroyed = await win.once("tauri://destroyed", () =>
            setOpen(false),
        );
    };

    createEffect(
        on(gameflowPhase, (phase) => {
            const action = inGameWindowAction(phase);
            if (action === "open" && !autoOpened) {
                autoOpened = true;
                void show();
            } else if (action === "close") {
                autoOpened = false;
                void closeInGameWindow().then(() => setOpen(false));
            }
        }),
    );
    onCleanup(() => unlistenDestroyed?.());

    return (
        <Show when={inGameWindowAction(gameflowPhase()) === "open" && !open()}>
            <button
                class="fixed bottom-3 right-3 z-50 rounded-lg bg-amber-300 text-neutral-950 text-sm font-medium px-3 py-2 shadow-lg hover:bg-amber-200"
                onClick={() => void show()}
            >
                Open in-game window
            </button>
        </Show>
    );
};
