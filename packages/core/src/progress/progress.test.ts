import { describe, expect, test } from "bun:test";
import { Role } from "../models/Role";
import { GAME_RECORD_VERSION, GameRecord } from "../pool-comfort/game-record";
import {
    goalMet,
    goalResults,
    parseFocusGoal,
    progressByChampion,
    recentVersusEarlier,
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
