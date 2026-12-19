import { Component, Show, createEffect, on } from "solid-js";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { overlayAction } from "@lockin/core/src/overlay/window-lifecycle";
import { useLolClient } from "../contexts/LolClientContext";
import { useUser } from "../contexts/UserContext";

/**
 * Opens the in-game overlay when a game starts and closes it when the game
 * is over, or as soon as the Player turns it off in Settings. Desktop only;
 * the overlay itself is Windows only.
 */
export const OverlayLauncher: Component = () => (
    <Show when={isTauri()}>
        <Launcher />
    </Show>
);

const Launcher: Component = () => {
    const { gameflowPhase } = useLolClient();
    const { config } = useUser();

    createEffect(
        on([gameflowPhase, () => config.overlayEnabled], ([phase, enabled]) => {
            const action = enabled ? overlayAction(phase) : "close";
            if (action === "open")
                void invoke("overlay_open").catch((e) =>
                    console.error("overlay_open", e),
                );
            else if (action === "close")
                void invoke("overlay_close").catch((e) =>
                    console.error("overlay_close", e),
                );
        }),
    );

    return null;
};
