// Progress over the Player's own stored games: per-champion averages, how the
// latest games compare with the ones before, and one Focus Goal.
import { Role } from "../models/Role";
import { averageSignals, isCountedGame } from "../pool-comfort/comfort";
import type { GameRecord } from "../pool-comfort/game-record";

export type ProgressMetric =
    | "csPerMin"
    | "deaths"
    | "damageShare"
    | "win"
    | "earlyCs"
    | "goldPerMin"
    | "killParticipation"
    | "visionPerMin"
    | "controlWards"
    | "turretDamagePerMin";

/** Supports leave the minions to their carry, so their CS says nothing. */
const countsCs = (record: GameRecord) => record.role !== Role.Support;

const perMinute = (record: GameRecord, total: number | null | undefined) =>
    typeof total === "number" && record.durationSec > 0
        ? total / (record.durationSec / 60)
        : null;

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
        case "earlyCs": {
            // The client counts lane minions only, so jungle has no value.
            const perMin = record.details?.earlyCsPerMin ?? null;
            return perMin !== null &&
                countsCs(record) &&
                record.role !== Role.Jungle
                ? perMin * 10
                : null;
        }
        case "goldPerMin":
            return perMinute(record, record.details?.goldEarned);
        case "visionPerMin":
            return perMinute(record, record.details?.visionScore);
        case "turretDamagePerMin":
            return perMinute(record, record.details?.turretDamage);
        case "controlWards":
            return record.details?.controlWards ?? null;
        case "killParticipation":
            return record.details?.teamKills
                ? (record.kills + record.assists) / record.details.teamKills
                : null;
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

export type GoalMetric = Exclude<ProgressMetric, "win">;

/** One target for every game: at most N deaths, or at least N of the rest. */
export type FocusGoal = {
    metric: GoalMetric;
    /** In the unit shown to the Player; shares are percentages. */
    target: number;
};

type GoalMetricInfo = {
    label: string;
    /** Follows a number: "7.5 CS per minute", "60% kill participation". */
    unit: string;
    min: number;
    max: number;
    step: number;
    digits: number;
    /** Target when no game holds the metric yet. */
    fallback: number;
    lowerIsBetter?: true;
    /** Shares are stored as fractions and shown as percentages. */
    percent?: true;
    /** Roles the metric says nothing about. */
    notFor?: readonly Role[];
};

/** Every metric a Focus Goal can use. Order: selection list and ties. */
export const GOAL_METRICS: Record<GoalMetric, GoalMetricInfo> = {
    deaths: {
        label: "Deaths",
        unit: " deaths",
        min: 0,
        max: 15,
        step: 1,
        digits: 0,
        fallback: 5,
        lowerIsBetter: true,
    },
    csPerMin: {
        label: "CS per minute",
        unit: " CS per minute",
        min: 3,
        max: 11,
        step: 0.5,
        digits: 1,
        fallback: 7,
        notFor: [Role.Support],
    },
    earlyCs: {
        label: "CS at 10 minutes",
        unit: " CS at 10 minutes",
        min: 30,
        max: 110,
        step: 5,
        digits: 0,
        fallback: 70,
        notFor: [Role.Support, Role.Jungle],
    },
    goldPerMin: {
        label: "Gold per minute",
        unit: " gold per minute",
        min: 200,
        max: 700,
        step: 10,
        digits: 0,
        fallback: 400,
    },
    damageShare: {
        label: "Share of team damage",
        unit: "% of team damage",
        min: 5,
        max: 50,
        step: 1,
        digits: 0,
        fallback: 25,
        percent: true,
    },
    killParticipation: {
        label: "Kill participation",
        unit: "% kill participation",
        min: 10,
        max: 95,
        step: 5,
        digits: 0,
        fallback: 50,
        percent: true,
    },
    turretDamagePerMin: {
        label: "Turret damage per minute",
        unit: " turret damage per minute",
        min: 25,
        max: 1000,
        step: 25,
        digits: 0,
        fallback: 150,
    },
    visionPerMin: {
        label: "Vision score per minute",
        unit: " vision score per minute",
        min: 0.1,
        max: 4,
        step: 0.1,
        digits: 1,
        fallback: 0.7,
    },
    controlWards: {
        label: "Control wards",
        unit: " control wards bought",
        min: 1,
        max: 15,
        step: 1,
        digits: 0,
        fallback: 2,
    },
};

