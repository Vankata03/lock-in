import { describe, expect, test } from "bun:test";
import type { BuildWpa, RankedWpa } from "../coachless/wpa";
import { itemBookFromDdragon } from "../overlay/items";
import {
    type DecisionRecord,
    compareDecision,
    type DecisionActual,
    type DecisionRecommended,
} from "./decision-record";
import { reviewGame } from "./game-review";

const STORMRAZOR = 3095;
const STORMRAZOR_COACHLESS = 3097;
const INFINITY = 3031;
const DOMINIK = 3036;
const MORTAL = 3033;
const BOOTS = 3006;

const big = { gold: { total: 3000 } };
const book = itemBookFromDdragon({
    [STORMRAZOR]: big,
    [INFINITY]: big,
    [DOMINIK]: { ...big, from: ["3035"] },
    [MORTAL]: { ...big, from: ["3035"] },
    [BOOTS]: { gold: { total: 1100 }, tags: ["Boots"] },
});

const r = (
    id: number,
    wpa: number,
    confidence: RankedWpa["confidence"] = "high",
): RankedWpa => ({ id, wpa, occurrence: 9000, confidence });

const wpa: BuildWpa = {
    patch: {
        filter: { major: 16, patch: 23, patchAdditions: 0 },
        label: "16.23",
        previousPatch: true,
    },
    items: {
        starter: [],
        boots: [],
        first: [r(STORMRAZOR_COACHLESS, 0.5), r(INFINITY, -0.3)],
        second: [
            r(STORMRAZOR_COACHLESS, 2),
            r(MORTAL, 1.8, "medium"),
            r(INFINITY, 0.4),
            r(DOMINIK, 9, "low"),
        ],
        third: [r(MORTAL, 3), r(DOMINIK, 1), r(INFINITY, 0.2)],
        late: [r(INFINITY, 0.1)],
    },
    keystones: [r(8008, 0.6), r(8021, 0.1)],
    summonerSpells: [r(1, 0.5), r(6, 0.3), r(4, 0.2)],
};

const recommended: DecisionRecommended = {
    runePage: null,
    spells: [1, 4],
    itemPath: [STORMRAZOR_COACHLESS, BOOTS, MORTAL],
    coachlessPatch: "16.23",
};

const game = (
    order: number[] | undefined,
    over: Partial<DecisionActual> = {},
    complete = true,
): DecisionRecord => {
    const actual: DecisionActual = {
        items: order ?? [INFINITY, BOOTS],
        trinket: null,
        spells: [6, 4],
        runePage: null,
        ...over,
    };
    return {
        version: 1,
        gameId: 1,
        recordedAt: 0,
        queueId: 420,
        championKey: "222",
        win: false,
        durationSec: 1800,
        snapshotFound: true,
        recommended,
        actual,
        comparison: compareDecision(recommended, actual, book),
        ...(order
            ? {
                  itemOrder: {
                      complete,
                      items: order.map((id, i) => ({
                          id,
                          time: 600 * (i + 1),
                      })),
                  },
              }
            : {}),
    };
};

describe("reviewGame", () => {
    test("rates each item in its slot against the best option there", () => {
        const review = reviewGame(game([STORMRAZOR, INFINITY]), wpa, book)!;
        expect(review.order).toBe("rated");
        expect(review.items[0]).toMatchObject({
            id: STORMRAZOR,
            slot: 1,
            recommended: true,
            cost: 0,
        });
        // Stormrazor is already held and Dominik's has too few games.
        expect(review.items[1]).toMatchObject({
            id: INFINITY,
            slot: 2,
            recommended: false,
            best: { id: MORTAL, wpa: 1.8 },
        });
        expect(review.items[1]!.cost).toBeCloseTo(1.4);
        expect(review.items[1]!.confidence).toBe("medium");
    });

    test("never compares with an item the shop would not sell", () => {
        const review = reviewGame(
            game([STORMRAZOR, DOMINIK, INFINITY]),
            wpa,
            book,
        )!;
        // Mortal Reminder tops the third slot but excludes Lord Dominik's.
        expect(review.items[2]!.best?.id).toBe(INFINITY);
        expect(review.items[2]!.cost).toBe(0);
    });

    test("no number for the item or no snapshot means no cost", () => {
        expect(reviewGame(game([DOMINIK]), wpa, book)!.items[0]).toMatchObject({
            rated: null,
            cost: null,
        });
        expect(
            reviewGame(game([STORMRAZOR]), undefined, book)!.items[0],
        ).toMatchObject({ rated: null, best: null, cost: null });
    });

    test("without a trusted order it only lists what was built", () => {
        const missing = reviewGame(game(undefined), wpa, book)!;
        expect(missing).toMatchObject({
            order: "missing",
            items: [],
            built: [INFINITY],
            recommended: [
                { id: STORMRAZOR, built: false },
                { id: MORTAL, built: false },
            ],
        });
        const late = game([STORMRAZOR, INFINITY], {}, false);
        expect(reviewGame(late, wpa, book)).toMatchObject({
            order: "unordered",
            items: [],
        });
    });

    test("changed spells carry both numbers, equal pairs do not show", () => {
        expect(reviewGame(game([INFINITY]), wpa, book)!.swaps).toEqual([
            {
                kind: "spell",
                recommended: { id: 1, wpa: 0.5 },
                actual: { id: 6, wpa: 0.3 },
            },
        ]);
        const same = game([INFINITY], { spells: [4, 1] });
        expect(reviewGame(same, wpa, book)!.swaps).toEqual([]);
    });

    test("null without a recommendation", () => {
        const record = { ...game([INFINITY]), recommended: null };
        expect(reviewGame(record, wpa, book)).toBeNull();
    });
});
