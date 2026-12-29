import { describe, expect, test } from "bun:test";
import gameDetail from "./fixtures/match-history-game.json";
import listPage from "./fixtures/match-history-list.json";
import {
    GameRecord,
    MatchHistoryGameInput,
    normalizeMatchHistoryGame,
} from "./game-record";
import { SeedDeps, seedGameStore } from "./seed";

const player = { puuid: "player-puuid-0000" };
const template = listPage.games.games[0] as MatchHistoryGameInput;

/** A Player-only list game with the given id, newest = highest id. */
function listGame(gameId: number): MatchHistoryGameInput {
    return { ...template, gameId, gameCreation: gameId };
}

/** Fake client holding `total` games; `window` limits how far back it serves. */
function fakeClient(total: number, opts: { ignoreBegIndex?: boolean } = {}) {
    const games = Array.from({ length: total }, (_, i) => listGame(total - i));
    const calls: string[] = [];
    const written: GameRecord[] = [];
    const deps: SeedDeps = {
        fetchPage: async (beg, end) => {
            calls.push(`page ${beg}-${end}`);
            const from = opts.ignoreBegIndex ? 0 : beg;
            return games.slice(from, from + (end - beg));
        },
        fetchGame: async (gameId) => {
            calls.push(`game ${gameId}`);
            return {
                ...(gameDetail as MatchHistoryGameInput),
                gameId,
            };
        },
        stored: new Map(),
        write: async (r) => {
            written.push(r);
        },
        sleep: async () => {},
        player,
    };
    return { deps, calls, written };
}

describe("seedGameStore", () => {
    test("pages until the client returns no games", async () => {
        const { deps, written, calls } = fakeClient(45);
        const result = await seedGameStore(deps, { pageSize: 20 });
        expect(result.stopReason).toBe("end");
        expect(result.pages).toBe(4);
        expect(written.length).toBe(45);
        expect(calls.filter((c) => c.startsWith("page"))).toEqual([
            "page 0-20",
            "page 20-40",
            "page 40-60",
            "page 45-65",
        ]);
    });

    test("stops when the client repeats the same window", async () => {
        const { deps, written } = fakeClient(60, { ignoreBegIndex: true });
        const result = await seedGameStore(deps, { pageSize: 20 });
        expect(result.stopReason).toBe("end");
        expect(result.pages).toBe(2);
        expect(written.length).toBe(20);
    });

    test("stops at the hard cap", async () => {
        const { deps, written } = fakeClient(500);
        const result = await seedGameStore(deps, {
            pageSize: 20,
            maxGames: 100,
        });
        expect(result.stopReason).toBe("cap");
        expect(result.pages).toBe(5);
        expect(written.length).toBe(100);
    });

    test("unavailable client stops at once", async () => {
        const { deps } = fakeClient(10);
        deps.fetchPage = async () => null;
        const result = await seedGameStore(deps);
        expect(result.stopReason).toBe("unavailable");
        expect(result.added).toEqual([]);
    });

    test("fetches the detail once per new game and fills team totals", async () => {
        const { deps, written, calls } = fakeClient(3);
        await seedGameStore(deps);
        expect(calls.filter((c) => c.startsWith("game")).length).toBe(3);
        expect(written.every((r) => r.teamDamageToChampions === 69000)).toBe(
            true,
        );
    });

    test("re-seeding skips stored games: no duplicates, no detail calls", async () => {
        const first = fakeClient(30);
        await seedGameStore(first.deps);
        const second = fakeClient(32);
        second.deps.stored = new Map(first.written.map((r) => [r.gameId, r]));
        const result = await seedGameStore(second.deps);
        expect(result.added.map((r) => r.gameId)).toEqual([32, 31]);
        expect(second.calls.filter((c) => c.startsWith("game"))).toEqual([
            "game 32",
            "game 31",
        ]);
    });

    test("adds details once to games stored without them", async () => {
        const { details: _, ...bare } = normalizeMatchHistoryGame(
            listGame(1),
            player,
        )!;
        const old: GameRecord = {
            ...bare,
            role: 3,
            roleFromChampSelect: true,
            teamDamageToChampions: 5,
        };
        const run = fakeClient(1);
        run.deps.stored = new Map([[1, old]]);
        const { added } = await seedGameStore(run.deps);
        expect(added).toHaveLength(1);
        expect(added[0]).toMatchObject({ role: 3, roleFromChampSelect: true });
        expect(added[0]!.details!.teamKills).toBeGreaterThan(0);

        const again = fakeClient(1);
        again.deps.stored = new Map([[1, added[0]!]]);
        expect((await seedGameStore(again.deps)).added).toEqual([]);
        expect(again.calls.some((c) => c.startsWith("game"))).toBe(false);
    });

    test("skips the detail call when not wanted", async () => {
        const { deps, calls, written } = fakeClient(2);
        deps.wantsTeamTotals = () => false;
        await seedGameStore(deps);
        expect(calls.some((c) => c.startsWith("game"))).toBe(false);
        expect(written[0]!.teamDamageToChampions).toBeNull();
    });

    test("sleeps before every client call", async () => {
        const { deps } = fakeClient(3);
        let sleeps = 0;
        deps.sleep = async (ms) => {
            expect(ms).toBe(7);
            sleeps++;
        };
        await seedGameStore(deps, { delayMs: 7 });
        // 2 list calls + 3 detail calls.
        expect(sleeps).toBe(5);
    });
});
