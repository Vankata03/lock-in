import {
    ItemOrder,
    isItemOrder,
    itemOrderStoreName,
    updateItemOrder,
} from "@lockin/core/src/decision-log/item-order";
import type { ItemBook } from "@lockin/core/src/overlay/items";
import { readStore, writeStore } from "../api/local-store";

/**
 * Records the order of the Player's finished items to `item-orders/{gameId}`.
 * Call the returned function on every poll; it writes only on a change. It
 * continues a stored order, so reopening the overlay loses nothing.
 */
export function createItemOrderRecorder(
    store: {
        read: (name: string) => Promise<unknown>;
        write: (name: string, value: unknown) => Promise<void>;
    } = { read: readStore, write: writeStore },
) {
    let order: ItemOrder | null | undefined;
    let loading = false;
    let writing: Promise<unknown> = Promise.resolve();

    return (
        gameId: number,
        inventory: number[],
        time: number,
        book: ItemBook,
    ) => {
        if (order === undefined) {
            if (loading) return;
            loading = true;
            // A failed read is retried on the next poll, so an earlier part of
            // the game is never overwritten.
            store
                .read(itemOrderStoreName(gameId))
                .then((value) => (order = isItemOrder(value) ? value : null))
                .catch((e) => console.error("item order", e))
                .finally(() => (loading = false));
            return;
        }
        const next = updateItemOrder(order, gameId, inventory, time, book);
        if (next === order) return;
        order = next;
        writing = writing
            .then(() => store.write(itemOrderStoreName(gameId), next))
            .catch((e) => console.error("item order", e));
    };
}
