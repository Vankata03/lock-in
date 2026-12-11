// When the main window opens or closes the in-game window, by LCU gameflow phase.

export const INGAME_WINDOW_LABEL = "ingame";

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
 *   reconnect); leave the window as it is.
 */
export function inGameWindowAction(phase: string | undefined) {
    if (phase === "InProgress") return "open" as const;
    if (phase !== undefined && CLOSE_PHASES.has(phase)) return "close" as const;
    return "keep" as const;
}

/** Page the in-game window loads, relative to the app root. */
export function inGameWindowUrl(gameId: number | undefined) {
    return gameId !== undefined
        ? `ingame.html?gameId=${encodeURIComponent(String(gameId))}`
        : "ingame.html";
}

/** The `gameId` query parameter, or undefined when absent or invalid. */
export function gameIdFromSearch(search: string) {
    const raw = new URLSearchParams(search).get("gameId");
    if (!raw) return undefined;
    const id = Number(raw);
    return Number.isSafeInteger(id) && id > 0 ? id : undefined;
}
