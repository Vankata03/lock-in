import { describe, expect, test } from "bun:test";
import { Role } from "../models/Role";
import { GAME_RECORD_VERSION, GameRecord } from "../pool-comfort/game-record";
import {
    type GoalMetric,
    goalMet,
    goalResults,
    goalValue,
    parseFocusGoal,
    progressByChampion,
    recentVersusEarlier,
    describeGoal,
    moveTarget,
    suggestGoals,
    suggestedTarget,
    trend,
} from "./progress";

let nextId = 1;
const game = (over: Partial<GameRecord> = {}): GameRecord => {
    const gameId = nextId++;
    return {
        version: GAME_RECORD_VERSION,
        gameId,
        gameCreation: gameId * 1000,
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
        assists: 6,
        cs: 210,
        damageToChampions: 25_000,
        teamDamageToChampions: 100_000,
        source: "lcu-match-history",
        ...over,
    };
};

describe("averages", () => {
    test("one row per champion, most played first, remakes and ARAM left out", () => {
        const rows = progressByChampion([
            game({ championId: 51 }),
            game({ win: false, deaths: 8 }),
            game(),
            game({ durationSec: 200 }),
            game({ queueId: 450 }),
        ]);
        expect(rows.map((r) => [r.championId, r.games])).toEqual([
            [222, 2],
            [51, 1],
        ]);
        expect(rows[0]).toMatchObject({
            winRate: 0.5,
            deaths: 6,
            csPerMin: 7,
            damageShare: 0.25,
        });
    });

    test("damage share is null when no game has the team total", () => {
        expect(
            progressByChampion([game({ teamDamageToChampions: null })])[0]!
                .damageShare,
        ).toBeNull();
    });

    test("recent games against earlier ones, only with enough earlier games", () => {
        const old = Array.from({ length: 5 }, () => game({ deaths: 8 }));
        const recent = Array.from({ length: 10 }, () => game({ deaths: 3 }));
        const both = recentVersusEarlier([...recent, ...old]);
        expect(both.recent!.deaths).toBe(3);
        expect(both.earlier!.deaths).toBe(8);
        expect(
            recentVersusEarlier([...recent, ...old.slice(1)]).earlier,
        ).toBeNull();
        expect(recentVersusEarlier([])).toEqual({
            recent: null,
            earlier: null,
        });
    });
});

describe("trend", () => {
    test("oldest first with a rolling average", () => {
        const games = [2, 4, 6].map((deaths) => game({ deaths }));
        const points = trend([...games].reverse(), "deaths", 2);
        expect(points.map((p) => p.value)).toEqual([2, 4, 6]);
        expect(points.map((p) => p.average)).toEqual([2, 3, 5]);
    });

    test("skips games without the value", () => {
        const points = trend(
            [game({ teamDamageToChampions: null }), game()],
            "damageShare",
        );
        expect(points.map((p) => p.value)).toEqual([0.25]);
    });
});

test("support games do not count for CS per minute", () => {
    const games = [game(), game({ cs: 30, role: Role.Support })];
    expect(recentVersusEarlier(games).recent!.csPerMin).toBe(7);
    expect(trend(games, "csPerMin")).toHaveLength(1);
    expect(trend(games, "deaths")).toHaveLength(2);
});

test("the win rate line starts at the fifth game", () => {
    const games = [true, false, true, false, true, true].map((win) =>
        game({ win }),
    );
    expect(trend(games, "win").map((p) => p.average)).toEqual([3 / 5, 4 / 6]);
});

describe("Focus Goal", () => {
    test("reads only valid stored goals", () => {
        expect(parseFocusGoal({ metric: "deaths", target: 4 })).toEqual({
            metric: "deaths",
            target: 4,
        });
        expect(parseFocusGoal(null)).toBeNull();
        expect(parseFocusGoal({ metric: "wins", target: 4 })).toBeNull();
        expect(parseFocusGoal({ metric: "deaths", target: 99 })).toBeNull();
        expect(parseFocusGoal({ metric: "deaths", target: "4" })).toBeNull();
    });

    test("at most N deaths, at least N CS per minute", () => {
        expect(goalMet({ metric: "deaths", target: 4 }, 4)).toBe(true);
        expect(goalMet({ metric: "deaths", target: 4 }, 5)).toBe(false);
        expect(goalMet({ metric: "csPerMin", target: 8 }, 7.96)).toBe(true);
        expect(goalMet({ metric: "csPerMin", target: 8 }, 7.94)).toBe(false);
    });

    test("results newest first; CS goals skip support games", () => {
        const games = [
            game({ cs: 150 }),
            game({ cs: 240 }),
            game({ cs: 30, role: Role.Support }),
        ];
        const cs = goalResults({ metric: "csPerMin", target: 7 }, games);
        expect(cs.map((r) => r.met)).toEqual([true, false]);
        expect(
            goalResults({ metric: "deaths", target: 4 }, games),
        ).toHaveLength(3);
    });

    test("suggests one step better than the recent average", () => {
        const games = [game({ deaths: 6 }), game({ deaths: 7 })];
        expect(suggestedTarget("deaths", games)).toBe(6);
        expect(suggestedTarget("csPerMin", games)).toBe(7.5);
        expect(suggestedTarget("deaths", [])).toBe(5);
    });
});

