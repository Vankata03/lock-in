import { type ItemBook, isBigItem, laterForms } from "../overlay/items";

/*
 * The order in which the Player finished their own big items, recorded by the
 * overlay during the game (`item-orders/{gameId}` in the local store). The
 * end-of-game stats hold only the final inventory, but an item's WPA depends
 * on whether it was the first, second or third item.
 */

export const ITEM_ORDER_VERSION = 1;

export type FinishedItem = {
    id: number;
    /** Seconds since the game started when the item was first seen. */
    time: number;
};

export type ItemOrder = {
    version: typeof ITEM_ORDER_VERSION;
    gameId: number;
    /**
     * False when two or more items appeared at once, for example because the
     * overlay opened in the middle of the game. Their order is then a guess.
     */
    complete: boolean;
    /** In the order they were finished. Sold items stay. */
    items: FinishedItem[];
};

/**
 * An item that disappears this soon was undone in the shop, not sold. It also
 * covers Viego, whose scoreboard row may show borrowed items for a moment
 * (needs live check).
 */
export const UNDO_SECONDS = 60;

export function itemOrderStoreName(gameId: number) {
    return `item-orders/${Math.trunc(gameId)}`;
}

export function isItemOrder(value: unknown): value is ItemOrder {
    const v = value as ItemOrder | null;
    return (
        !!v &&
        typeof v === "object" &&
        v.version === ITEM_ORDER_VERSION &&
        typeof v.gameId === "number" &&
        Array.isArray(v.items)
    );
}

/**
 * The order after seeing `inventory` at `time`. Returns `order` itself when
 * nothing changed, so the caller can skip the write.
 */
export function updateItemOrder(
    order: ItemOrder | null,
    gameId: number,
    inventory: number[],
    time: number,
    book: ItemBook,
): ItemOrder {
    const base =
        order?.gameId === gameId
            ? order
            : {
                  version: ITEM_ORDER_VERSION as typeof ITEM_ORDER_VERSION,
                  gameId,
                  complete: true,
                  items: [],
              };
    // The scoreboard can be empty for a moment; that is not a sale.
    if (inventory.length === 0) return base;

    const held = new Set(inventory);
    const isHeld = (id: number) =>
        [...laterForms(id, book)].some((form) => held.has(form));
    const kept = base.items.filter(
        (item) => time - item.time > UNDO_SECONDS || isHeld(item.id),
    );
    // Muramana is still the Manamune that was bought.
    const known = new Set(kept.flatMap((i) => [...laterForms(i.id, book)]));
    const added = [...held].filter(
        (id) => book[id] && isBigItem(id, book) && !known.has(id),
    );
    if (added.length === 0 && kept.length === base.items.length) return base;
    return {
        ...base,
        complete: base.complete && added.length < 2,
        items: [...kept, ...added.map((id) => ({ id, time }))],
    };
}
