import { describe, expect, test } from "bun:test";
import type { LiveAllGameData, LivePlayer } from "../client/live-client";
import {
    averageGameMinutes,
    benchmarkStoreName,
    lolalyticsLane,
    lolalyticsSlug,
    lolalyticsTier,
    parseLolalyticsPage,
    targetsFromBenchmark,
} from "./benchmarks";
import items from "./fixtures/ddragon-items.json";
import {
    DdragonItemPrice,
    itemGold,
    itemGoldBoard,
    itemPricesFromDdragon,
    selfStats,
} from "./live-stats";
import { overlayAction } from "./window-lifecycle";

// A trimmed, hand-written page in the shape of a Lolalytics build page:
// summary block in markup, game-length distribution in the Qwik state, with
// one value stored as a reference ("3" → objs[3]).
const QWIK_STATE = JSON.stringify({
    objs: [
        { time: "1", timeWin: "2" },
        { "1": 0, "2": 10, "3": 0, "4": 30, "5": "3", "6": 0, "7": 0 },
        { "1": 0, "2": 5, "3": 0, "4": 15, "5": 30, "6": 0, "7": 0 },
        60,
    ],
});
const PAGE = `<html><body>
<div><span>Kills:</span> 7.3</div><div>Deaths: 6.35</div>
<div>Assists: <b>4.36</b></div><div>Gold: 13,352</div>
<div>Minions Killed: 215.67</div><div>Jungle CS: 5.9</div>
<div>Max Kill Spree: 3.43</div><div>Average Gold Win Rate: 49.95 %</div>
<script type="qwik/json">${QWIK_STATE}</script>
</body></html>`;

describe("benchmarks", () => {
    test("slugs follow Lolalytics names", () => {
        expect(lolalyticsSlug("Kai'Sa")).toBe("kaisa");
        expect(lolalyticsSlug("Dr. Mundo")).toBe("drmundo");
        expect(lolalyticsSlug("Nunu & Willump")).toBe("nunu");
        expect(lolalyticsSlug("Renata Glasc")).toBe("renata");
        expect(lolalyticsSlug("")).toBeUndefined();
    });

    test("lanes and tiers", () => {
        expect(lolalyticsLane("UTILITY")).toBe("support");
        expect(lolalyticsLane("")).toBeUndefined();
        expect(lolalyticsTier("PLATINUM")).toBe("platinum");
        expect(lolalyticsTier("NONE")).toBe("all");
        expect(lolalyticsTier(undefined)).toBe("all");
        expect(benchmarkStoreName("garen", undefined, "gold")).toBe(
            "benchmarks/garen-any-gold",
        );
    });

    test("average game length from the bucket distribution", () => {
        // 10 games at 17.5, 30 at 27.5, 60 at 32.5.
        expect(averageGameMinutes(PAGE)).toBeCloseTo(29.5, 5);
        expect(averageGameMinutes("<html></html>")).toBeUndefined();
    });

    test("parses the summary block", () => {
        expect(parseLolalyticsPage(PAGE)).toEqual({
            kills: 7.3,
            deaths: 6.35,
            assists: 4.36,
            gold: 13352,
            minions: 215.67,
            jungleCs: 5.9,
            minutes: 29.5,
        });
    });

    test("a page without the summary gives null", () => {
        expect(parseLolalyticsPage("<html>Not found</html>")).toBeNull();
        expect(
            parseLolalyticsPage(PAGE.replace("Jungle CS", "Jungle")),
        ).toBeNull();
    });

    test("targets per minute", () => {
        const t = targetsFromBenchmark(parseLolalyticsPage(PAGE)!);
        expect(t.csPerMin).toBeCloseTo((215.67 + 5.9) / 29.5, 5);
        expect(t.kda).toBeCloseTo((7.3 + 4.36) / 6.35, 5);
        expect(t.goldPerMin).toBeCloseTo(13352 / 29.5, 5);
    });
});

const prices = itemPricesFromDdragon(
    items as unknown as Record<string, DdragonItemPrice>,
);

