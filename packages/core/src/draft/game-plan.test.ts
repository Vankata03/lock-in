import { describe, expect, test } from "bun:test";
import { defaultChampionRoleData } from "../models/dataset/ChampionRoleData";
import type { Dataset } from "../models/dataset/Dataset";
import type { Role } from "../models/Role";
import { analyzeDraft } from "./analysis";
import { analyzeDraftExtra } from "./extra-analysis";
import { analyzeGamePlan } from "./game-plan";

const config = {
    ignoreChampionWinrates: false,
    riskLevel: "medium" as const,
    minGames: 0,
};

/** Win rates per game length slot; 10,000 games in each. */
const FLAT = [0.5, 0.5, 0.5, 0.5, 0.5];
const LATE = [0.4, 0.45, 0.5, 0.55, 0.6];
const EARLY = [...LATE].reverse();

type Team = [string, number[]][];

function plan(ally: Team, enemy: Team) {
    const championData = Object.fromEntries(
        [ally, enemy].flatMap((team) =>
            team.map(([key, winrates], role) => {
                const statsByTime = winrates.map((w) => ({
                    games: 10_000,
                    wins: w * 10_000,
                }));
                const statsByRole = Object.fromEntries(
                    [0, 1, 2, 3, 4].map((r) => [r, defaultChampionRoleData()]),
                );
                statsByRole[role] = {
                    ...defaultChampionRoleData(),
                    games: 50_000,
                    wins: statsByTime.reduce((sum, t) => sum + t.wins, 0),
                    statsByTime,
                };
                return [
                    key,
                    { id: key, key, name: key, i18n: {}, statsByRole },
                ];
            }),
        ),
    );
    const dataset = { championData } as unknown as Dataset;
    const comp = (team: Team) =>
        new Map(team.map(([key], role) => [role as Role, key]));
    const [a, b] = [comp(ally), comp(enemy)];
    return analyzeGamePlan(
        analyzeDraft(dataset, dataset, a, b, config),
        analyzeDraftExtra(dataset, dataset, a, b, config),
        analyzeDraftExtra(dataset, dataset, b, a, config),
    );
}

const flat = (prefix: string, n = 5): Team =>
    Array.from({ length: n }, (_, i) => [`${prefix}${i}`, FLAT]);

describe("analyzeGamePlan", () => {
    test("a scaling champion makes the team stronger late", () => {
        const p = plan([["kayle", LATE], ...flat("a", 4)], flat("b"))!;
        expect(p.timing).toBe("late");
        expect(p.phases).toHaveLength(5);
        expect(p.phases[0]).toBeLessThan(p.phases[4]);
        expect(p.early).toBeLessThan(0.5);
        expect(p.late).toBeGreaterThan(0.5);
        expect(p.winrate).toBeCloseTo(0.5, 5);
        expect(p.allyDriver?.championKey).toBe("kayle");
        expect(p.allyDriver!.shift).toBeGreaterThan(0);
        // No enemy champion shifts, so none is named.
        expect(p.enemyDriver).toBeUndefined();
    });

    test("the other team sees the same game from its side", () => {
        const ally: Team = [["kayle", LATE], ...flat("a", 4)];
        const enemy: Team = [["elise", EARLY], ...flat("b", 4)];
        const mine = plan(ally, enemy)!;
        const theirs = plan(enemy, ally)!;
        expect(theirs.timing).toBe("early");
        expect(theirs.early).toBeCloseTo(1 - mine.early, 10);
        expect(theirs.late).toBeCloseTo(1 - mine.late, 10);
        expect(mine.enemyDriver?.championKey).toBe("elise");
        expect(mine.enemyDriver!.shift).toBeLessThan(0);
        expect(theirs.allyDriver).toEqual(mine.enemyDriver);
    });

    test("teams that scale alike are steady", () => {
        const p = plan(
            [["kayle", LATE], ...flat("a", 4)],
            [["veigar", LATE], ...flat("b", 4)],
        )!;
        expect(p.timing).toBe("steady");
        expect(p.early).toBeCloseTo(p.late, 10);
    });

    test("no plan below three picks on either side", () => {
        expect(plan(flat("a", 2), flat("b"))).toBeUndefined();
        expect(plan(flat("a"), flat("b", 2))).toBeUndefined();
        expect(plan(flat("a", 3), flat("b", 3))).toBeDefined();
    });
});
