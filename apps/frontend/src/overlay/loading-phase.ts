import {
    type LiveAllGameData,
    hasGameStarted,
} from "@lockin/core/src/client/live-client";

/**
 * One missing answer is not a loading screen: the game can be slow to answer
 * when Lock-In starts in the middle of it.
 */
const MISSES = 2;

/**
 * The board never stays longer, so it cannot cover a running game whose API
 * does not answer.
 */
export const MAX_LOADING_MS = 3 * 60_000;

/** Tells the loading screen from the game, by the answers of the live game API. */
export function createLoadingPhase() {
    let misses = 0;
    let since: number | undefined;
    let over = false;
    return {
        /** Takes the newest answer; true while the game is loading. */
        update(data: LiveAllGameData | null, now: number) {
            since ??= now;
            if (hasGameStarted(data) || now - since > MAX_LOADING_MS)
                over = true;
            misses++;
            return !over && misses >= MISSES;
        },
        /** The game started. A later gap in the answers changes nothing. */
        over: () => over,
    };
}
