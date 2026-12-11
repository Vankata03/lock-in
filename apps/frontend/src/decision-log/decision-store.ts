import {
    DecisionRecord,
    EogStatsInput,
    QueueContext,
    buildDecisionRecord,
    decisionStoreName,
    gameIdFromDecisionStoreName,
    isDecisionRecord,
    mergeDecisionRecords,
    withGameRecord,
} from "@draftgap/core/src/decision-log/decision-record";
import {
    gameStoreName,
    isGameRecord,
} from "@draftgap/core/src/pool-comfort/game-record";
import {
    LockInSnapshot,
    lockInSnapshotStoreName,
} from "@draftgap/core/src/snapshot/lockin-snapshot";
import { getCurrentSummoner } from "../api/lcu-api";
import { listStore, readStore, writeStore } from "../api/local-store";

/*
 * The decision log on disk: `decisions/{gameId}` in the local store, one
 * `DecisionRecord` per game (see `packages/core/src/decision-log`). Raw data
 * only; nothing in the app reads it. Desktop only.
 */

const DECISIONS_PREFIX = "decisions/";

async function readOrNull<T>(name: string) {
    try {
        return await readStore<T>(name);
    } catch {
        return null;
    }
}

async function readGameRecord(gameId: number) {
    const value = await readOrNull<unknown>(gameStoreName(gameId));
    return isGameRecord(value) ? value : null;
}

async function readDecision(gameId: number) {
    const value = await readOrNull<unknown>(decisionStoreName(gameId));
    return isDecisionRecord(value) ? value : null;
}

/** Merges `incoming` into the stored record and writes it if anything changed. */
async function mergeAndWrite(incoming: DecisionRecord) {
    const existing = await readDecision(incoming.gameId);
    const { record, changed } = mergeDecisionRecords(existing, incoming);
    if (changed) await writeStore(decisionStoreName(record.gameId), record);
    return record;
}

/**
 * Builds the decision record for a finished game from its end-of-game stats
 * and the lock-in snapshot, and merges it into the store. Returns the stored
 * record, or null when the game is not logged.
 */
export async function recordDecision(
    eog: EogStatsInput,
    queue: QueueContext | undefined,
) {
    if (typeof eog?.gameId !== "number") return null;
    const [summoner, snapshot, game] = await Promise.all([
        getCurrentSummoner().catch(() => null),
        readOrNull<LockInSnapshot>(lockInSnapshotStoreName(eog.gameId)),
        readGameRecord(eog.gameId),
    ]);
    const built = buildDecisionRecord({
        eog,
        player: summoner
            ? { puuid: summoner.puuid, summonerId: summoner.summonerId }
            : undefined,
        snapshot,
        queue,
        now: Date.now(),
    });
    if (!built) return null;
    return await mergeAndWrite(withGameRecord(built, game));
}

/**
 * Fills the result of logged games that lacked it from the game store (W1's
 * `games/{gameId}`, written from match history a little after the game).
 * With `gameId`, only that game is checked.
 */
export async function fillDecisionResults(gameId?: number) {
    const ids =
        gameId !== undefined
            ? [gameId]
            : (await listStore(DECISIONS_PREFIX))
                  .map(gameIdFromDecisionStoreName)
                  .filter((id): id is number => id !== null);
    for (const id of ids) {
        const record = await readDecision(id);
        if (!record || (record.win !== null && record.durationSec !== null))
            continue;
        const game = await readGameRecord(id);
        if (game) await mergeAndWrite(withGameRecord(record, game));
    }
}
