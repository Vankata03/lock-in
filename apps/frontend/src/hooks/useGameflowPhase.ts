import { createSignal, onCleanup, onMount, useContext } from "solid-js";
import { getGameflowPhase } from "../api/lcu-api";
import { LolClientContext } from "../contexts/LolClientContext";
import { useMedia } from "./useMedia";

const POLL_MS = 2000;

/**
 * The League client's game phase ("Lobby", "ChampSelect", "InProgress", "EndOfGame", ...).
 * Undefined when the client is not running or this is not the desktop app.
 *
 * Inside `LolClientProvider` this reads the context (WebSocket events with a
 * polling fallback); outside it, the hook polls on its own.
 */
export function useGameflowPhase() {
    const lolClient = useContext(LolClientContext);
    if (lolClient) return lolClient.gameflowPhase;

    const { isDesktop } = useMedia();
    const [phase, setPhase] = createSignal<string | undefined>();

    onMount(() => {
        if (!isDesktop) return;
        let timer: ReturnType<typeof setTimeout> | undefined;
        let stopped = false;
        const poll = async () => {
            try {
                setPhase((await getGameflowPhase()) ?? undefined);
            } catch {
                setPhase(undefined);
            }
            if (!stopped) timer = setTimeout(poll, POLL_MS);
        };
        void poll();
        onCleanup(() => {
            stopped = true;
            clearTimeout(timer);
        });
    });

    return phase;
}
