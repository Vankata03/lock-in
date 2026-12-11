import type { Confidence } from "../coachless/wpa";
import { Role } from "../models/Role";
import { GameRecord } from "./game-record";

/*
 * Pool Comfort: how well the Player plays a Champion Pool champion, from the
 * Player's own stored games. It is a separate term in Draft Advice, expressed
 * as a win-rate delta in percentage points, and never touches Build Advice or
 * the draft score itself.
 *
 *   delta = (shrunk own WR - population WR) * 100
 *         + signals   (CS/min, damage share, deaths; each <= ±0.75, sum <= ±2)
 *         + mastery   (<= ±0.5, fading as own games accumulate)
 */

/**
 * Prior strength in pseudo-games. A win rate from n games has a standard
 * error of about 50/sqrt(n) points, so 20 games still carry ±11 points of
 * noise while the true skill gap between a comfort pick and an off pick is
 * a few points. k ≈ 20–30 means the Player's own record counts for half of
 * the estimate after about 25 games and dominates after 100.
 */
export const POOL_COMFORT_K = 25;

/** Game count bands for the Confidence label. */
export const POOL_COMFORT_CONFIDENCE = { medium: 10, high: 30 } as const;

/**
 * Summoner's Rift queues that count: normal draft (400), ranked solo (420),
 * blind (430), ranked flex (440), quickplay (490), Clash (700). ARAM, arena
 * and bots say little about lane comfort.
 */
export const COUNTED_QUEUES: ReadonlySet<number> = new Set([
    400, 420, 430, 440, 490, 700,
]);

/** Shorter games are remakes. */
export const MIN_GAME_SECONDS = 300;

/**
 * Points of win-rate delta per unit of signal delta, and caps. Rough and
 * deliberately small: +1 CS/min ≈ +0.5 pts, +5 points of team damage share
 * ≈ +0.5 pts, one death fewer per game ≈ +0.5 pts. Each signal is capped at
 * ±0.75 and their sum at ±2, so the win rate stays the main term.
 */
export const SIGNAL_WEIGHTS = {
    csPerMin: 0.5,
    damageShare: 10,
    deaths: -0.5,
} as const;
export const SIGNAL_CAP = 0.75;
export const SIGNAL_TOTAL_CAP = 2;

/**
 * Champion mastery is a weak prior: 30k points is neutral, every factor of
 * ten above or below moves the score by 0.5 pts (capped at ±0.5). The nudge
 * is scaled by k / (games + k), so it fades as the Player's own games on the
 * champion accumulate.
 */
export const MASTERY_NEUTRAL_POINTS = 30_000;
export const MASTERY_CAP = 0.5;

const clamp = (x: number, cap: number) => Math.max(-cap, Math.min(cap, x));

/** Win rate pulled toward the population: (wins + k*p) / (games + k). */
export function shrunkWinRate(
    wins: number,
    games: number,
    populationWinRate: number,
    k = POOL_COMFORT_K,
) {
    return (wins + k * populationWinRate) / (games + k);
}

/** A delta from n games pulled toward 0 by the same k-style prior. */
export function shrinkDelta(delta: number, games: number, k = POOL_COMFORT_K) {
    return games <= 0 ? 0 : (delta * games) / (games + k);
}

export function poolComfortConfidence(games: number): Confidence {
    if (games >= POOL_COMFORT_CONFIDENCE.high) return "high";
    if (games >= POOL_COMFORT_CONFIDENCE.medium) return "medium";
    return "low";
}

export function isCountedGame(record: GameRecord) {
    return (
        COUNTED_QUEUES.has(record.queueId) &&
        record.durationSec >= MIN_GAME_SECONDS
    );
}

/** Games whose lane the client did not report are counted for every role. */
function playedRole(record: GameRecord, role: Role) {
    return record.role === null || record.role === role;
}

export type SignalAverages = {
    csPerMin: { value: number; games: number } | null;
    damageShare: { value: number; games: number } | null;
    deaths: { value: number; games: number } | null;
};

function mean(values: number[]) {
    if (values.length === 0) return null;
    return {
        value: values.reduce((a, b) => a + b, 0) / values.length,
        games: values.length,
    };
}

