import { expect, test } from "bun:test";
import { PlayerReads, PlayerStats, createPlayerLoader } from "./player-loader";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function setup(overrides: Partial<PlayerReads> = {}) {
    const known: Record<string, PlayerStats | undefined> = {};
    const calls: string[] = [];
    const logged =
        <A>(kind: string, read: (puuid: string) => Promise<A>) =>
        (puuid: string) => {
            calls.push(`${kind} ${puuid}`);
            return read(puuid);
        };
    const reads: PlayerReads = {
        profile: async (p) => ({ name: p, level: 1, isPrivate: false }),
        ranked: async () => ({ queueMap: {} }),
        mastery: async () => [],
        games: async () => [],
        ...overrides,
    };
    const load = createPlayerLoader(
        {
            profile: logged("profile", reads.profile),
            ranked: logged("ranked", reads.ranked),
            mastery: logged("mastery", reads.mastery),
            games: logged("games", reads.games),
        },
        {
            all: () => known,
            set: (puuid, change) => {
                if (change)
                    known[puuid] = { ...known[puuid], ...change } as never;
                else delete known[puuid];
            },
        },
        { timeoutMs: 40, retryMs: 1 },
    );
    return { known, calls, load };
}

test("slow histories hold up neither ranks nor mastery", async () => {
    let running = 0;
    let most = 0;
    const { known, load } = setup({
        games: async () => {
            most = Math.max(most, ++running);
            await wait(20);
            running--;
            return [];
        },
    });
    load(["a", "b", "c"]);
    await wait(10);
    for (const p of ["a", "b", "c"]) {
        expect(known[p]?.ranked).toBeDefined();
        expect(known[p]?.mastery).toBeDefined();
        expect(known[p]?.games).toBeUndefined();
    }
    await wait(100);
    expect(known.c?.games).toEqual([]);
    expect(most).toBe(1);
});

test("a call that never ends does not keep the others from loading", async () => {
    const { known, load } = setup({
        games: (p) => (p === "a" ? new Promise(() => {}) : Promise.resolve([])),
    });
    load(["a", "b"]);
    await wait(60);
    expect(known.b?.games).toEqual([]);
    expect(known.a?.games).toBeUndefined();
    await wait(60);
    expect(known.a?.games).toBeNull();
});

test("a failed call is tried once more", async () => {
    let tries = 0;
    const { known, load } = setup({
        ranked: async () => {
            if (++tries === 1) throw new Error("busy");
            return { queueMap: {} };
        },
        profile: async () => null,
    });
    load(["a"]);
    await wait(30);
    expect(tries).toBe(2);
    expect(known.a).toMatchObject({ name: null, ranked: { queueMap: {} } });
});

test("reads nothing but the profile of a private player", async () => {
    const { calls, load } = setup({
        profile: async () => ({ name: "a", level: 1, isPrivate: true }),
    });
    load(["a"]);
    await wait(10);
    expect(calls).toEqual(["profile a"]);
});

test("a changed list keeps running reads and forgets players who left", async () => {
    const { known, calls, load } = setup({
        games: async () => {
            await wait(15);
            return [];
        },
    });
    load(["a", "b"]);
    await wait(5);
    load(["a", "c"]);
    await wait(60);
    expect(Object.keys(known).sort()).toEqual(["a", "c"]);
    expect(calls.filter((c) => c === "games a")).toHaveLength(1);
    expect(calls).not.toContain("games b");
    expect(known.c?.games).toEqual([]);
});
