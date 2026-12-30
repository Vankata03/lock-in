import type { PlayerFacts } from "@lockin/core/src/players/loading-board";
import type { PlayerGame } from "@lockin/core/src/players/players";

export type PlayerStats = PlayerFacts & {
    loadedAt: number;
    /** Riot ID; null when the client did not answer. */
    name: string | null;
};

type Profile = Pick<PlayerStats, "name" | "level" | "isPrivate">;

/** One request each. Null when the client has no answer. */
export type PlayerReads = {
    profile: (puuid: string) => Promise<Profile | null>;
    ranked: (puuid: string) => Promise<PlayerStats["ranked"] | null>;
    mastery: (puuid: string) => Promise<PlayerStats["mastery"] | null>;
    games: (puuid: string) => Promise<PlayerGame[] | null>;
};

type Kind = keyof PlayerReads;

export type PlayerStore = {
    all: () => Readonly<Record<string, PlayerStats | undefined>>;
    /** Merges into what is known; undefined forgets the player. */
    set: (puuid: string, stats: Partial<PlayerStats> | undefined) => void;
};

const KINDS = ["profile", "ranked", "mastery", "games"] as const;
const FACTS = ["ranked", "mastery", "games"] as const;
/** Ranks and games of a party that keeps playing are read again after this. */
const MAX_AGE_MS = 15 * 60_000;
const ATTEMPTS = 2;

/**
 * Reads the players' stats from the League client. The client answers calls of
 * one kind one after another, but different kinds side by side. So each kind
 * has its own queue, and the slow match histories hold up nothing else.
 */
export function createPlayerLoader(
    reads: PlayerReads,
    store: PlayerStore,
    { timeoutMs = 15_000, retryMs = 1_000 } = {},
) {
    let wanted: string[] = [];
    const busy = new Set<Kind>();
    const failures = new Map<string, number>();
    const failed = (kind: Kind, puuid: string) =>
        failures.get(`${kind} ${puuid}`) ?? 0;

    const needs = (kind: Kind, puuid: string) => {
        const known = store.all()[puuid];
        if (kind === "profile") return !known;
        // The profile comes first: nothing else is read of a private one.
        return !!known && !known.isPrivate && known[kind] === undefined;
    };

    /** Null on an error, and when the client takes too long. */
    const read = async <K extends Kind>(kind: K, puuid: string) => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const timeout = new Promise<null>((resolve) => {
            timer = setTimeout(() => resolve(null), timeoutMs);
        });
        const answer = reads[kind](puuid).catch(() => null);
        const result = await Promise.race([answer, timeout]);
        clearTimeout(timer);
        return result as Awaited<ReturnType<PlayerReads[K]>> | null;
    };

    const save = async (kind: Kind, puuid: string) => {
        const change =
            kind === "profile"
                ? await read(kind, puuid)
                : { [kind]: (await read(kind, puuid)) ?? null };
        // The player may have left the screen in the meantime.
        if (!wanted.includes(puuid) || !needs(kind, puuid)) return;
        const answered =
            change !== null && (kind === "profile" || change[kind as never]);
        if (!answered) {
            const count = failed(kind, puuid) + 1;
            failures.set(`${kind} ${puuid}`, count);
            if (count < ATTEMPTS) {
                await new Promise((r) => setTimeout(r, retryMs));
                return;
            }
        }
        if (kind !== "profile") return store.set(puuid, change!);
        store.set(puuid, {
            loadedAt: Date.now(),
            name: null,
            level: null,
            isPrivate: false,
            ranked: undefined,
            games: undefined,
            mastery: undefined,
            ...change,
        });
        start();
    };

    const work = async (kind: Kind) => {
        if (busy.has(kind)) return;
        busy.add(kind);
        try {
            for (;;) {
                const open = wanted.filter((p) => needs(kind, p));
                // Everyone gets a first try before anyone gets a second.
                const next = open.find((p) => failed(kind, p) === 0) ?? open[0];
                if (!next) return;
                await save(kind, next);
            }
        } finally {
            busy.delete(kind);
        }
    };
    const start = () => {
        for (const kind of KINDS) void work(kind);
    };

    /**
     * Loads what is not known yet about these players and forgets all others.
     * Reads already running go on, so a changed list loses no answer.
     */
    return function load(puuids: string[]) {
        wanted = puuids;
        failures.clear();
        for (const [puuid, known] of Object.entries(store.all())) {
            if (!known) continue;
            const old = Date.now() - known.loadedAt > MAX_AGE_MS;
            if (!puuids.includes(puuid) || old) {
                store.set(puuid, undefined);
                continue;
            }
            for (const fact of FACTS)
                if (known[fact] === null)
                    store.set(puuid, { [fact]: undefined });
        }
        start();
    };
}