export const GOAL_METRIC_NAMES = Object.keys(GOAL_METRICS) as GoalMetric[];

const isGoalMetric = (value: unknown): value is GoalMetric =>
    typeof value === "string" && Object.hasOwn(GOAL_METRICS, value);

/** Reads a stored goal; null when it is missing or out of range. */
export function parseFocusGoal(value: unknown): FocusGoal | null {
    const v = value as FocusGoal | null | undefined;
    if (!v || !isGoalMetric(v.metric)) return null;
    const { min, max } = GOAL_METRICS[v.metric];
    if (typeof v.target !== "number" || !(v.target >= min && v.target <= max))
        return null;
    return { metric: v.metric, target: v.target };
}

/** For example, CS goals make no sense for a support. */
export function goalAppliesTo(goal: FocusGoal, role: Role | null) {
    return role === null || !GOAL_METRICS[goal.metric].notFor?.includes(role);
}

/** One game's value in the unit goals use; null when unknown. */
export function goalValue(record: GameRecord, metric: GoalMetric) {
    const value = metricValue(record, metric);
    return value !== null && GOAL_METRICS[metric].percent ? value * 100 : value;
}

export function formatGoalValue(metric: GoalMetric, value: number) {
    return value.toFixed(GOAL_METRICS[metric].digits);
}

/** "at most 4 deaths", "at least 60% kill participation". */
export function describeGoal({ metric, target }: FocusGoal) {
    const { lowerIsBetter, unit } = GOAL_METRICS[metric];
    return `${lowerIsBetter ? "at most" : "at least"} ${formatGoalValue(metric, target)}${unit}`;
}

/** The target `steps` steps away, inside the metric's limits. */
export function moveTarget({ metric, target }: FocusGoal, steps: number) {
    const { min, max, step } = GOAL_METRICS[metric];
    const moved = Number((target + steps * step).toFixed(2));
    return Math.min(max, Math.max(min, moved));
}

export function goalMet(goal: FocusGoal, value: number) {
    // Compared at the precision shown, so 7.96 CS/min counts as 8.0.
    const shown = Number(formatGoalValue(goal.metric, value));
    return GOAL_METRICS[goal.metric].lowerIsBetter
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
        .map((r) => ({
            gameId: r.gameId,
            value: goalValue(r, goal.metric),
        }))
        .filter((r): r is { gameId: number; value: number } => r.value !== null)
        .slice(0, count)
        .map((r) => ({ ...r, met: goalMet(goal, r.value) }));
}

const mean = (values: number[]) =>
    values.reduce((sum, v) => sum + v, 0) / values.length;

/**
 * A starting target one step better than the Player's latest average, or more
 * when most of those games already meet that. It is reachable in some games
 * but not in most.
 */
export function suggestedTarget(metric: GoalMetric, records: GameRecord[]) {
    const { step, lowerIsBetter, fallback, min } = GOAL_METRICS[metric];
    const latest = goalResults(
        { metric, target: min },
        records,
        RECENT_GAMES * 2,
    );
    if (latest.length === 0) return fallback;
    // Rounded first, so 0.7 / 0.1 counts as 7 steps and not 6.999.
    const steps = Number((mean(latest.map((r) => r.value)) / step).toFixed(6));
    const nearest =
        (lowerIsBetter ? Math.ceil(steps) : Math.floor(steps)) * step;
    const direction = lowerIsBetter ? -1 : 1;
    const isEasy = (target: number) =>
        latest.filter((r) => goalMet({ metric, target }, r.value)).length >
        latest.length / 2;
    let target = moveTarget({ metric, target: nearest }, direction);
    for (;;) {
        const next = moveTarget({ metric, target }, direction);
        if (next === target || !isEasy(target)) return target;
        target = next;
    }
}

