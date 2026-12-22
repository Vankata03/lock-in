import { describe, expect, test } from "bun:test";
import type { ItemWpaByStage, RankedWpa } from "../coachless/wpa";
import {
    DdragonChampion,
    championBookFromDdragon,
    enemyFitFromItems,
    itemFitLabels,
} from "./enemy-fit-items";
import champions from "./fixtures/ddragon-champions.json";
import items from "./fixtures/ddragon-items.json";
import { DdragonItem, itemBookFromDdragon, poolOf } from "./items";
import {
    NextItemsInput,
    isItemDone,
    nextItemOptions,
    remainingCost,
} from "./next-items";

const book = itemBookFromDdragon(
    items as unknown as Record<string, DdragonItem>,
);
const championBook = championBookFromDdragon(
    champions as unknown as Record<string, DdragonChampion>,
);
const ranked = (id: number, wpa: number, occurrence = 6000): RankedWpa => ({
    id,
    wpa,
    occurrence,
    confidence:
        occurrence >= 5000 ? "high" : occurrence >= 1000 ? "medium" : "low",
});
const held = (...ids: number[]) => ({
    items: ids.map((itemID, slot) => ({ itemID, slot, count: 1 })),
});

const stages: ItemWpaByStage = {
    starter: [ranked(1055, 0.4)],
    first: [
        ranked(6672, 1.1),
        ranked(3153, 0.9),
        ranked(3072, 3, 200),
        ranked(3031, 0.3),
        ranked(3033, 0.1),
    ],
    boots: [ranked(3006, 0.3)],
    second: [ranked(3031, 0.8), ranked(3072, 0.5)],
    third: [ranked(3036, 0.6)],
    late: [ranked(3033, 0.2)],
};
const options = (over: Partial<NextItemsInput> = {}) =>
    nextItemOptions({
        items: stages,
        itemPath: [1055, 6672, 3006, 3031, 3036],
        self: held(1055),
        gold: 1000,
        book,
        fit: () => [],
        ...over,
    });

describe("nextItemOptions", () => {
    test("the build's item first, then the best reliable others", () => {
        const list = options();
        expect(list.map((o) => o.itemId)).toEqual([6672, 3153, 3031]);
        expect(list.map((o) => o.inBuild)).toEqual([true, false, false]);
        expect(list[0]!.wpa).toBe(1.1);
    });

    test("credits held components", () => {
        const [kraken] = options({ self: held(1055, 1037, 1042), gold: 1975 });
        expect(kraken).toMatchObject({
            itemId: 6672,
            remaining: 3100 - 875 - 250,
            affordable: true,
        });
    });

    test("finished items move on to the next stage; boots come from their own", () => {
        const list = options({ self: held(6672) });
        expect(list.map((o) => o.itemId)).toEqual([3006, 3031, 3072]);
        expect(list[0]!.wpa).toBe(0.3);
        const later = options({ self: held(6672, 3006) });
        expect(later.map((o) => o.itemId)).toEqual([3031, 3072]);
    });

    test("the last place goes to an item that fits the enemy team", () => {
        const fit = (id: number) => (id === 3033 ? ["anti-heal" as const] : []);
        expect(options({ fit }).map((o) => o.itemId)).toEqual([
            6672, 3153, 3033,
        ]);
        const losing = {
            ...stages,
            first: [...stages.first.slice(0, 4), ranked(3033, -0.1)],
        };
        expect(options({ fit, items: losing }).map((o) => o.itemId)).toEqual([
            6672, 3153, 3031,
        ]);
    });

    test("Coachless ids are mapped to the game's ids", () => {
        const withStormrazor = {
            ...book,
            3095: { ...book[6672]!, id: 3095, name: "Stormrazor" },
        };
        const list = options({
            book: withStormrazor,
            items: { ...stages, first: [ranked(3097, 1)] },
            itemPath: [3097],
        });
        expect(list.map((o) => [o.itemId, o.name])).toEqual([
            [3095, "Stormrazor"],
        ]);
    });

    test("leaves out items the shop refuses next to a held one", () => {
        const list = options({
            items: { ...stages, second: [ranked(3033, 2), ranked(3031, 0.8)] },
            itemPath: [3033],
            self: held(3036),
        });
        expect(list.map((o) => o.itemId)).toEqual([3031]);
    });

    test("nothing to show with a full build or without data", () => {
        expect(
            options({ self: held(6672, 3031, 3036, 3033, 3072, 3153) }),
        ).toEqual([]);
        const empty = {
            starter: [],
            first: [],
            boots: [],
            second: [],
            third: [],
            late: [],
        };
        expect(options({ items: empty })).toEqual([]);
    });
});

describe("items", () => {
    test("an upgrade, other finished boots and later items count as done", () => {
        expect(isItemDone(3035, [3036], book)).toBe(true);
        expect(isItemDone(3006, [3047], book)).toBe(true);
        expect(isItemDone(3006, [1001], book)).toBe(false);
        expect(isItemDone(1055, [6672], book)).toBe(true);
        expect(isItemDone(1055, [2003], book)).toBe(false);
    });

    test("a component listed twice is credited once per held copy", () => {
        expect(remainingCost(6672, poolOf([1042]), book)).toBe(3100 - 250);
        expect(remainingCost(6672, poolOf([1042, 1042]), book)).toBe(
            3100 - 500,
        );
    });

    test("components of components are credited", () => {
        expect(remainingCost(3036, poolOf([1036, 1036]), book)).toBe(
            3100 - 700,
        );
    });
});

describe("in-game Enemy Fit", () => {
    test("armor stack needs two enemies with two armor items each", () => {
        const stacked = (championName: string) => ({
            championName,
            items: [3047, 3075],
        });
        const one = enemyFitFromItems([stacked("Darius")], book, null);
        expect(one.armorStack).toBe(false);
        const two = enemyFitFromItems(
            [stacked("Darius"), stacked("Zed")],
            book,
            null,
        );
        expect(itemFitLabels(3036, book, two)).toContain("vs armor stack");
    });

    test("anti-heal from a healer champion", () => {
        const fit = enemyFitFromItems(
            [{ championName: "Dr. Mundo", items: [] }],
            book,
            championBook,
        );
        expect(itemFitLabels(3033, book, fit)).toContain("anti-heal");
        expect(itemFitLabels(3031, book, fit)).not.toContain("anti-heal");
    });
});