export function averageSignals(records: GameRecord[]): SignalAverages {
    return {
        csPerMin: mean(
            records
                .filter((r) => r.durationSec > 0)
                .map((r) => r.cs / (r.durationSec / 60)),
        ),
        damageShare: mean(
            records
                .filter(
                    (r) =>
                        r.teamDamageToChampions !== null &&
                        r.teamDamageToChampions > 0,
                )
                .map((r) => r.damageToChampions / r.teamDamageToChampions!),
        ),
        deaths: mean(records.map((r) => r.deaths)),
    };
}

export type SignalName = keyof typeof SIGNAL_WEIGHTS;

export type SignalResult = {
    /** The champion's average. */
    value: number;
    /** The Player's average over all champions in the role. */
    baseline: number;
    /** Champion games with this signal. */
    games: number;
    /** value - baseline, shrunk toward 0. */
    shrunkDelta: number;
    /** Win-rate points this signal adds, capped at ±SIGNAL_CAP. */
    points: number;
};

export function signalPoints(
    name: SignalName,
    champion: { value: number; games: number },
    baseline: { value: number },
    k = POOL_COMFORT_K,
): SignalResult {
    const shrunkDelta = shrinkDelta(
        champion.value - baseline.value,
        champion.games,
        k,
    );
    return {
        value: champion.value,
        baseline: baseline.value,
        games: champion.games,
        shrunkDelta,
        points: clamp(shrunkDelta * SIGNAL_WEIGHTS[name], SIGNAL_CAP),
    };
}

export function masteryNudge(
    masteryPoints: number | undefined,
    games: number,
    k = POOL_COMFORT_K,
) {
    if (masteryPoints === undefined || !(masteryPoints >= 0)) return 0;
    const raw = clamp(
        MASTERY_CAP *
            Math.log10(Math.max(masteryPoints, 1) / MASTERY_NEUTRAL_POINTS),
        MASTERY_CAP,
    );
    return (raw * k) / (games + k);
}

export type PoolComfort = {
    championId: number;
    role: Role;
    games: number;
    wins: number;
    populationWinRate: number;
    shrunkWinRate: number;
    /** (shrunk WR - population WR) in points. */
    winRatePoints: number;
    signals: Partial<Record<SignalName, SignalResult>>;
    /** Sum of signal points, capped at ±SIGNAL_TOTAL_CAP. */
    signalPoints: number;
    masteryPoints: number | undefined;
    masteryNudge: number;
    /** The Pool Comfort score: win-rate delta in percentage points. */
    delta: number;
    confidence: Confidence;
};

export type PoolComfortInput = {
    records: GameRecord[];
    championId: number;
    role: Role;
    /** The champion's win rate in the role from the DraftGap dataset, 0..1. */
    populationWinRate: number;
    masteryPoints?: number;
    k?: number;
};

/**
 * Pool Comfort for one champion in one role. Null when the Player has no
 * counted game on it: no number is better than a made-up one.
 */
export function computePoolComfort(
    input: PoolComfortInput,
): PoolComfort | null {
    const k = input.k ?? POOL_COMFORT_K;
    const roleGames = input.records.filter(
        (r) => isCountedGame(r) && playedRole(r, input.role),
    );
    const games = roleGames.filter((r) => r.championId === input.championId);
    if (games.length === 0) return null;

    const p =
        input.populationWinRate > 0 && input.populationWinRate < 1
            ? input.populationWinRate
            : 0.5;
    const wins = games.filter((r) => r.win).length;
    const shrunk = shrunkWinRate(wins, games.length, p, k);
    const winRatePoints = (shrunk - p) * 100;

    const own = averageSignals(games);
    const baseline = averageSignals(roleGames);
    const signals: PoolComfort["signals"] = {};
    for (const name of Object.keys(SIGNAL_WEIGHTS) as SignalName[]) {
        const c = own[name];
        const b = baseline[name];
        if (c && b) signals[name] = signalPoints(name, c, b, k);
    }
    const signalTotal = clamp(
        Object.values(signals).reduce((sum, s) => sum + s.points, 0),
        SIGNAL_TOTAL_CAP,
    );
    const mastery = masteryNudge(input.masteryPoints, games.length, k);

    return {
        championId: input.championId,
        role: input.role,
        games: games.length,
        wins,
        populationWinRate: p,
        shrunkWinRate: shrunk,
        winRatePoints,
        signals,
        signalPoints: signalTotal,
        masteryPoints: input.masteryPoints,
        masteryNudge: mastery,
        delta: winRatePoints + signalTotal + mastery,
        confidence: poolComfortConfidence(games.length),
    };
}
