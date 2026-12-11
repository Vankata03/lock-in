/**
 * Where League client state comes from: pushed WebSocket events while the
 * Rust bridge is connected, HTTP polling otherwise.
 */
export type ClientDataSource = "events" | "polling" | "off";

/** Mirrors the frontend `ClientState` values. */
export type ClientStateName =
    | "NotFound"
    | "MainMenu"
    | "InChampSelect"
    | "Disabled";

export function getClientDataSource(input: {
    isDesktop: boolean;
    /** The event bridge could be subscribed to (`listen` worked). */
    bridgeAvailable: boolean;
    wsConnected: boolean;
}): ClientDataSource {
    if (!input.isDesktop) return "off";
    if (input.bridgeAvailable && input.wsConnected) return "events";
    return "polling";
}

/**
 * Delay between ticks of the client loop, the same as before the WebSocket
 * bridge existed. With events the tick makes no champ select request; it
 * re-applies the last pushed session, so the draft heals itself the same way
 * polling did (for example when a pick was dropped because the dataset had
 * not loaded yet).
 */
export const POLL_INTERVAL_MS: Record<ClientStateName, number> = {
    MainMenu: 1000,
    InChampSelect: 500,
    NotFound: 2000,
    Disabled: 2000,
};

/** Whether a tick fetches the champ select session over HTTP. */
export function shouldPollChampSelect(source: ClientDataSource) {
    return source === "polling";
}

/** Phases in which the lobby can change from one tick to the next. */
const LOBBY_PHASES = new Set(["Lobby", "Matchmaking", "ReadyCheck"]);

/**
 * Which gameflow reads a polling tick should make, beyond the phase itself
 * (read every tick). The gameflow session is refetched when the phase
 * changes; the lobby when the phase changes and on every tick while it can
 * change (lobby, queue, ready check).
 */
export function getFallbackReads(
    previousPhase: string | undefined,
    phase: string | undefined,
) {
    const phaseChanged = previousPhase !== phase;
    return {
        gameflowSession: phaseChanged,
        lobby: phaseChanged || (phase !== undefined && LOBBY_PHASES.has(phase)),
    };
}
