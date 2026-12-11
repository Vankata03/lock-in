import { describe, expect, test } from "bun:test";
import {
    CLOCK_SKEW_LIMIT_MS,
    ChampSelectTimer,
    pickTimerState,
    timerEndsAt,
    timerUpdateKey,
} from "./timer";
import ownPickTurn from "./fixtures/session-own-pick-turn.json";
import banPhase from "./fixtures/session-ban-phase.json";

const timer = (over: Partial<ChampSelectTimer> = {}): ChampSelectTimer => ({
    adjustedTimeLeftInPhase: 30_000,
    internalNowInEpochMs: 1_000_000,
    isInfinite: false,
    phase: "BAN_PICK",
    totalTimeInPhase: 30_000,
    ...over,
});

describe("timerEndsAt", () => {
    test("uses the client's timestamp when the clocks agree", () => {
        // Update arrived 400 ms after the client measured it.
        expect(timerEndsAt(timer(), 1_000_400)).toBe(1_030_000);
    });

    test("falls back to the arrival time when the clocks disagree", () => {
        const arrived = 1_000_000 + CLOCK_SKEW_LIMIT_MS + 1;
        expect(timerEndsAt(timer(), arrived)).toBe(arrived + 30_000);
    });

    test("falls back to the arrival time without a client timestamp", () => {
        expect(timerEndsAt(timer({ internalNowInEpochMs: 0 }), 5000)).toBe(
            35_000,
        );
    });

    test("has no end for infinite timers or outside a phase", () => {
        expect(timerEndsAt(timer({ isInfinite: true }), 1_000_000)).toBe(
            undefined,
        );
        expect(timerEndsAt(timer({ phase: "" }), 1_000_000)).toBe(undefined);
    });

    test("never ends before the update", () => {
        expect(
            timerEndsAt(timer({ adjustedTimeLeftInPhase: -50 }), 1_000_000),
        ).toBe(1_000_000);
    });

    test("the same update repeated gives the same key and end", () => {
        const t = timer();
        expect(timerUpdateKey({ ...t })).toBe(timerUpdateKey(t));
        expect(
            timerUpdateKey(timer({ adjustedTimeLeftInPhase: 29_000 })),
        ).not.toBe(timerUpdateKey(t));
    });
});

describe("pickTimerState", () => {
    test("own pick turn in the last 10 s is urgent (fixture)", () => {
        const t = ownPickTurn.timer;
        const end = timerEndsAt(t, t.internalNowInEpochMs)!;
        const s = pickTimerState(
            ownPickTurn,
            end,
            t.internalNowInEpochMs + 500,
        );
        expect(s.ownTurn).toBe("pick");
        expect(s.secondsLeft).toBe(8);
        expect(s.urgent).toBe(true);
    });

    test("own pick turn with more than 10 s left is not urgent", () => {
        const t = ownPickTurn.timer;
        const end = timerEndsAt(t, t.internalNowInEpochMs)! + 5000;
        const s = pickTimerState(ownPickTurn, end, t.internalNowInEpochMs);
        expect(s.ownTurn).toBe("pick");
        expect(s.urgent).toBe(false);
    });

    test("counts down locally between updates", () => {
        const t = ownPickTurn.timer;
        const end = timerEndsAt(t, t.internalNowInEpochMs)!;
        const now = t.internalNowInEpochMs;
        expect(pickTimerState(ownPickTurn, end, now + 3000).secondsLeft).toBe(
            5,
        );
        expect(pickTimerState(ownPickTurn, end, now + 9000).secondsLeft).toBe(
            0,
        );
    });

    test("own ban turn is not urgent (fixture)", () => {
        const t = banPhase.timer;
        const end = timerEndsAt(t, t.internalNowInEpochMs)!;
        const s = pickTimerState(banPhase, end, end - 2000);
        expect(s.ownTurn).toBe("ban");
        expect(s.urgent).toBe(false);
    });

    test("infinite timer has no seconds", () => {
        const s = pickTimerState(
            { ...ownPickTurn, timer: timer({ isInfinite: true }) },
            undefined,
            0,
        );
        expect(s.secondsLeft).toBe(undefined);
        expect(s.urgent).toBe(false);
    });
});
