// Data Dragon item data as the overlay needs it: prices, recipes and tags.
// Built from `item.json` (`data` object keyed by item id).

/** One entry of Data Dragon's `item.json` `data`, only the fields used here. */
export type DdragonItem = {
    name?: string;
    description?: string;
    tags?: string[];
    /** Component item ids, as strings. The same id can appear twice. */
    from?: string[];
    /** Item ids this builds into, as strings. */
    into?: string[];
    /** The item this one turns from, e.g. Manamune for Muramana. */
    specialRecipe?: number;
    gold?: { base?: number; total?: number; purchasable?: boolean };
    /** Map availability by map id ("11" is Summoner's Rift). */
    maps?: Record<string, boolean>;
};

export type ItemInfo = {
    id: number;
    name: string;
    description: string;
    tags: string[];
    from: number[];
    into: number[];
    /** Items this turns into without a purchase, e.g. Muramana. */
    transformsInto?: number[];
    gold: { base: number; total: number };
    purchasable: boolean;
};

export type ItemBook = Record<number, ItemInfo>;

const ids = (list: string[] | undefined) =>
    (list ?? []).map(Number).filter((n) => Number.isFinite(n));

export function itemBookFromDdragon(
    data: Record<string, DdragonItem>,
): ItemBook {
    const book: ItemBook = {};
    for (const [key, item] of Object.entries(data)) {
        const id = Number(key);
        if (!Number.isFinite(id)) continue;
        book[id] = {
            id,
            name: item.name ?? `Item ${id}`,
            description: item.description ?? "",
            tags: item.tags ?? [],
            from: ids(item.from),
            into: ids(item.into),
            gold: {
                base: item.gold?.base ?? 0,
                total: item.gold?.total ?? 0,
            },
            purchasable: item.gold?.purchasable ?? true,
        };
    }
    for (const [key, item] of Object.entries(data)) {
        const source = item.specialRecipe && book[item.specialRecipe];
        if (source)
            source.transformsInto = [
                ...(source.transformsInto ?? []),
                Number(key),
            ];
    }
    return book;
}

/**
 * Starting items, consumables and trinkets: no recipe in either direction
 * (Doran's Blade, potions, wards).
 */
export function isStarterItem(item: ItemInfo) {
    return item.from.length === 0 && item.into.length === 0;
}

/** Below this total price a finished item does not count as a full item slot. */
export const COMPLETED_ITEM_MIN_GOLD = 2000;

/**
 * A finished item: built from components, builds into nothing and costs at
 * least COMPLETED_ITEM_MIN_GOLD. Legendary items match; boots and components
 * do not.
 */
export function isCompletedItem(item: ItemInfo | undefined) {
    return (
        item !== undefined &&
        item.from.length > 0 &&
        item.into.length === 0 &&
        item.gold.total >= COMPLETED_ITEM_MIN_GOLD
    );
}

/**
 * A full-price item that is not boots. Unlike `isCompletedItem` it also holds
 * for items that turn into another one, such as Manamune, and for ids the
 * book does not know (items removed since).
 */
export function isBigItem(id: number, book: ItemBook) {
    const item = book[id];
    if (!item) return true;
    return !isBoots(item) && item.gold.total >= COMPLETED_ITEM_MIN_GOLD;
}

/** `id` and everything it can become, by purchase or by transforming. */
export function laterForms(id: number, book: ItemBook, seen = new Set([id])) {
    const item = book[id];
    for (const next of [
        ...(item?.into ?? []),
        ...(item?.transformsInto ?? []),
    ]) {
        if (seen.has(next)) continue;
        seen.add(next);
        laterForms(next, book, seen);
    }
    return seen;
}

export function isBoots(item: ItemInfo | undefined) {
    return item?.tags.includes("Boots") ?? false;
}

/** Item ids in a scoreboard row, one entry per occupied slot. */
export function inventoryIds(items: { itemID: number }[]) {
    return items.map((i) => i.itemID).filter((id) => id > 0);
}

/** Multiset of item ids. */
export type ItemPool = Map<number, number>;

export function poolOf(itemIds: number[]): ItemPool {
    const pool: ItemPool = new Map();
    for (const id of itemIds) pool.set(id, (pool.get(id) ?? 0) + 1);
    return pool;
}

export function takeFromPool(pool: ItemPool, id: number) {
    const n = pool.get(id) ?? 0;
    if (n <= 0) return false;
    if (n === 1) pool.delete(id);
    else pool.set(id, n - 1);
    return true;
}
