import { describe, expect, test } from "bun:test";
import { Role } from "../models/Role";
import {
    PlayerFacts,
    buildLoadingBoard,
    championRecord,
    findGroups,
} from "./loading-board";
import type { PlayerGame, SeenPlayer, SeenPlayers } from "./players";

const game = (gameId: number, more: Partial<PlayerGame> = {}): PlayerGame => ({
    gameId,
    championId: 103,
    mapId: 11,
    win: true,
    kills: 4,
    deaths: 2,
    assists: 6,
    ...more,
});
const range = (from: number, count: number, more?: Partial<PlayerGame>) =>
    Array.from({ length: count }, (_, i) => game(from + i, more));

test("findGroups numbers the parties and leaves hidden players out", () => {
    const parties = [3, 7, 3, 7, 5].map((party, i) => ({
        puuid: i === 3 ? null : `p${i}`,
        championId: 1,
        role: null,
        isMe: false,
        party,
    }));
    const duo = { id: 0, size: 2 };
    expect(findGroups(parties)).toEqual([duo, null, duo, null, null]);
});

test("championRecord counts one champion on one map", () => {
    const games = [
        game(1),
        game(2, { win: false, kills: 0, deaths: 4, assists: 2 }),
        game(3, { championId: 1 }),
        game(4, { mapId: 12 }),
    ];
    expect(championRecord(games, 11, 103)).toEqual({
        wins: 1,
        losses: 1,
        kda: 2,
    });
    expect(championRecord(games, 11, 7).kda).toBeNull();
});

describe("buildLoadingBoard", () => {
    const player = (puuid: string | null, championId = 103): SeenPlayer => ({
        puuid,
        championId,
        role: Role.Middle,
        isMe: puuid === "me",
        party: null,
    });
    const seen: SeenPlayers = {
        stage: "game",
        ally: [player("me"), player(null)],
        opponent: [player("private"), player("waiting"), player("silent")],
    };
    const facts: Record<string, PlayerFacts> = {
        me: {
            isPrivate: false,
            level: 214,
            ranked: { queueMap: {} },
            games: range(1, 12).map((g) => ({ ...g, win: g.gameId !== 12 })),
            mastery: [
                { championId: 103, championLevel: 7, championPoints: 90_000 },
            ],
        },
        private: {
            isPrivate: true,
            level: null,
            ranked: undefined,
            games: undefined,
            mastery: undefined,
        },
        silent: {
            isPrivate: false,
            level: 30,
            ranked: null,
            games: null,
            mastery: null,
        },
    };
    const build = (s: SeenPlayers | null) =>
        buildLoadingBoard({
            seen: s,
            gameId: 5,
            mapId: 11,
            queue: "solo",
            facts: (p) => (p.riot === "failed" ? null : facts[p.puuid!]),
            championName: () => "Ahri",
        });

    test("shows what is known and says what is not", () => {
        const board = build(seen)!;
        expect(board.ally[0]).toMatchObject({
            isMe: true,
            rank: "unranked",
            recent: { wins: 11, losses: 1 },
            mastery: { level: 7, points: 90_000 },
        });
        // Newest first, ten at most.
        expect(board.ally[0]!.form).toEqual([false, ...Array(9).fill(true)]);
        expect(board.ally[1]!.status).toBe("hidden");
        expect(board.opponent.map((p) => [p.status, p.rank])).toEqual([
            ["private", null],
            ["shown", "loading"],
            ["shown", null],
        ]);
    });

    test("says so when nothing can be known about a player", () => {
        const failed = { ...player("me"), riot: "failed" as const };
        const board = build({ ...seen, ally: [failed] })!;
        expect(board.ally[0]).toMatchObject({
            status: "shown",
            rank: null,
            recent: null,
            onChampion: null,
        });
    });

    test("carries no player id", () => {
        const json = JSON.stringify(build(seen));
        for (const id of ["private", "waiting", "silent"])
            expect(json).not.toContain(`"puuid":"${id}"`);
        expect(json).not.toContain("puuid");
    });

    test("shows nothing in champion select or without two teams of five", () => {
        expect(build(null)).toBeNull();
        expect(build({ ...seen, stage: "champselect" })).toBeNull();
        expect(build({ ...seen, opponent: [] })).toBeNull();
        expect(
            build({ ...seen, ally: Array(8).fill(player("me")) }),
        ).toBeNull();
    });
});
