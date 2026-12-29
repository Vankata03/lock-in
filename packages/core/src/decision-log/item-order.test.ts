import { describe, expect, test } from "bun:test";
import { itemBookFromDdragon } from "../overlay/items";
import {
    ItemOrder,
    isItemOrder,
    itemOrderStoreName,
    updateItemOrder,
} from "./item-order";

const DORAN = 1055;
const BOOTS = 3006;
const BF_SWORD = 1038;
const INFINITY = 3031;
const STORMRAZOR = 3095;
const MANAMUNE = 3004;
const MURAMANA = 3042;

// Shapes as in Data Dragon 16.24.1.
const book = itemBookFromDdragon({
    [DORAN]: { gold: { total: 450 } },
    [BOOTS]: { gold: { total: 1100 }, tags: ["Boots"] },
    [BF_SWORD]: { gold: { total: 1300 }, into: ["3031"] },
    [INFINITY]: { gold: { total: 3500 }, from: ["1038"] },
    [STORMRAZOR]: { gold: { total: 3200 }, from: ["1038"] },
    [MANAMUNE]: { gold: { total: 2900 }, from: ["3070"] },
    [MURAMANA]: { gold: { total: 2900 }, specialRecipe: MANAMUNE },
});

/** Feeds `[time, inventory]` steps from the start of a game. */
const play = (steps: [number, number[]][], from: ItemOrder | null = null) =>
    steps.reduce<ItemOrder | null>(
        (order, [time, inventory]) =>
            updateItemOrder(order, 1, inventory, time, book),
        from,
    )!;
const ids = (order: ItemOrder) => order.items.map((i) => i.id);

describe("updateItemOrder", () => {
    test("records big items in order, not components, boots or starters", () => {
        const order = play([
            [20, [DORAN]],
            [500, [DORAN, BF_SWORD]],
            [700, [DORAN, STORMRAZOR]],
            [800, [DORAN, STORMRAZOR, BOOTS]],
            [1200, [STORMRAZOR, BOOTS, INFINITY]],
        ]);
        expect(order).toMatchObject({
            complete: true,
            items: [
                { id: STORMRAZOR, time: 700 },
                { id: INFINITY, time: 1200 },
            ],
        });
        expect(isItemOrder(order)).toBe(true);
        expect(itemOrderStoreName(1)).toBe("item-orders/1");
    });

    test("returns the same object when nothing changed", () => {
        const order = play([[700, [STORMRAZOR]]]);
        expect(updateItemOrder(order, 1, [STORMRAZOR], 701, book)).toBe(order);
        expect(updateItemOrder(order, 1, [], 702, book)).toBe(order);
    });

    test("an undone purchase is dropped, a sold item stays", () => {
        const undone = play([
            [700, [INFINITY]],
            [705, [BF_SWORD]],
            [710, [STORMRAZOR]],
        ]);
        expect(ids(undone)).toEqual([STORMRAZOR]);
        const sold = play([
            [700, [STORMRAZOR]],
            [2000, [INFINITY]],
        ]);
        expect(ids(sold)).toEqual([STORMRAZOR, INFINITY]);
    });

    test("an item that transforms is recorded once", () => {
        const order = play([
            [700, [MANAMUNE]],
            [730, [MURAMANA]],
            [1100, [MURAMANA]],
        ]);
        expect(order.items).toEqual([{ id: MANAMUNE, time: 700 }]);
    });

    test("several items at once make the order incomplete", () => {
        const late = play([[1500, [STORMRAZOR, INFINITY]]]);
        expect(late.complete).toBe(false);
        expect(play([[1500, [STORMRAZOR]]]).complete).toBe(true);
    });

    test("another game starts over", () => {
        const order = play([[700, [STORMRAZOR]]]);
        const next = updateItemOrder(order, 2, [DORAN], 10, book);
        expect(next).toMatchObject({ gameId: 2, items: [], complete: true });
    });
});
