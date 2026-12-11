import { describe, expect, test } from "bun:test";
import { Role } from "../models/Role";
import {
    MASTERY_CAP,
    SIGNAL_CAP,
    SIGNAL_TOTAL_CAP,
    averageSignals,
    computePoolComfort,
    isCountedGame,
    masteryNudge,
    poolComfortConfidence,
    shrinkDelta,
    shrunkWinRate,
    signalPoints,
} from "./comfort";
import { GameRecord } from "./game-record";

let nextId = 1;
function rec(overrides: Partial<GameRecord> = {}): GameRecord {
    return {
        version: 1,
        gameId: nextId++,
        gameCreation: 0,
        queueId: 420,
        mapId: 11,
        championId: 222,
        role: Role.Bottom,
        lane: "BOTTOM",
        laneRole: "DUO_CARRY",
        win: true,
        durationSec: 1800,
        kills: 5,
        deaths: 4,
        assists: 5,
        cs: 240,
        damageToChampions: 20000,
        teamDamageToChampions: 80000,
        source: "lcu-match-history",
        ...overrides,
    };
}

function games(n: number, wins: number, overrides: Partial<GameRecord> = {}) {
    return Array.from({ length: n }, (_, i) =>
        rec({ win: i < wins, ...overrides }),
    );
}

describe("shrunkWinRate", () => {
    test("0 games gives the population win rate", () => {
        expect(shrunkWinRate(0, 0, 0.51)).toBeCloseTo(0.51, 10);
    });

    test("many games approach the Player's own win rate", () => {
        expect(shrunkWinRate(6000, 10000, 0.5)).toBeCloseTo(0.6, 2);
    });

    test("k games weigh half", () => {
        expect(shrunkWinRate(25, 25, 0.5, 25)).toBeCloseTo(0.75, 10);
    });
});

describe("shrinkDelta", () => {
    test("0 games gives 0, many games keep the delta", () => {
        expect(shrinkDelta(2, 0)).toBe(0);
        expect(shrinkDelta(2, 25, 25)).toBeCloseTo(1, 10);
        expect(shrinkDelta(2, 100000)).toBeCloseTo(2, 3);
    });
});

describe("poolComfortConfidence", () => {
    test("thresholds: low < 10, medium < 30, high >= 30", () => {
        expect(poolComfortConfidence(0)).toBe("low");
        expect(poolComfortConfidence(9)).toBe("low");
        expect(poolComfortConfidence(10)).toBe("medium");
        expect(poolComfortConfidence(29)).toBe("medium");
        expect(poolComfortConfidence(30)).toBe("high");
    });
});

describe("signals", () => {
    test("averageSignals", () => {
        const avg = averageSignals([
            rec({ cs: 300, durationSec: 1800, deaths: 2 }),
            rec({
                cs: 150,
                durationSec: 1800,
                deaths: 6,
                teamDamageToChampions: null,
            }),
        ]);
        expect(avg.csPerMin!.value).toBeCloseTo(7.5, 10);
        expect(avg.csPerMin!.games).toBe(2);
        expect(avg.damageShare!.value).toBeCloseTo(0.25, 10);
        expect(avg.damageShare!.games).toBe(1);
        expect(avg.deaths!.value).toBe(4);
    });

    test("signal points are shrunk and capped", () => {
        const s = signalPoints(
            "csPerMin",
            { value: 9, games: 25 },
            { value: 7 },
            25,
        );
        // delta 2 shrunk to 1, times 0.5 pts per CS/min.
        expect(s.shrunkDelta).toBeCloseTo(1, 10);
        expect(s.points).toBeCloseTo(0.5, 10);
        const huge = signalPoints(
            "deaths",
            { value: 0, games: 1000 },
            { value: 20 },
        );
        expect(huge.points).toBe(SIGNAL_CAP);
    });

    test("fewer deaths is good", () => {
        const s = signalPoints("deaths", { value: 3, games: 25 }, { value: 5 });
        expect(s.points).toBeGreaterThan(0);
    });
});

describe("masteryNudge", () => {
    test("bounded, neutral at 30k, fades with games", () => {
        expect(masteryNudge(undefined, 0)).toBe(0);
        expect(masteryNudge(30000, 0)).toBeCloseTo(0, 10);
        expect(masteryNudge(300000, 0)).toBeCloseTo(0.5, 10);
        expect(masteryNudge(10_000_000, 0)).toBe(MASTERY_CAP);
        expect(masteryNudge(0, 0)).toBe(-MASTERY_CAP);
        expect(masteryNudge(300000, 25, 25)).toBeCloseTo(0.25, 10);
    });
});

