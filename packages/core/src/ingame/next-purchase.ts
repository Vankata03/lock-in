// Next affordable purchase: which item of the recommended path to buy next,
// what it still costs given the components the Player already holds, and,
// when the Player cannot afford it yet, the best component toward it.
import {
    ItemBook,
    ItemPool,
    inventoryIds,
    isBoots,
    isStarterItem,
    poolOf,
    takeFromPool,
} from "./items";

/**
 * - `owned`: the item, or an upgrade of it, is in the inventory.
 * - `passed`: a starting item the Player has moved past (sold or never bought
 *   once a real item is held).
 * - `todo`: still to buy.
 */
export type PathItemStatus = "owned" | "passed" | "todo";

/** Every item `id` can be upgraded into, recursively. */
function upgradesOf(id: number, book: ItemBook, seen = new Set<number>()) {
    for (const next of book[id]?.into ?? []) {
        if (seen.has(next)) continue;
        seen.add(next);
        upgradesOf(next, book, seen);
    }
    return seen;
}

/**
 * Matches the recommended path against the inventory. Each held item counts
 * for at most one path item. Returns what is left over, which is what can
 * be credited as components toward the next item.
 *
 * Boots: you can hold one pair, so any upgraded boots satisfy a boots entry
 * in the path even when they are a different pair.
 */
export function matchPath(path: number[], inventory: number[], book: ItemBook) {
    const pool = poolOf(inventory);
    const status: PathItemStatus[] = path.map(() => "todo");

    // Exact matches first, so an upgrade rule never takes an item that a
    // later path entry names exactly.
    path.forEach((id, i) => {
        if (takeFromPool(pool, id)) status[i] = "owned";
    });

    const movedPastStart = inventory.some((id) => {
        const item = book[id];
        return item !== undefined && !isStarterItem(item);
    });

    path.forEach((id, i) => {
        if (status[i] !== "todo") return;
        const item = book[id];
        if (!item) return;

        const upgrades = upgradesOf(id, book);
        const upgrade = [...pool.keys()].find((held) => upgrades.has(held));
        if (upgrade !== undefined) {
            takeFromPool(pool, upgrade);
            status[i] = "owned";
            return;
        }

        if (isBoots(item)) {
            const otherBoots = [...pool.keys()].find(
                (held) => held !== 1001 && isBoots(book[held]),
            );
            if (otherBoots !== undefined) {
                takeFromPool(pool, otherBoots);
                status[i] = "owned";
                return;
            }
        }

        if (isStarterItem(item) && movedPastStart) status[i] = "passed";
    });

    return { status, pool };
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

export type ComponentPurchase = {
    itemId: number;
    remainingCost: number;
};

/**
 * Components of `id` not yet held, each with its remaining cost. Walks the
 * recipe in Data Dragon order with one shared pool, so a held component is
 * credited to exactly one branch.
 */
function missingComponents(id: number, pool: ItemPool, book: ItemBook) {
    const out: ComponentPurchase[] = [];
    const walk = (componentId: number) => {
        if (takeFromPool(pool, componentId)) return;
        out.push({
            itemId: componentId,
            remainingCost: remainingCost(componentId, new Map(pool), book),
        });
        for (const c of book[componentId]?.from ?? []) walk(c);
    };
    for (const c of book[id]?.from ?? []) walk(c);
    return out;
}

export type NextPurchase = {
    itemId: number;
    /** Index in the recommended path. */
    pathIndex: number;
    /** Full shop price. */
    totalCost: number;
    /** Price after crediting components the Player holds. */
    remainingCost: number;
    affordable: boolean;
    /**
     * When the item is not affordable: the most valuable component toward it
     * that the Player can buy now. Null when nothing is affordable.
     */
    component: ComponentPurchase | null;
};

/**
 * The first item of the path that is still to buy and known to Data Dragon.
 * Null when the whole path is owned (or the path is empty).
 */
export function nextPurchase(
    path: number[],
    items: { itemID: number }[],
    gold: number,
    book: ItemBook,
): NextPurchase | null {
    const inventory = inventoryIds(items);
    const { status, pool } = matchPath(path, inventory, book);
    const pathIndex = path.findIndex(
        (id, i) => status[i] === "todo" && book[id] !== undefined,
    );
    if (pathIndex === -1) return null;
    const itemId = path[pathIndex]!;
    const item = book[itemId]!;

    const cost = remainingCost(itemId, new Map(pool), book);
    const affordable = cost <= gold;
    let component: ComponentPurchase | null = null;
    if (!affordable) {
        for (const c of missingComponents(itemId, new Map(pool), book)) {
            if (c.remainingCost <= 0 || c.remainingCost > gold) continue;
            const value = book[c.itemId]?.gold.total ?? 0;
            const best = component
                ? (book[component.itemId]?.gold.total ?? 0)
                : -1;
            if (value > best) component = c;
        }
    }

    return {
        itemId,
        pathIndex,
        totalCost: item.gold.total,
        remainingCost: cost,
        affordable,
        component,
    };
}
