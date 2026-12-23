import { describe, expect, test } from "bun:test";
import fixture from "./fixtures/live-allgamedata.json";
import {
    sanitizeActivePlayer,
    sanitizeAllGameData,
    sanitizeEventData,
    sanitizeGameData,
    sanitizePlayerList,
} from "./live-client";

describe("sanitizeAllGameData", () => {
    const data = sanitizeAllGameData(fixture)!;

    test("never lets respawnTimer or other hidden fields through", () => {
        const json = JSON.stringify(data);
        for (const hidden of [
            "respawnTimer",
            "summonerSpells",
            "championStats",
            "abilities",
            "wardScore",
            "rawDescription",
            "DragonType",
            "price",
        ]) {
            expect(json).not.toContain(hidden);
        }
        // Enemy runes are not on the scoreboard.
        expect(json).not.toContain("Fleet Footwork");
    });

    test("keeps the active player's gold, level and runes", () => {
        expect(data.activePlayer).toEqual({
            riotId: "Player#EUNE",
            summonerName: "Player#EUNE",
            currentGold: 1234.5,
            level: 7,
            fullRunes: {
                keystone: { id: 8005, displayName: "Press the Attack" },
                primaryRuneTree: { id: 8000, displayName: "Precision" },
                secondaryRuneTree: { id: 8300, displayName: "Inspiration" },
                generalRunes: [
                    { id: 8005, displayName: "Press the Attack" },
                    { id: 8009, displayName: "Presence of Mind" },
                ],
                statRunes: [{ id: 5005 }, { id: 5008 }],
            },
        });
    });

    test("keeps scoreboard fields of every player", () => {
        expect(data.allPlayers[1]).toEqual({
            riotId: "Enemy#EUNE",
            summonerName: "Enemy#EUNE",
            championName: "Caitlyn",
            team: "CHAOS",
            position: "BOTTOM",
            level: 8,
            isDead: true,
            items: [{ itemID: 3031, count: 1, slot: 2 }],
            scores: { kills: 1, deaths: 2, assists: 0, creepScore: 72 },
        });
    });

    test("keeps game data and kill feed entries", () => {
        expect(data.gameData).toEqual({
            gameTime: 812.4,
            gameMode: "CLASSIC",
            mapNumber: 11,
            mapTerrain: "Default",
        });
        expect(data.events).toEqual([
            { id: 0, name: "GameStart", time: 0.05 },
            {
                id: 5,
                name: "ChampionKill",
                time: 600.1,
                killerName: "Player",
                victimName: "Enemy",
                assisters: ["Ally"],
            },
            {
                id: 6,
                name: "DragonKill",
                time: 700.5,
                killerName: "Ally",
                assisters: [],
                dragonType: "Fire",
            },
        ]);
    });

    test("returns null without a game", () => {
        expect(sanitizeAllGameData(null)).toBeNull();
        expect(sanitizeAllGameData("x")).toBeNull();
    });
});

describe("single endpoint sanitizers", () => {
    test("activeplayer error (spectator) gives null", () => {
        expect(
            sanitizeActivePlayer({
                error: "Spectator mode doesn't currently support this feature",
            }),
        ).toBeNull();
    });

    test("playerlist tolerates junk and missing fields", () => {
        const players = sanitizePlayerList([
            null,
            { championName: "Jinx", respawnTimer: 9 },
        ]);
        expect(players).toEqual([
            {
                riotId: "",
                summonerName: "",
                championName: "Jinx",
                team: "ORDER",
                position: "",
                level: 0,
                isDead: false,
                items: [],
                scores: { kills: 0, deaths: 0, assists: 0, creepScore: 0 },
            },
        ]);
        expect(sanitizePlayerList(null)).toEqual([]);
    });

    test("eventdata accepts the { Events } wrapper", () => {
        expect(
            sanitizeEventData({
                Events: [
                    {
                        EventID: 1,
                        EventName: "FirstBlood",
                        EventTime: 90,
                        Recipient: "x",
                    },
                ],
            }),
        ).toEqual([{ id: 1, name: "FirstBlood", time: 90 }]);
    });

    test("epic monster kills keep who did it, dragons their type", () => {
        expect(
            sanitizeEventData({
                Events: [
                    {
                        EventID: 2,
                        EventName: "DragonKill",
                        EventTime: 400,
                        DragonType: "Earth",
                        Stolen: "False",
                        KillerName: "Ally",
                        Assisters: ["Player", 3],
                    },
                    {
                        EventID: 3,
                        EventName: "BaronKill",
                        EventTime: 1500,
                        Stolen: "False",
                        KillerName: "Enemy",
                        Assisters: [],
                    },
                ],
            }),
        ).toEqual([
            {
                id: 2,
                name: "DragonKill",
                time: 400,
                killerName: "Ally",
                assisters: ["Player"],
                dragonType: "Earth",
            },
            {
                id: 3,
                name: "BaronKill",
                time: 1500,
                killerName: "Enemy",
                assisters: [],
            },
        ]);
    });

    test("gamestats keeps only time, mode, map and terrain", () => {
        expect(
            sanitizeGameData({
                gameTime: 1,
                gameMode: "ARAM",
                mapNumber: 12,
                mapTerrain: "Default",
                other: "x",
            }),
        ).toEqual({
            gameTime: 1,
            gameMode: "ARAM",
            mapNumber: 12,
            mapTerrain: "Default",
        });
    });
});
