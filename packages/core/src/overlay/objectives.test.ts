import { describe, expect, test } from "bun:test";
import type {
    LiveAllGameData,
    LiveGameEvent,
    LivePlayer,
} from "../client/live-client";
import { formatClock, objectiveTimers } from "./objectives";

const player = (riotId: string, team: "ORDER" | "CHAOS"): LivePlayer => ({
    riotId,
    summonerName: riotId,
    championName: "",
    team,
    position: "",
    level: 1,
    isDead: false,
    items: [],
    scores: { kills: 0, deaths: 0, assists: 0, creepScore: 0 },
});

const game = (
    gameTime: number,
    events: Omit<LiveGameEvent, "id">[] = [],
    over: Partial<NonNullable<LiveAllGameData["gameData"]>> = {},
): LiveAllGameData => ({
    activePlayer: null,
    allPlayers: [
        player("Blue#EUW", "ORDER"),
        player("Red#EUW", "CHAOS"),
        player("Twin#ONE", "ORDER"),
        player("Twin#TWO", "CHAOS"),
    ],
    events: events.map((e, id) => ({ id, ...e })),
    gameData: {
        gameTime,
        gameMode: "CLASSIC",
        mapNumber: 11,
        mapTerrain: "Default",
        ...over,
    },
});

const dragon = (time: number, killerName: string, dragonType = "Fire") => ({
    name: "DragonKill",
    time,
    killerName,
    dragonType,
});

const pit = (g: LiveAllGameData, i: number) => objectiveTimers(g)[i];

describe("dragon", () => {
    test("first at 5:00, then 5:00 after each kill", () => {
        expect(pit(game(240), 0)).toEqual({
            kind: "dragon",
            spawnsAt: 300,
            seconds: 60,
            up: false,
        });
        expect(pit(game(301), 0)).toMatchObject({ up: true, seconds: 0 });
        expect(pit(game(410, [dragon(400, "Blue")]), 0)).toMatchObject({
            kind: "dragon",
            spawnsAt: 700,
        });
    });

    test("Elder 6:00 after one team's fourth dragon", () => {
        const kills = [400, 710, 1020].map((t) => dragon(t, "Blue"));
        const three = game(1100, [...kills, dragon(1330, "Red")]);
        expect(pit(three, 0)).toMatchObject({
            kind: "dragon",
            spawnsAt: 1630,
        });
        const four = game(1700, [...kills, dragon(1640, "Blue#EUW")]);
        expect(pit(four, 0)).toMatchObject({ kind: "elder", spawnsAt: 2000 });
        const elder = game(2100, [
            ...kills,
            dragon(1640, "Blue"),
            dragon(2050, "Red", "Elder"),
        ]);
        expect(pit(elder, 0)).toMatchObject({ kind: "elder", spawnsAt: 2410 });
    });

    test("element of the next dragon comes from the map, then the third kill", () => {
        const kills = [
            dragon(400, "Blue", "Air"),
            dragon(710, "Red", "Water"),
            dragon(1020, "Blue", "Earth"),
        ];
        const next = (count: number, mapTerrain: string) =>
            pit(game(1100, kills.slice(0, count), { mapTerrain }), 0)!.element;
        // Not known yet: never guess from the dragons already killed.
        expect(next(0, "Default")).toBeUndefined();
        expect(next(1, "Default")).toBeUndefined();
        expect(next(2, "Default")).toBeUndefined();
        expect(next(2, "Mountain")).toBe("mountain");
        expect(next(3, "Default")).toBe("mountain");
        expect(next(3, "Something new")).toBe("mountain");
    });

    test("no dragon timer when the killers' teams are unclear", () => {
        const unclear = [400, 710, 1020, 1330].map((t) => dragon(t, "Twin"));
        // Only the Baron pit is left.
        expect(objectiveTimers(game(1400, unclear)).map((t) => t.kind)).toEqual(
            ["baron"],
        );
        expect(pit(game(800, unclear.slice(0, 2)), 0)!.kind).toBe("dragon");
        const seven = [1, 2, 3, 4, 5, 6, 7].map((i) => dragon(i * 310, "Twin"));
        expect(pit(game(2200, seven), 0)!.kind).toBe("elder");
    });

    test("an assister settles the team when the killer is unknown", () => {
        const kills = [400, 710, 1020, 1330].map((t) => ({
            ...dragon(t, "SRU_Something"),
            assisters: ["Red"],
        }));
        expect(pit(game(1400, kills), 0)!.kind).toBe("elder");
    });
});

describe("Baron pit", () => {
    test("Voidgrubs, then Herald, then Baron", () => {
        expect(pit(game(100), 1)).toMatchObject({
            kind: "grubs",
            spawnsAt: 480,
        });
        expect(pit(game(500), 1)).toMatchObject({ kind: "grubs", up: true });
        expect(pit(game(886), 1)).toMatchObject({
            kind: "herald",
            spawnsAt: 900,
        });
        expect(pit(game(1186), 1)).toMatchObject({
            kind: "baron",
            spawnsAt: 1200,
        });
    });

    test("cleared monsters move on to the next one", () => {
        const grub = (time: number) => ({ name: "HordeKill", time });
        expect(pit(game(520, [grub(500), grub(505)]), 1)!.kind).toBe("grubs");
        expect(pit(game(520, [grub(500), grub(505), grub(510)]), 1)!.kind).toBe(
            "herald",
        );
        expect(
            pit(game(1000, [{ name: "HeraldKill", time: 950 }]), 1)!.kind,
        ).toBe("baron");
    });

    test("Baron comes back 6:00 after a kill", () => {
        expect(
            pit(game(1500, [{ name: "BaronKill", time: 1400 }]), 1),
        ).toMatchObject({ kind: "baron", spawnsAt: 1760, up: false });
    });
});

test("no timers outside a normal Summoner's Rift game", () => {
    expect(objectiveTimers(game(100, [], { gameMode: "ARAM" }))).toEqual([]);
    expect(objectiveTimers(game(100, [], { gameMode: "SWIFTPLAY" }))).toEqual(
        [],
    );
    expect(objectiveTimers(game(100, [], { mapNumber: 12 }))).toEqual([]);
    expect(objectiveTimers({ ...game(100), gameData: null })).toEqual([]);
});

test("clock format", () => {
    expect(formatClock(65)).toBe("1:05");
    expect(formatClock(0)).toBe("0:00");
    expect(formatClock(1200)).toBe("20:00");
});
