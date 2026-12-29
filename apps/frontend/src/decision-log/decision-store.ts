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
    withItemOrder,
} from "@lockin/core/src/decision-log/decision-record";
import { reviewGame } from "@lockin/core/src/decision-log/game-review";
import {
    isItemOrder,
    itemOrderStoreName,
} from "@lockin/core/src/decision-log/item-order";
import {
    gameStoreName,
    isGameRecord,
} from "@lockin/core/src/pool-comfort/game-record";
import {
    LockInSnapshot,
    lockInSnapshotStoreName,
} from "@lockin/core/src/snapshot/lockin-snapshot";
import { ItemBook, itemBookFromDdragon } from "@lockin/core/src/overlay/items";
import { getCurrentSummoner } from "../api/lcu-api";
import { listStore, readStore, writeStore } from "../api/local-store";
import { fetchDdragonVersions, fetchItems } from "../data-freshness/ddragon";

/*
 * The decision log on disk: `decisions/{gameId}` in the local store, one
 * `DecisionRecord` per game (see `packages/core/src/decision-log`). The
 * post-game card in My games reads it. Desktop only.
 */

const DECISIONS_PREFIX = "decisions/";
const ITEM_ORDERS_PREFIX = "item-orders/";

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

/** Item data of the live patch; undefined when Data Dragon is unreachable. */
async function loadItemBook() {
    try {
        const [version] = await fetchDdragonVersions();
        if (!version) return undefined;
        return itemBookFromDdragon((await fetchItems(version)).data);
    } catch {
        return undefined;
    }
}

/** Merges `incoming` into the stored record and writes it if anything changed. */
async function mergeAndWrite(incoming: DecisionRecord, items?: ItemBook) {
    const existing = await readDecision(incoming.gameId);
    const { record, changed } = mergeDecisionRecords(existing, incoming, items);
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
    const [summoner, snapshot, game, items, itemOrder] = await Promise.all([
        getCurrentSummoner().catch(() => null),
        readOrNull<LockInSnapshot>(lockInSnapshotStoreName(eog.gameId)),
        readGameRecord(eog.gameId),
        loadItemBook(),
        readOrNull<unknown>(itemOrderStoreName(eog.gameId)),
    ]);
    const built = buildDecisionRecord({
        eog,
        player: summoner
            ? { puuid: summoner.puuid, summonerId: summoner.summonerId }
            : undefined,
        snapshot,
        queue,
        items,
        itemOrder: isItemOrder(itemOrder) ? itemOrder : null,
        now: Date.now(),
    });
    if (!built) return null;
    return await mergeAndWrite(withGameRecord(built, game), items);
}

/**
 * The post-game review of one game, with the patch its WPA comes from. Null
 * when the game has no recommended build. Throws without item data.
 */
export async function loadGameReview(gameId: number) {
    const [record, snapshot, items] = await Promise.all([
        readDecision(gameId),
        readOrNull<LockInSnapshot>(lockInSnapshotStoreName(gameId)),
        loadItemBook(),
    ]);
    if (!record) return null;
    if (!items) throw new Error("Item data is unavailable");
    const review = reviewGame(record, snapshot?.buildWpa, items);
    return review && { review, patch: snapshot?.coachlessPatch ?? null };
}

/**
 * Fills the result of logged games that lacked it from the game store (W1's
 * `games/{gameId}`, written from match history a little after the game).
 * With `gameId`, only that game is checked. It also recomputes comparisons, so
 * records written by an older version, or while Data Dragon was unreachable,
 * are corrected, and adds an item order the record missed. Without item data the stored comparisons stay.
 */
export async function fillDecisionResults(gameId?: number) {
    const ids =
        gameId !== undefined
            ? [gameId]
            : (await listStore(DECISIONS_PREFIX))
                  .map(gameIdFromDecisionStoreName)
                  .filter((id): id is number => id !== null);
    const items = await loadItemBook();
    const orders = new Set(await listStore(ITEM_ORDERS_PREFIX));
    for (const id of ids) {
        const record = await readDecision(id);
        if (!record) continue;
        const complete = record.win !== null && record.durationSec !== null;
        const game = complete ? null : await readGameRecord(id);
        const order =
            !record.itemOrder && orders.has(itemOrderStoreName(id))
                ? await readOrNull<unknown>(itemOrderStoreName(id))
                : null;
        if (game || items || order)
            await mergeAndWrite(
                withItemOrder(
                    withGameRecord(record, game),
                    isItemOrder(order) ? order : null,
                ),
                items,
            );
    }
}
