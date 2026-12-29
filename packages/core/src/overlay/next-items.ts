// Next items for the overlay's Tab panel: up to three options for the next
// item slot, with their Coachless WPA, what they still cost and whether they
// fit the enemy team. The Player picks; the panel never names a single item to
// buy.
//
// WPA values come unchanged from the lock-in snapshot. Second and third item
// values were loaded for the recommended build, so they are less exact once
// the Player has built something else.
import type { LivePlayer } from "../client/live-client";
import { gameItemId } from "../coachless/items";
import type { ItemStage, ItemWpaByStage, RankedWpa } from "../coachless/wpa";
import type { InGameFitLabel } from "./enemy-fit-items";
import {
    ItemBook,
    ItemPool,
    inventoryIds,
    isBoots,
    isCompletedItem,
    isStarterItem,
    poolOf,
    takeFromPool,
} from "./items";

/** Every item `id` can be upgraded into, recursively. */
function upgradesOf(id: number, book: ItemBook, seen = new Set<number>()) {
    for (const next of book[id]?.into ?? []) {
        if (seen.has(next)) continue;
        seen.add(next);
        upgradesOf(next, book, seen);
    }
    return seen;
}

const isFinishedBoots = (id: number, book: ItemBook) =>
    isBoots(book[id]) && (book[id]?.from.length ?? 0) > 0;

/**
 * True when `id` needs no purchase: it is held, an upgrade of it is held, it
 * is a pair of boots and the Player has other finished boots, or it is a
 * starting item and the Player has moved past those.
 */
export function isItemDone(id: number, inventory: number[], book: ItemBook) {
    if (inventory.includes(id)) return true;
    const item = book[id];
    if (!item) return false;
    const upgrades = upgradesOf(id, book);
    if (inventory.some((held) => upgrades.has(held))) return true;
    if (isBoots(item))
        return inventory.some((held) => isFinishedBoots(held, book));
    return (
        isStarterItem(item) &&
        inventory.some((held) => book[held] && !isStarterItem(book[held]))
    );
}

/**
 * Components whose finished items exclude each other in the shop: Last
 * Whisper, Blighting Jewel, Tiamat, Sheen and Tear of the Goddess. Data
 * Dragon does not list these groups.
 */
const EXCLUSIVE_COMPONENTS: readonly number[] = [3035, 4630, 3077, 3057, 3070];

/** True when a held finished item keeps the shop from selling `id`. */
export function isExcluded(id: number, inventory: number[], book: ItemBook) {
    return EXCLUSIVE_COMPONENTS.some(
        (component) =>
            book[id]?.from.includes(component) &&
            inventory.some(
                (held) => held !== id && book[held]?.from.includes(component),
            ),
    );
}

/** `isExcluded` for Coachless item ids, as `recommendedItemPath` needs it. */
export function shopExclusions(book: ItemBook) {
    return (id: number, others: number[]) =>
        isExcluded(gameItemId(id), others.map(gameItemId), book);
}

/**
 * Gold still needed for `id`, crediting held items from `pool` (consumed as
 * they are credited). An item held outright costs 0; otherwise its combine
 * cost (`gold.base`) plus the remaining cost of each component. A component
 * listed twice is credited twice only when two are held. Unknown items cost 0.
 */
export function remainingCost(
    id: number,
    pool: ItemPool,
    book: ItemBook,
): number {
    if (takeFromPool(pool, id)) return 0;
    const item = book[id];
    if (!item) return 0;
    if (item.from.length === 0) return item.gold.total;
    return item.from.reduce(
        (sum, component) => sum + remainingCost(component, pool, book),
        item.gold.base,
    );
}

/** Options shown at once. */
export const MAX_OPTIONS = 3;
/** Finished items, boots aside, after which there is no next item. */
const FULL_BUILD_ITEMS = 6;

const LEGENDARY_STAGES = [
    "first",
    "second",
    "third",
    "late",
] as const satisfies readonly ItemStage[];

export type NextItemOption = {
    itemId: number;
    name: string;
    wpa: number;
    /** Gold still needed after crediting held components. */
    remaining: number;
    affordable: boolean;
    /** The next item of the build shown in champion select. */
    inBuild: boolean;
    fit: InGameFitLabel[];
};

export type NextItemsInput = {
    /** WPA by build stage from the lock-in snapshot (Coachless item ids). */
    items: ItemWpaByStage;
    /** The recommended item path (Coachless item ids). */
    itemPath: number[];
    self: Pick<LivePlayer, "items">;
    gold: number;
    book: ItemBook;
    fit: (itemId: number) => InGameFitLabel[];
};

/** Stats keyed by the game's item id. */
const byGameId = (stats: RankedWpa[] | undefined) =>
    new Map((stats ?? []).map((s) => [gameItemId(s.id), s]));

/**
 * Up to MAX_OPTIONS items for the next slot: the build's next item first,
 * then the best others of the current stage by WPA. Only samples of medium or
 * high Confidence are offered as alternatives. When none of them fits the
 * enemy team, the last place goes to the best item that does, as long as its
 * WPA is not negative.
 */
export function nextItemOptions(input: NextItemsInput): NextItemOption[] {
    const { items, book } = input;
    const inventory = inventoryIds(input.self.items);
    const finished = inventory.filter((id) => isCompletedItem(book[id])).length;
    if (finished >= FULL_BUILD_ITEMS) return [];

    const stage =
        LEGENDARY_STAGES[Math.min(finished, LEGENDARY_STAGES.length - 1)]!;
    const stageStats = byGameId(items[stage]);

    const planned = input.itemPath
        .map(gameItemId)
        .find(
            (id) =>
                book[id] &&
                !isItemDone(id, inventory, book) &&
                !isExcluded(id, inventory, book),
        );
    const plannedStat =
        planned === undefined
            ? undefined
            : [
                  isBoots(book[planned]) ? byGameId(items.boots) : stageStats,
                  ...[...LEGENDARY_STAGES, "starter" as const].map((s) =>
                      byGameId(items[s]),
                  ),
              ]
                  .map((stats) => stats.get(planned))
                  .find((s) => s !== undefined);

    const chosen = new Map<number, RankedWpa>();
    if (planned !== undefined && plannedStat) chosen.set(planned, plannedStat);

    const others = [...stageStats]
        .filter(
            ([id, s]) =>
                s.confidence !== "low" &&
                !chosen.has(id) &&
                isCompletedItem(book[id]) &&
                !isItemDone(id, inventory, book) &&
                !isExcluded(id, inventory, book),
        )
        .sort(([, a], [, b]) => b.wpa - a.wpa);
    for (const [id, s] of others) {
        if (chosen.size >= MAX_OPTIONS) break;
        chosen.set(id, s);
    }

    if (![...chosen.keys()].some((id) => input.fit(id).length > 0)) {
        const fitting = others.find(
            ([id, s]) =>
                !chosen.has(id) && s.wpa >= 0 && input.fit(id).length > 0,
        );
        const last = [...chosen.keys()].pop();
        if (fitting && last !== undefined && last !== planned) {
            chosen.delete(last);
            chosen.set(...fitting);
        }
    }

    return [...chosen].map(([itemId, stat]) => {
        const remaining = remainingCost(itemId, poolOf(inventory), book);
        return {
            itemId,
            name: book[itemId]!.name,
            wpa: stat.wpa,
            remaining,
            affordable: remaining <= input.gold,
            inBuild: itemId === planned,
            fit: input.fit(itemId),
        };
    });
}