describe("computePoolComfort", () => {
    const base = { championId: 222, role: Role.Bottom, populationWinRate: 0.5 };

    test("no games gives null, never a made-up number", () => {
        expect(computePoolComfort({ ...base, records: [] })).toBeNull();
        expect(
            computePoolComfort({
                ...base,
                records: games(5, 5, { championId: 51 }),
            }),
        ).toBeNull();
    });

    test("ARAM and remakes do not count", () => {
        expect(isCountedGame(rec({ queueId: 450 }))).toBe(false);
        expect(isCountedGame(rec({ durationSec: 200 }))).toBe(false);
        expect(
            computePoolComfort({
                ...base,
                records: [rec({ queueId: 450 }), rec({ durationSec: 180 })],
            }),
        ).toBeNull();
    });

    test("other roles do not count; unknown lane does", () => {
        const c = computePoolComfort({
            ...base,
            records: [rec({ role: Role.Middle }), rec({ role: null })],
        })!;
        expect(c.games).toBe(1);
    });

    test("few games: near-neutral score with low Confidence", () => {
        const c = computePoolComfort({ ...base, records: games(2, 2) })!;
        expect(c.confidence).toBe("low");
        // (2 + 12.5) / 27 = 53.7%: +3.7 pts, not +50.
        expect(c.winRatePoints).toBeCloseTo((14.5 / 27 - 0.5) * 100, 10);
        expect(Math.abs(c.delta)).toBeLessThan(4);
    });

    test("many games approach the own win-rate delta with high Confidence", () => {
        const c = computePoolComfort({ ...base, records: games(400, 240) })!;
        expect(c.confidence).toBe("high");
        expect(c.shrunkWinRate).toBeCloseTo((240 + 12.5) / 425, 10);
        expect(c.delta).toBeGreaterThan(8);
    });

    test("signals compare with the Player's average in the role", () => {
        const records = [
            ...games(30, 15, { cs: 300, deaths: 2, damageToChampions: 28000 }),
            ...games(30, 15, {
                championId: 51,
                cs: 180,
                deaths: 6,
                damageToChampions: 16000,
            }),
        ];
        const jinx = computePoolComfort({ ...base, records })!;
        const cait = computePoolComfort({ ...base, championId: 51, records })!;
        expect(jinx.winRatePoints).toBeCloseTo(0, 10);
        expect(jinx.signals.csPerMin!.baseline).toBeCloseTo(8, 10);
        expect(jinx.signalPoints).toBeGreaterThan(0);
        expect(cait.signalPoints).toBeLessThan(0);
        expect(jinx.delta).toBeCloseTo(jinx.signalPoints, 10);
    });

    test("total signal contribution stays within ±2 points", () => {
        const records = [
            ...games(500, 250, {
                cs: 600,
                deaths: 0,
                damageToChampions: 80000,
            }),
            ...games(500, 250, {
                championId: 51,
                cs: 0,
                deaths: 20,
                damageToChampions: 0,
            }),
        ];
        const top = computePoolComfort({ ...base, records })!;
        const bottom = computePoolComfort({
            ...base,
            championId: 51,
            records,
        })!;
        expect(top.signalPoints).toBeLessThanOrEqual(SIGNAL_TOTAL_CAP);
        expect(top.signalPoints).toBeGreaterThan(1.5);
        expect(bottom.signalPoints).toBeGreaterThanOrEqual(-SIGNAL_TOTAL_CAP);
        for (const s of Object.values(top.signals))
            expect(Math.abs(s.points)).toBeLessThanOrEqual(SIGNAL_CAP);
    });

    test("combined score is bounded by WR delta + 2 + 0.5", () => {
        const c = computePoolComfort({
            ...base,
            records: games(3, 3, { cs: 600, deaths: 0 }),
            masteryPoints: 5_000_000,
        })!;
        expect(Math.abs(c.delta - c.winRatePoints)).toBeLessThanOrEqual(
            SIGNAL_TOTAL_CAP + MASTERY_CAP,
        );
        expect(c.masteryNudge).toBeGreaterThan(0);
        expect(c.masteryNudge).toBeLessThanOrEqual(MASTERY_CAP);
    });

    test("bad population win rate falls back to 50%", () => {
        const c = computePoolComfort({
            ...base,
            populationWinRate: Number.NaN,
            records: games(1, 0),
        })!;
        expect(c.populationWinRate).toBe(0.5);
    });
});
