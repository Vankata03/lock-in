/** The `timer` field of an LCU champion select session. */
export type ChampSelectTimer = {
    /** Milliseconds left in the phase at `internalNowInEpochMs`. */
    adjustedTimeLeftInPhase: number;
    /** Client time (epoch ms) at which `adjustedTimeLeftInPhase` was measured. */
    internalNowInEpochMs: number;
    isInfinite: boolean;
    /** "PLANNING", "BAN_PICK", "FINALIZATION", "GAME_STARTING" or "" outside champion select. */
    phase: string;
    totalTimeInPhase?: number;
};

/** The action fields the timer needs to tell whose turn it is. */
export type TimerAction = {
    actorCellId: number;
    completed: boolean;
    isInProgress: boolean;
    type: string;
};

export type TimerSession = {
    actions: TimerAction[][];
    localPlayerCellId: number;
    timer: ChampSelectTimer;
};

/**
 * Above this gap between the client's clock and ours, `internalNowInEpochMs`
 * is not trusted and the time the update arrived is used instead.
 */
export const CLOCK_SKEW_LIMIT_MS = 60_000;

/** The Player's own pick is "urgent" in its last ten seconds. */
export const URGENT_PICK_MS = 10_000;

/**
 * Identifies one timer update. The client sends the same timer again with
 * every session event; only a new key means the countdown was reset.
 */
export function timerUpdateKey(timer: ChampSelectTimer) {
    return `${timer.phase}|${timer.internalNowInEpochMs}|${timer.adjustedTimeLeftInPhase}`;
}

/**
 * Epoch ms at which the current phase ends, computed from one timer update.
 * `receivedAtMs` is our clock when the update first arrived. The client and
 * the app run on the same machine, so the client's own timestamp is used when
 * it is close to ours; otherwise the arrival time is the base.
 * Undefined when the phase has no end (infinite timer or no phase).
 */
export function timerEndsAt(
    timer: ChampSelectTimer,
    receivedAtMs: number,
): number | undefined {
    if (timer.isInfinite || !timer.phase) return undefined;
    const clientNow = timer.internalNowInEpochMs;
    const base =
        clientNow > 0 &&
        Math.abs(receivedAtMs - clientNow) <= CLOCK_SKEW_LIMIT_MS
            ? clientNow
            : receivedAtMs;
    return base + Math.max(0, timer.adjustedTimeLeftInPhase);
}

/** The Player's action that is in progress right now, if any. */
export function ownActionInProgress(session: Omit<TimerSession, "timer">) {
    return session.actions
        .flat()
        .find(
            (a) =>
                a.actorCellId === session.localPlayerCellId &&
                a.isInProgress &&
                !a.completed,
        );
}

export type PickTimerState = {
    phase: string;
    /** Whole seconds left, rounded up; undefined when the phase has no end. */
    secondsLeft: number | undefined;
    msLeft: number | undefined;
    /** "pick" or "ban" while it is the Player's own turn. */
    ownTurn: "pick" | "ban" | undefined;
    /** The Player's own pick turn is in its last URGENT_PICK_MS. */
    urgent: boolean;
};

/** What the timer shows at `nowMs`, given the end computed by `timerEndsAt`. */
export function pickTimerState(
    session: TimerSession,
    endsAtMs: number | undefined,
    nowMs: number,
): PickTimerState {
    const msLeft =
        endsAtMs === undefined ? undefined : Math.max(0, endsAtMs - nowMs);
    const action = ownActionInProgress(session);
    const ownTurn =
        action?.type === "pick" || action?.type === "ban"
            ? action.type
            : undefined;
    return {
        phase: session.timer.phase,
        msLeft,
        secondsLeft:
            msLeft === undefined ? undefined : Math.ceil(msLeft / 1000),
        ownTurn,
        urgent:
            ownTurn === "pick" &&
            session.timer.phase === "BAN_PICK" &&
            msLeft !== undefined &&
            msLeft <= URGENT_PICK_MS,
    };
}
