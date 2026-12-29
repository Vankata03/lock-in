import { Role } from "../models/Role";
import { ratingToWinrate } from "../rating/ratings";
import type { DraftResult } from "./analysis";
import type { DraftExtraAnalysis } from "./extra-analysis";

/*
 * The game plan: how the ally team's win chance changes with the length of
 * the game. It joins the draft's win chance with every champion's win rate
 * by game length, for both teams. Nothing here changes the win chance.
 *
 * It adds up single-champion statistics, like the draft score does. It has
 * not been checked against the results of full five-against-five games.
 */

/** Game length slots of the dataset, in minutes. */
export const PHASE_LABELS = ["0-20", "20-25", "25-30", "30-35", "35+"] as const;

const EARLY_PHASES = [0, 1];
const LATE_PHASES = [3, 4];

/** Picks each team needs before there is a plan. */
export const MIN_PLAN_PICKS = 3;

/**
 * A smaller difference between short and long games, in points of win
 * chance, is called steady. On the 30-day dataset of patch 16.24 a quarter
 * of drafts fall below it, and sampling noise moves the difference by about
 * 0.8 points, so a named timing is well outside the noise.
 */
export const STEADY_POINTS = 4;

/** A champion that shifts less than this, in points, is not named. */
export const MIN_DRIVER_POINTS = 2;

export type GamePlanDriver = {
    championKey: string;
    role: Role;
    /**
     * Change in the champion's win rate from short to long games, in points.
     * Positive is stronger late.
     */
    shift: number;
};

export type GamePlan = {
    /** Overall estimated win chance, the same as the draft score's. */
    winrate: number;
    /** Win chance per time slot, in the order of `PHASE_LABELS`. */
    phases: number[];
    /** Win chance in games that end before 25 minutes. */
    early: number;
    /** Win chance in games that end after 30 minutes. */
    late: number;
    timing: "early" | "late" | "steady";
    /** The ally champion that pulls hardest towards the team's own timing. */
    allyDriver?: GamePlanDriver;
    /** The enemy champion that pulls hardest the other way. */
    enemyDriver?: GamePlanDriver;
};

function weightedMean(values: number[], weights: number[], indexes: number[]) {
    const total = indexes.reduce((sum, i) => sum + weights[i], 0);
    if (total === 0) return undefined;
    return indexes.reduce((sum, i) => sum + values[i] * weights[i], 0) / total;
}

/** The champion that shifts most towards long (1) or short (-1) games. */
function findDriver(
    team: DraftExtraAnalysis,
    games: number[],
    direction: 1 | -1,
) {
    let best: GamePlanDriver | undefined;
    for (const { championKey, role } of team.ratingByTime[0].championResults) {
        // By key: the order of the results can differ between time slots.
        const winrates = team.ratingByTime.map((phase) =>
            ratingToWinrate(
                phase.championResults.find((c) => c.championKey === championKey)
                    ?.rating ?? 0,
            ),
        );
        const early = weightedMean(winrates, games, EARLY_PHASES);
        const late = weightedMean(winrates, games, LATE_PHASES);
        if (early === undefined || late === undefined) continue;
        const shift = (late - early) * 100;
        if (shift * direction < MIN_DRIVER_POINTS) continue;
        if (!best || shift * direction > best.shift * direction)
            best = { championKey, role, shift };
    }
    return best;
}

/** Undefined while a team has fewer than `MIN_PLAN_PICKS` picks. */
export function analyzeGamePlan(
    draft: DraftResult,
    ally: DraftExtraAnalysis,
    enemy: DraftExtraAnalysis,
): GamePlan | undefined {
    const picks = (team: DraftExtraAnalysis) =>
        team.ratingByTime[0].championResults.length;
    if (picks(ally) < MIN_PLAN_PICKS || picks(enemy) < MIN_PLAN_PICKS)
        return undefined;

    const games = ally.ratingByTime.map(
        (phase, i) => phase.games + enemy.ratingByTime[i].games,
    );
    const phases = ally.ratingByTime.map((phase, i) =>
        ratingToWinrate(
            draft.totalRating +
                phase.totalRating -
                enemy.ratingByTime[i].totalRating,
        ),
    );
    const early = weightedMean(phases, games, EARLY_PHASES);
    const late = weightedMean(phases, games, LATE_PHASES);
    if (early === undefined || late === undefined) return undefined;

    const swing = (late - early) * 100;
    const direction = swing < 0 ? -1 : 1;
    return {
        winrate: draft.winrate,
        phases,
        early,
        late,
        timing:
            Math.abs(swing) < STEADY_POINTS
                ? "steady"
                : swing > 0
                  ? "late"
                  : "early",
        allyDriver: findDriver(ally, games, direction),
        enemyDriver: findDriver(enemy, games, direction === 1 ? -1 : 1),
    };
}