const player = (
    name: string,
    team: "ORDER" | "CHAOS",
    position: string,
    itemIds: number[],
    scores = { kills: 0, deaths: 0, assists: 0, creepScore: 0 },
): LivePlayer => ({
    riotId: name,
    summonerName: name,
    championName: name,
    team,
    position,
    level: 1,
    isDead: false,
    items: itemIds.map((itemID, slot) => ({ itemID, count: 1, slot })),
    scores,
});

const game = (gameTime: number): LiveAllGameData => ({
    activePlayer: {
        riotId: "Me",
        summonerName: "Me",
        currentGold: 450,
        level: 9,
        fullRunes: null,
    },
    allPlayers: [
        player("EnemySupport", "CHAOS", "UTILITY", []),
        player("Me", "ORDER", "BOTTOM", [1001, 1036], {
            kills: 3,
            deaths: 2,
            assists: 5,
            creepScore: 120,
        }),
        player("AllyTop", "ORDER", "TOP", [1001]),
        player("EnemyBot", "CHAOS", "BOTTOM", [1036, 1036]),
        player("EnemyTop", "CHAOS", "TOP", []),
    ],
    events: [],
    gameData: {
        gameTime,
        gameMode: "CLASSIC",
        mapNumber: 11,
        mapTerrain: "Default",
    },
});

describe("live stats", () => {
    test("item gold uses total price times count", () => {
        expect(prices[1001]).toBe(300);
        expect(itemGold([{ itemID: 1036, count: 2, slot: 0 }], prices)).toBe(
            prices[1036] * 2,
        );
        expect(itemGold([{ itemID: 999999, count: 1, slot: 0 }], prices)).toBe(
            0,
        );
    });

    test("self stats per minute", () => {
        const s = selfStats(game(600), prices)!;
        expect(s.cs).toBe(120);
        expect(s.csPerMin).toBe(12);
        expect(s.kda).toBe(4);
        expect(s.goldPerMin).toBeCloseTo((300 + prices[1036] + 450) / 10, 5);
    });

    test("kill participation and lane opponent", () => {
        const g = game(600);
        g.allPlayers[3].scores.kills = 4;
        g.allPlayers[3].level = 11;
        g.allPlayers[0].scores.kills = 1;
        g.allPlayers[2].scores.kills = 1;
        const s = selfStats(g, prices)!;
        // Me: 3 kills + 5 assists of 4 team kills.
        expect(s.killParticipation).toBe(200);
        expect(s.level).toBe(1);
        // EnemyBot: 4 kills of 5 team kills.
        expect(s.opponent).toEqual({ level: 11, killParticipation: 80 });
    });

    test("no stats in the first minute", () => {
        expect(selfStats(game(30), prices)).toBeUndefined();
    });

    test("board pairs players by position, from the Player's side", () => {
        const board = itemGoldBoard(game(600), prices)!;
        expect(
            board.rows.map((r) => [r.allyChampion, r.enemyChampion]),
        ).toEqual([
            ["AllyTop", "EnemyTop"],
            ["Me", "EnemyBot"],
            [undefined, "EnemySupport"],
        ]);
        expect(board.allyOnLeft).toBe(true);
        expect(board.ally).toBe(600 + prices[1036]);
        expect(board.enemy).toBe(2 * prices[1036]);
        expect(board.diff).toBe(board.ally - board.enemy);
        expect(board.rows[1].diff).toBe(300 + prices[1036] - 2 * prices[1036]);
    });

    test("a red-side Player's team sits on the right of the scoreboard", () => {
        const g = game(600);
        for (const p of g.allPlayers)
            p.team = p.team === "ORDER" ? "CHAOS" : "ORDER";
        const board = itemGoldBoard(g, prices)!;
        expect(board.allyOnLeft).toBe(false);
        expect(board.rows[1].allyChampion).toBe("Me");
    });
});

describe("overlay lifecycle", () => {
    test("opens in game, closes after", () => {
        expect(overlayAction("InProgress")).toBe("open");
        expect(overlayAction("EndOfGame")).toBe("close");
        expect(overlayAction("Lobby")).toBe("keep");
        expect(overlayAction(undefined)).toBe("keep");
    });
});