/** Latest games in the main role a suggestion is based on. */
export const SUGGESTION_GAMES = 20;
/** With fewer games in the main role there is no suggestion. */
export const MIN_SUGGESTION_GAMES = 10;
/** Suggestions shown at once. */
export const MAX_SUGGESTIONS = 3;
/**
 * A metric counts as worse from this many standard deviations. Averages of 20
 * games differ by about that much through luck alone, so this is a hint about
 * where to look, not proof.
 */
export const MIN_SLIP = 0.2;

export type GoalSuggestion = {
    goal: FocusGoal;
    role: Role;
    /** Games the suggestion is based on, and how many already met it. */
    games: number;
    met: number;
    /** Average over those games, and over the earlier ones in the role. */
    average: number;
    earlierAverage: number | null;
};

/** The role with the most counted games; undefined when none is known. */
export function mainRole(records: GameRecord[]) {
    const counts = new Map<Role, number>();
    for (const { role } of countedGames(records))
        if (role !== null) counts.set(role, (counts.get(role) ?? 0) + 1);
    return [...counts].sort(([, a], [, b]) => b - a)[0]?.[0];
}

/** How much worse the latest games are than earlier ones, in their spread. */
function slip(metric: GoalMetric, latest: number[], before: number[]) {
    const average = mean(before);
    const spread = Math.sqrt(mean(before.map((v) => (v - average) ** 2)));
    if (spread === 0) return 0;
    const change = (mean(latest) - average) / spread;
    return GOAL_METRICS[metric].lowerIsBetter ? change : -change;
}

/**
 * Goals worth trying, the most needed first: every metric that got worse
 * against the Player's own earlier games in their main role, at most
 * MAX_SUGGESTIONS. When none did, the one that improved least; deaths when
 * there is nothing to compare with. It compares the Player only with
 * themselves and does not claim that a metric decides games.
 *
 * With a goal set, there are suggestions only once most of the latest games
 * meet it, and never an easier target for the same metric.
 */
export function suggestGoals(
    records: GameRecord[],
    current: FocusGoal | null,
): GoalSuggestion[] {
    const role = mainRole(records);
    if (role === undefined) return [];
    const inRole = countedGames(records).filter((r) => r.role === role);
    if (inRole.length < MIN_SUGGESTION_GAMES) return [];
    const results = (goal: FocusGoal) =>
        goalResults(goal, inRole, SUGGESTION_GAMES);
    const metCount = (goal: FocusGoal) =>
        results(goal).filter((r) => r.met).length;
    if (current && goalAppliesTo(current, role)) {
        const games = results(current).length;
        if (games === 0 || metCount(current) <= games / 2) return [];
    }

    const rated = GOAL_METRIC_NAMES.flatMap((metric) => {
        const target = suggestedTarget(metric, inRole);
        const goal: FocusGoal = { metric, target };
        const values = goalResults(goal, inRole, inRole.length).map(
            (r) => r.value,
        );
        const latest = values.slice(0, SUGGESTION_GAMES);
        const before = values.slice(SUGGESTION_GAMES);
        if (latest.length < MIN_SUGGESTION_GAMES) return [];
        if (current?.metric === metric) {
            const harder = GOAL_METRICS[metric].lowerIsBetter
                ? target < current.target
                : target > current.target;
            if (!harder) return [];
        }
        const comparable = before.length >= MIN_EARLIER_GAMES;
        return {
            slip: comparable ? slip(metric, latest, before) : null,
            suggestion: {
                goal,
                role,
                games: latest.length,
                met: metCount(goal),
                average: mean(latest),
                earlierAverage: comparable ? mean(before) : null,
            },
        };
    });
    const compared = rated
        .filter((r): r is typeof r & { slip: number } => r.slip !== null)
        .sort((a, b) => b.slip - a.slip);
    const worse = compared.filter((r) => r.slip >= MIN_SLIP);
    const shown =
        worse.length > 0
            ? worse.slice(0, MAX_SUGGESTIONS)
            : (compared.length > 0 ? compared : rated).slice(0, 1);
    return shown.map((r) => r.suggestion);
}
