import {
    GameRecord,
    gameIdFromStoreName,
    gameStoreName,
    isGameRecord,
    withChampSelectRole,
} from "@lockin/core/src/pool-comfort/game-record";
import { isCountedGame } from "@lockin/core/src/pool-comfort/comfort";
import { seedGameStore } from "@lockin/core/src/pool-comfort/seed";
import {
    LockInSnapshot,
    lockInSnapshotStoreName,
} from "@lockin/core/src/snapshot/lockin-snapshot";
import {
    getChampionMastery,
    getCurrentSummoner,
    getMatchHistory,
    getMatchHistoryGame,
} from "../api/lcu-api";
import { listStore, readStore, writeStore } from "../api/local-store";

/*
 * The local game store on disk: one file per game, `games/{gameId}.json`
 * under the app's local store folder, each holding a `GameRecord` (see
 * `packages/core/src/pool-comfort/game-record.ts`). Listing `games/` is the
 * index. Desktop only; outside it everything is empty.
 */

const GAMES_PREFIX = "games/";
const SNAPSHOTS_PREFIX = "snapshots/";

/** The record with its champion select role, when a lock-in snapshot has one. */
async function resolveRole(record: GameRecord) {
    try {
        const snapshot = await readStore<LockInSnapshot>(
            lockInSnapshotStoreName(record.gameId),
        );
        return withChampSelectRole(record, snapshot?.role);
    } catch {
        return record;
    }
}

/**
 * Every stored game record, newest first. Unreadable files are skipped.
 * Records stored before the champion select role was used are repaired.
 */
export async function loadGameRecords(): Promise<GameRecord[]> {
    const names = await listStore(GAMES_PREFIX);
    const snapshots = new Set(await listStore(SNAPSHOTS_PREFIX));
    const records: GameRecord[] = [];
    for (const name of names) {
        if (gameIdFromStoreName(name) === null) continue;
        try {
            const value = await readStore<unknown>(name);
            if (!isGameRecord(value)) continue;
            const known =
                value.roleFromChampSelect ||
                !snapshots.has(lockInSnapshotStoreName(value.gameId));
            const record = known ? value : await resolveRole(value);
            records.push(record);
            if (record !== value) await writeStore(name, record);
        } catch {
            // A broken file must not hide the other games.
        }
    }
    return records.sort((a, b) => b.gameCreation - a.gameCreation);
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Reads the client's match history and stores every game not stored yet, or
 * stored without details. Returns those records. Calls are sequential with a short pause.
 */
export async function seedGamesFromClient(
    stored: ReadonlyMap<number, GameRecord>,
) {
    const summoner = await getCurrentSummoner().catch(() => null);
    const result = await seedGameStore({
        fetchPage: async (beg, end) => {
            const history = await getMatchHistory(beg, end);
            return history?.games?.games ?? null;
        },
        fetchGame: (gameId) => getMatchHistoryGame(gameId).catch(() => null),
        stored,
        finish: resolveRole,
        write: (record) => writeStore(gameStoreName(record.gameId), record),
        sleep,
        player: summoner
            ? { puuid: summoner.puuid, summonerId: summoner.summonerId }
            : undefined,
        // Team totals only matter for games Pool Comfort counts.
        wantsTeamTotals: isCountedGame,
    });
    return result.added;
}

/** Champion mastery points by champion id; empty when unavailable. */
export async function loadMasteryPoints() {
    const points = new Map<number, number>();
    const list = await getChampionMastery().catch(() => null);
    for (const m of list ?? []) {
        if (typeof m?.championId === "number")
            points.set(m.championId, m.championPoints);
    }
    return points;
}
