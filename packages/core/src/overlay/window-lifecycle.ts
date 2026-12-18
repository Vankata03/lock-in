// When the main window opens or closes the in-game overlay, by LCU gameflow phase.

export const OVERLAY_WINDOW_LABEL = "overlay";

const CLOSE_PHASES = new Set([
    "WaitingForStats",
    "PreEndOfGame",
    "EndOfGame",
    "None",
]);

/**
 * - `open`: a game is running.
 * - `close`: the game is over or there is no game.
 * - `keep`: anything else (unknown phase, client not connected, lobby,
 *   reconnect); leave the overlay as it is.
 */
export function overlayAction(phase: string | undefined) {
    if (phase === "InProgress") return "open" as const;
    if (phase !== undefined && CLOSE_PHASES.has(phase)) return "close" as const;
    return "keep" as const;
}
