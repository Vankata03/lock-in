import { describe, expect, test } from "bun:test";
import listPage from "./fixtures/match-history-list.json";
import gameDetail from "./fixtures/match-history-game.json";
import {
    GameRecord,
    MatchHistoryGameInput,
    durationInSeconds,
    gameIdFromStoreName,
    gameStoreName,
    isGameRecord,
    mergeGameRecords,
    normalizeMatchHistoryGame,
    roleFromTimeline,
    withChampSelectRole,
    withTeamTotals,
} from "./game-record";
import { Role } from "../models/Role";

const player = { puuid: "player-puuid-0000", summonerId: 111 };
const listGames = listPage.games.games as MatchHistoryGameInput[];
const detail = gameDetail as MatchHistoryGameInput;

describe("normalizeMatchHistoryGame", () => {
    test("list page: the Player's own numbers, no team total", () => {
        const r = normalizeMatchHistoryGame(listGames[0]!, player)!;
        expect(r).toEqual({
            details: {
                goldEarned: 11000,
                visionScore: null,
                controlWards: null,
                turretDamage: null,
                earlyCsPerMin: null,
                teamKills: null,
            },
            version: 1,
            gameId: 3300000003,
            gameCreation: 1765400000000,
            queueId: 420,
            mapId: 11,
            championId: 222,
            role: Role.Bottom,
            lane: "BOTTOM",
            laneRole: "DUO_CARRY",
            win: true,
            durationSec: 1805,
            kills: 9,
            deaths: 3,
            assists: 7,
            cs: 222,
            damageToChampions: 0,
            teamDamageToChampions: null,
            source: "lcu-match-history",
        });
    });

    test("list page without identities still finds the lone participant", () => {
        const { participantIdentities: _, ...game } = listGames[1]!;
        const r = normalizeMatchHistoryGame(game)!;
        expect(r.championId).toBe(51);
        expect(r.win).toBe(false);
    });

    test("game detail: finds the Player by puuid and sums the team damage", () => {
        const r = normalizeMatchHistoryGame(detail, player)!;
        expect(r.championId).toBe(222);
        expect(r.damageToChampions).toBe(25000);
        expect(r.teamDamageToChampions).toBe(
            18000 + 12000 + 9000 + 25000 + 5000,
        );
    });

    test("never stores other players' identities", () => {
        const json = JSON.stringify(normalizeMatchHistoryGame(detail, player));
        expect(json).not.toContain("puuid");
        expect(json).not.toContain("OtherPlayer");
        expect(json).not.toContain("PlayerName");
        // Other champions in the game are not kept either.
        expect(json).not.toContain("412");
    });

    test("detail without the Player identity gives null", () => {
        expect(
            normalizeMatchHistoryGame(detail, { puuid: "nobody" }),
        ).toBeNull();
    });

    test("withTeamTotals fills the list record from the detail", () => {
        const r = normalizeMatchHistoryGame(listGames[0]!, player)!;
        const filled = withTeamTotals(r, detail, player);
        expect(filled.teamDamageToChampions).toBe(69000);
        expect(filled.damageToChampions).toBe(25000);
        expect(filled.cs).toBe(r.cs);
        expect(withTeamTotals(r, null, player)).toBe(r);
        // A detail for another game is ignored.
        expect(withTeamTotals(r, { ...detail, gameId: 1 }, player)).toBe(r);
    });
});

describe("helpers", () => {
    test("roleFromTimeline", () => {
        expect(roleFromTimeline("BOTTOM", "DUO_CARRY")).toBe(Role.Bottom);
        expect(roleFromTimeline("BOTTOM", "DUO_SUPPORT")).toBe(Role.Support);
        expect(roleFromTimeline("MID", "SOLO")).toBe(Role.Middle);
        expect(roleFromTimeline("JUNGLE", "NONE")).toBe(Role.Jungle);
        expect(roleFromTimeline("TOP", "SOLO")).toBe(Role.Top);
        expect(roleFromTimeline("NONE", "NONE")).toBeNull();
        expect(roleFromTimeline(undefined, undefined)).toBeNull();
    });

    test("durationInSeconds reads large values as milliseconds", () => {
        expect(durationInSeconds(1805)).toBe(1805);
        expect(durationInSeconds(1805000)).toBe(1805);
    });

    test("store names", () => {
        expect(gameStoreName(3300000003)).toBe("games/3300000003");
        expect(gameIdFromStoreName("games/3300000003")).toBe(3300000003);
        expect(gameIdFromStoreName("snapshots/1")).toBeNull();
    });

    test("isGameRecord", () => {
        expect(isGameRecord(normalizeMatchHistoryGame(detail, player))).toBe(
            true,
        );
        expect(isGameRecord({ gameId: 1 })).toBe(false);
        expect(isGameRecord(null)).toBe(false);
    });
});

describe("withChampSelectRole", () => {
    const record = {
        ...normalizeMatchHistoryGame(detail, player)!,
        role: Role.Jungle,
    };

    test("the assigned role wins over match history, also for top (0)", () => {
        expect(withChampSelectRole(record, Role.Bottom)).toEqual({
            ...record,
            role: Role.Bottom,
            roleFromChampSelect: true,
        });
        expect(withChampSelectRole(record, Role.Top).role).toBe(Role.Top);
    });

    test("no known role leaves the record alone", () => {
        expect(withChampSelectRole(record, undefined)).toBe(record);
        expect(withChampSelectRole(record, 9)).toBe(record);
    });
});

describe("mergeGameRecords", () => {
    const a = normalizeMatchHistoryGame(listGames[0]!, player)!;
    const b = normalizeMatchHistoryGame(listGames[1]!, player)!;

    test("is idempotent: merging the same games twice changes nothing", () => {
        const first = mergeGameRecords([], [a, b]);
        expect(first.merged.length).toBe(2);
        expect(first.changed.length).toBe(2);
        const second = mergeGameRecords(first.merged, [a, b, a]);
        expect(second.merged).toEqual(first.merged);
        expect(second.changed).toEqual([]);
    });

    test("newest first", () => {
        const { merged } = mergeGameRecords([b], [a]);
        expect(merged.map((r) => r.gameId)).toEqual([a.gameId, b.gameId]);
    });

    test("details replace a record without them, never the reverse", () => {
        const { details: _, ...bare } = a;
        expect(mergeGameRecords([bare], [a]).changed).toEqual([a]);
        expect(mergeGameRecords([a], [bare]).changed).toEqual([]);
    });

    test("only replaces a record to add a missing team total", () => {
        const full: GameRecord = { ...a, teamDamageToChampions: 69000 };
        const up = mergeGameRecords([a], [full]);
        expect(up.changed).toEqual([full]);
        const down = mergeGameRecords([full], [a]);
        expect(down.changed).toEqual([]);
        expect(down.merged[0]!.teamDamageToChampions).toBe(69000);
    });
});