describe("suggestGoals", () => {
    /** Older games first, so the last ones are the latest. */
    const games = (count: number, over: (i: number) => Partial<GameRecord>) =>
        Array.from({ length: count }, (_, i) => game(over(i)));
    const cs = (perMin: number) => perMin * 30;
    const usual = games(30, (i) => ({
        deaths: 5 + (i % 3),
        cs: cs(7 + (i % 3) / 2),
    }));

    test("takes the metric that slipped most against earlier games", () => {
        const deaths = games(20, (i) => ({
            deaths: 8 + (i % 3),
            cs: cs(7 + (i % 3) / 2),
        }));
        const more = suggestGoals([...usual, ...deaths], null)[0]!;
        expect(more.goal).toEqual({ metric: "deaths", target: 8 });
        expect(more).toMatchObject({ role: Role.Bottom, games: 20, met: 7 });
        expect(more.earlierAverage).toBeCloseTo(6);

        const minions = games(20, (i) => ({
            deaths: 5 + (i % 3),
            cs: cs(5 + (i % 3) / 2),
        }));
        expect(suggestGoals([...usual, ...minions], null)[0]!.goal).toEqual({
            metric: "csPerMin",
            // 5.5 is already met in most of those games.
            target: 6,
        });
    });

    test("looks only at the main role", () => {
        const jungle = games(12, () => ({ role: Role.Jungle, deaths: 15 }));
        const suggestion = suggestGoals([...usual, ...jungle], null)[0]!;
        expect(suggestion.role).toBe(Role.Bottom);
        expect(suggestion.average).toBeLessThan(7);
    });

    test("needs enough games, and defaults to deaths without earlier ones", () => {
        expect(suggestGoals(usual.slice(0, 9), null)).toEqual([]);
        expect(suggestGoals(usual.slice(0, 12), null)).toMatchObject([
            { goal: { metric: "deaths" }, earlierAverage: null },
        ]);
    });

    test("supports never get a CS goal", () => {
        const support = games(40, (i) => ({
            role: Role.Support,
            deaths: 5 + (i % 2),
            cs: i < 20 ? 60 : 10,
        }));
        expect(suggestGoals(support, null)[0]!.goal.metric).toBe("deaths");
    });

    test("a goal still being worked on is left alone, an easy one is not", () => {
        expect(suggestGoals(usual, { metric: "deaths", target: 5 })).toEqual(
            [],
        );
        const easy = suggestGoals(usual, { metric: "deaths", target: 9 });
        expect(easy).toHaveLength(1);
        if (easy[0]!.goal.metric === "deaths")
            expect(easy[0]!.goal.target).toBeLessThan(9);
    });

    test("lists every metric that got worse, the worst first", () => {
        const details = (i: number, vision: number, gold: number) => ({
            deaths: 5 + (i % 3),
            details: {
                goldEarned: (gold + (i % 3) * 20) * 30,
                visionScore: (vision + (i % 3) / 10) * 30,
                controlWards: null,
                turretDamage: null,
                earlyCsPerMin: 7 + (i % 3) / 2,
                teamKills: 22,
            },
        });
        const before = games(20, (i) => details(i, 1, 430));
        const latest = games(20, (i) => details(i, 0.5, 400));
        const found = suggestGoals([...before, ...latest], null);
        expect(found.map((s) => s.goal)).toEqual([
            { metric: "visionPerMin", target: 0.7 },
            { metric: "goldPerMin", target: 430 },
        ]);
        // Games without details do not hide what is known.
        expect(
            suggestGoals([...usual, ...before, ...latest], null)[0]!.goal
                .metric,
        ).toBe("visionPerMin");
    });
});

describe("goal metrics", () => {
    test("read in the unit shown, null when unknown", () => {
        const known = game({
            details: {
                goldEarned: 12_900,
                visionScore: 24,
                controlWards: 2,
                turretDamage: 4500,
                earlyCsPerMin: 7.4,
                teamKills: 20,
            },
        });
        const value = (metric: GoalMetric, record = known) =>
            goalValue(record, metric);
        expect(value("goldPerMin")).toBe(430);
        expect(value("visionPerMin")).toBeCloseTo(0.8);
        expect(value("turretDamagePerMin")).toBe(150);
        expect(value("controlWards")).toBe(2);
        expect(value("earlyCs")).toBe(74);
        expect(value("killParticipation")).toBeCloseTo(55);
        expect(value("damageShare")).toBe(25);
        expect(value("goldPerMin", game())).toBeNull();
        expect(value("earlyCs", { ...known, role: Role.Jungle })).toBeNull();
    });

    test("describe and move a target", () => {
        const goal = { metric: "visionPerMin", target: 0.7 } as const;
        expect(describeGoal(goal)).toBe("at least 0.7 vision score per minute");
        expect(moveTarget(goal, 1)).toBe(0.8);
        expect(moveTarget({ metric: "deaths", target: 0 }, -1)).toBe(0);
        expect(describeGoal({ metric: "killParticipation", target: 60 })).toBe(
            "at least 60% kill participation",
        );
    });
});
