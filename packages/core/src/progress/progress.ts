// Progress over the Player's own stored games: per-champion averages, how the
// latest games compare with the ones before, and one Focus Goal.
import { Role } from "../models/Role";
import { averageSignals, isCountedGame } from "../pool-comfort/comfort";
import type { GameRecord } from "../pool-comfort/game-record";

export type ProgressMetric = "csPerMin" | "deaths" | "damageShare" | "win";

/** Supports leave the minions to their carry, so their CS says nothing. */
const countsCs = (record: GameRecord) => record.role !== Role.Support;

/**
 * One game's value; null when the record does not hold it, and for CS per
 * minute as support.
 */
export function metricValue(record: GameRecord, metric: ProgressMetric) {
    switch (metric) {
        case "csPerMin":
            return record.durationSec > 0 && countsCs(record)
                ? record.cs / (record.durationSec / 60)
                : null;
        case "deaths":
            return record.deaths;
        case "damageShare":
            return record.teamDamageToChampions
                ? record.damageToChampions / record.teamDamageToChampions
                : null;
        case "win":
            return record.win ? 1 : 0;
    }
}

/** Counted games (no remakes, no ARAM), newest first. */
export function countedGames(records: GameRecord[]) {
    return records
        .filter(isCountedGame)
        .sort((a, b) => b.gameCreation - a.gameCreation);
}

export type ProgressAverages = {
    games: number;
    winRate: number;
    csPerMin: number | null;
    deaths: number | null;
    damageShare: number | null;
};

/** Averages over `records`; null without games. */
export function progressAverages(
    records: GameRecord[],
): ProgressAverages | null {
    if (records.length === 0) return null;
    const signals = averageSignals(records);
    return {
        games: records.length,
        winRate: records.filter((r) => r.win).length / records.length,
        csPerMin:
            averageSignals(records.filter(countsCs)).csPerMin?.value ?? null,
        deaths: signals.deaths?.value ?? null,
        damageShare: signals.damageShare?.value ?? null,
    };
}

export type ChampionProgress = ProgressAverages & { championId: number };

/** One row per champion, most played first. */
export function progressByChampion(records: GameRecord[]): ChampionProgress[] {
    const groups = new Map<number, GameRecord[]>();
    for (const r of countedGames(records))
        groups.set(r.championId, [...(groups.get(r.championId) ?? []), r]);
    return [...groups]
        .map(([championId, games]) => ({
            championId,
            ...progressAverages(games)!,
        }))
        .sort((a, b) => b.games - a.games);
}

/** Games in the "latest" half of a comparison. */
export const RECENT_GAMES = 10;
/** With fewer earlier games than this there is nothing to compare with. */
export const MIN_EARLIER_GAMES = 5;

/**
 * The latest games against all earlier ones. `earlier` is null when there are
 * too few of them for a fair comparison.
 */
export function recentVersusEarlier(records: GameRecord[]) {
    const games = countedGames(records);
    const earlier = games.slice(RECENT_GAMES);
    return {
        recent: progressAverages(games.slice(0, RECENT_GAMES)),
        earlier:
            earlier.length >= MIN_EARLIER_GAMES
                ? progressAverages(earlier)
                : null,
    };
}

export type TrendPoint = {
    gameId: number;
    gameCreation: number;
    championId: number;
    win: boolean;
    value: number;
    /** Mean of this game and up to `window - 1` games before it. */
    average: number;
};

/** Games per rolling average. */
export const TREND_WINDOW = 5;
export const WIN_RATE_WINDOW = 10;
/** A win rate over fewer games than this only jumps between extremes. */
export const MIN_WIN_RATE_GAMES = 5;

/**
 * Oldest first: each game's value and its rolling average. The win rate
 * starts at the MIN_WIN_RATE_GAMES-th game.
 */
export function trend(
    records: GameRecord[],
    metric: ProgressMetric,
    window = metric === "win" ? WIN_RATE_WINDOW : TREND_WINDOW,
): TrendPoint[] {
    const games = countedGames(records)
        .reverse()
        .map((record) => ({ record, value: metricValue(record, metric) }))
        .filter(
            (g): g is { record: GameRecord; value: number } => g.value !== null,
        );
    const points = games.map(({ record, value }, i) => {
        const slice = games.slice(Math.max(0, i - window + 1), i + 1);
        return {
            gameId: record.gameId,
            gameCreation: record.gameCreation,
            championId: record.championId,
            win: record.win,
            value,
            average: slice.reduce((sum, g) => sum + g.value, 0) / slice.length,
        };
    });
    return metric === "win" ? points.slice(MIN_WIN_RATE_GAMES - 1) : points;
}

// ── Focus Goal ────────────────────────────────────────────────────────────

/** One target for every game: at most N deaths, or at least N CS per minute. */
export type FocusGoal = {
    metric: "deaths" | "csPerMin";
    target: number;
};

export const GOAL_LIMITS = {
    deaths: { min: 0, max: 15, step: 1 },
    csPerMin: { min: 3, max: 11, step: 0.5 },
} as const;

/** Reads a stored goal; null when it is missing or out of range. */
export function parseFocusGoal(value: unknown): FocusGoal | null {
    const v = value as FocusGoal | null | undefined;
    if (!v || (v.metric !== "deaths" && v.metric !== "csPerMin")) return null;
    const { min, max } = GOAL_LIMITS[v.metric];
    if (typeof v.target !== "number" || !(v.target >= min && v.target <= max))
        return null;
    return { metric: v.metric, target: v.target };
}

/** CS goals make no sense for a support. */
export function goalAppliesTo(goal: FocusGoal, role: Role | null) {
    return goal.metric === "deaths" || role !== Role.Support;
}

export function goalMet(goal: FocusGoal, value: number) {
    // Compared at the precision shown, so 7.96 CS/min counts as 8.0.
    const shown = goal.metric === "csPerMin" ? Number(value.toFixed(1)) : value;
    return goal.metric === "deaths"
        ? shown <= goal.target
        : shown >= goal.target;
}

/** Whether each of the latest games met the goal, newest first. */
export function goalResults(
    goal: FocusGoal,
    records: GameRecord[],
    count = RECENT_GAMES,
) {
    return countedGames(records)
        .filter((r) => goalAppliesTo(goal, r.role))
        .slice(0, count)
        .map((r) => {
            const value = metricValue(r, goal.metric) ?? 0;
            return { gameId: r.gameId, value, met: goalMet(goal, value) };
        });
}

/**
 * A starting target one step better than the Player's latest average, so it
 * is reachable in some games but not in most.
 */
export function suggestedTarget(
    metric: FocusGoal["metric"],
    records: GameRecord[],
) {
    const { min, max, step } = GOAL_LIMITS[metric];
    const games = countedGames(records)
        .filter((r) => goalAppliesTo({ metric, target: min }, r.role))
        .slice(0, RECENT_GAMES * 2);
    const average = averageSignals(games)[metric]?.value;
    if (average === undefined) return metric === "deaths" ? 5 : 7;
    const better =
        metric === "deaths"
            ? Math.ceil(average / step) * step - step
            : Math.floor(average / step) * step + step;
    return Math.min(max, Math.max(min, better));
}
