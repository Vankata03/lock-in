import { describe, expect, test } from "bun:test";
import { sanitizeAllGameData } from "../client/live-client";
import type { RunePageAdvice } from "../coachless/runes";
import {
    INITIAL_INGAME_STATE,
    InGameContext,
    computeAdvice,
    stepInGame,
    wpaForItem,
} from "./advice";
import { detectBuyMoments, findPlayer } from "./buy-moments";
import {
    championBookFromDdragon,
    enemyFitFromItems,
    itemFitLabels,
    teamFitLabels,
} from "./enemy-fit-items";
import champions from "./fixtures/ddragon-champions.json";
import items from "./fixtures/ddragon-items.json";
import { LIVE_SEQUENCE } from "./fixtures/live-sequence";
import { SNAPSHOT_FIXTURE } from "./fixtures/snapshot";
import { DdragonItem, isCompletedItem, itemBookFromDdragon } from "./items";
import { matchPath, nextPurchase } from "./next-purchase";
import { compareRunes } from "./rune-check";
import {
    gameIdFromSearch,
    inGameWindowAction,
    inGameWindowUrl,
} from "./window-lifecycle";
import type { LiveFullRunes } from "../client/live-client";

const book = itemBookFromDdragon(
    items as unknown as Record<string, DdragonItem>,
);
const championBook = championBookFromDdragon(
    champions as unknown as Parameters<typeof championBookFromDdragon>[0],
);
const polls = LIVE_SEQUENCE.map((raw) => sanitizeAllGameData(raw)!);
const ctx: InGameContext = {
    snapshot: SNAPSHOT_FIXTURE,
    book,
    champions: championBook,
};
const inv = (...ids: number[]) =>
    ids.map((itemID, slot) => ({ itemID, slot, count: 1 }));

describe("items", () => {
    test("reads recipes and prices", () => {
        expect(book[6672]!.from).toEqual([1037, 1042, 1042]);
        expect(book[6672]!.gold).toEqual({ base: 1725, total: 3100 });
        expect(book[1001]!.into).toContain(3006);
    });

    test("completed items: legendaries yes; components, boots, starters no", () => {
        expect(isCompletedItem(book[3075])).toBe(true);
        expect(isCompletedItem(book[3076])).toBe(false);
        expect(isCompletedItem(book[3047])).toBe(false);
        expect(isCompletedItem(book[1055])).toBe(false);
        expect(isCompletedItem(book[3035])).toBe(false);
    });
});

describe("nextPurchase", () => {
    const path = SNAPSHOT_FIXTURE.recommended.itemPath;

    test("first item not owned, full price, best affordable component", () => {
        const next = nextPurchase(path, inv(1055, 1036, 2003), 900, book)!;
        expect(next.itemId).toBe(6672);
        expect(next.pathIndex).toBe(1);
        expect(next.totalCost).toBe(3100);
        expect(next.remainingCost).toBe(3100);
        expect(next.affordable).toBe(false);
        expect(next.component).toEqual({ itemId: 1037, remainingCost: 875 });
    });

    test("credits held components", () => {
        const next = nextPurchase(path, inv(1055, 1037, 1042), 0, book)!;
        expect(next.remainingCost).toBe(3100 - 875 - 250);
    });

    test("a component listed twice is credited once per held copy", () => {
        const one = nextPurchase(path, inv(1055, 1042), 0, book)!;
        expect(one.remainingCost).toBe(3100 - 250);
        const two = nextPurchase(path, inv(1055, 1042, 1042), 0, book)!;
        expect(two.remainingCost).toBe(3100 - 500);
        // With one Dagger held the second one is still to buy.
        const short = nextPurchase(path, inv(1055, 1042), 300, book)!;
        expect(short.component).toEqual({ itemId: 1042, remainingCost: 250 });
    });

    test("recursive credit: Long Swords count toward Last Whisper inside Lord Dominik's", () => {
        const next = nextPurchase([3036], inv(1036, 1036), 0, book)!;
        expect(next.remainingCost).toBe(3100 - 700);
        const withWhisper = nextPurchase([3036], inv(3035), 1400, book)!;
        expect(withWhisper.remainingCost).toBe(3100 - 1450);
        expect(withWhisper.affordable).toBe(false);
        expect(withWhisper.component).toEqual({
            itemId: 1038,
            remainingCost: 1300,
        });
    });

    test("affordable when gold covers the remaining cost", () => {
        const next = nextPurchase(path, inv(1055, 1037), 2225, book)!;
        expect(next.remainingCost).toBe(2225);
        expect(next.affordable).toBe(true);
        expect(next.component).toBeNull();
    });

    test("boots: basic Boots are credited, other upgraded boots satisfy the boots entry", () => {
        const basic = nextPurchase([3006], inv(1001), 0, book)!;
        expect(basic.remainingCost).toBe(800);
        expect(nextPurchase([3006], inv(3047), 0, book)).toBeNull();
        expect(matchPath([3006], [3047], book).status).toEqual(["owned"]);
    });

    test("an upgrade counts as owning its component in the path", () => {
        expect(matchPath([3035, 3036], [3033, 3036], book).status).toEqual([
            "owned",
            "owned",
        ]);
    });

    test("starting item is passed once a real item is held", () => {
        const { status } = matchPath(path, [6672], book);
        expect(status[0]).toBe("passed");
        expect(status[1]).toBe("owned");
        expect(nextPurchase(path, inv(6672), 0, book)!.itemId).toBe(3006);
    });

    test("null when the whole path is owned", () => {
        expect(nextPurchase([1055], inv(1055), 0, book)).toBeNull();
        expect(nextPurchase([], inv(), 0, book)).toBeNull();
    });
});

describe("detectBuyMoments (sequence fixture)", () => {
    test("sanitized fixture has no hidden fields", () => {
        const json = JSON.stringify(polls);
        expect(json).not.toContain("respawnTimer");
        expect(json).not.toContain("summonerSpells");
        expect(json).not.toContain("Conqueror"); // enemy runes
    });

    test("finds the Player by Riot ID", () => {
        expect(findPlayer(polls[0]!)?.championName).toBe("Miss Fortune");
    });

    const detect = (i: number, cost: number | null = 3100) =>
        detectBuyMoments(polls[i - 1]!, polls[i]!, {
            nextPurchaseCost: cost,
            book,
        });

    test("no change -> no Buy Moment", () => {
        expect(detect(1)).toEqual([]);
    });

    test("own death", () => {
        expect(detect(2)).toEqual([{ reason: "death", gameTime: 640 }]);
    });

    test("enemy finishes an item; the enemy's death state is ignored", () => {
        expect(detect(3)).toEqual([
            {
                reason: "enemyItem",
                gameTime: 655,
                itemId: 3075,
                championName: "Malphite",
            },
        ]);
    });

    test("purchase: inventory changed and gold dropped", () => {
        expect(detect(4)).toEqual([
            { reason: "purchase", gameTime: 665, itemId: 1037 },
        ]);
    });

    test("gold crossing the next purchase's price, plus an enemy item", () => {
        expect(detect(5, 2225)).toEqual([]);
        expect(detect(6, 2225)).toEqual([
            { reason: "gold", gameTime: 820, gold: 2225 },
            {
                reason: "enemyItem",
                gameTime: 820,
                itemId: 3143,
                championName: "Sejuani",
            },
        ]);
    });

    test("advice is refreshed only at Buy Moments", () => {
        let state = INITIAL_INGAME_STATE;
        const seen: { advice: unknown; reasons: string[] }[] = [];
        for (const poll of polls) {
            state = stepInGame(state, poll, ctx);
            seen.push({
                advice: state.advice,
                reasons: state.lastMoments.map((m) => m.reason),
            });
        }
        // Poll 1 has no Buy Moment: the advice object is the same one.
        expect(seen[1]!.advice).toBe(seen[0]!.advice);
        expect(seen[5]!.advice).toBe(seen[4]!.advice);
        expect(seen[2]!.advice).not.toBe(seen[1]!.advice);
        expect(seen.map((s) => s.reasons)).toEqual([
            [],
            [],
            ["death"],
            ["enemyItem"],
            ["purchase"],
            ["purchase"],
            ["gold", "enemyItem"],
        ]);
        expect(state.advice!.next!.affordable).toBe(true);
        expect(state.advice!.next!.remainingCost).toBe(2225);
    });
});

describe("in-game Enemy Fit", () => {
    test("armor stack needs two enemies with two armor items each", () => {
        const before = computeAdvice(polls[0]!, ctx);
        expect(before.fit.armorStackers).toBe(1);
        expect(before.fit.armorStack).toBe(false);
        const after = computeAdvice(polls[6]!, ctx);
        expect(after.fit.armorStackers).toBe(2);
        expect(after.fit.armorStack).toBe(true);
        const ldr = after.path.find((r) => r.itemId === 3036)!;
        expect(ldr.labels).toContain("vs armor stack");
        expect(after.teamLabels).toContain("vs armor stack");
    });

    test("anti-heal from a healer champion labels Mortal Reminder only", () => {
        const advice = computeAdvice(polls[0]!, ctx);
        expect(advice.fit.healerChampions).toEqual(["Soraka"]);
        const mortal = advice.path.find((r) => r.itemId === 3033)!;
        expect(mortal.labels).toContain("anti-heal");
        const ie = advice.path.find((r) => r.itemId === 3031)!;
        expect(ie.labels).not.toContain("anti-heal");
    });

    test("anti-heal from enemy lifesteal items without a healer champion", () => {
        const fit = enemyFitFromItems(
            [
                { championName: "Draven", items: [3072] },
                { championName: "Zed", items: [3153] },
            ],
            book,
            championBook,
        );
        expect(fit.healerChampions).toEqual([]);
        expect(fit.healItems).toBe(2);
        expect(fit.antiHeal).toBe(true);
        expect(itemFitLabels(3123, book, fit)).toContain("anti-heal");
        const one = enemyFitFromItems(
            [{ championName: "Draven", items: [3072, 1055] }],
            book,
            championBook,
        );
        expect(one.antiHeal).toBe(false);
    });

    test("healer names match through normalization (Dr. Mundo)", () => {
        const fit = enemyFitFromItems(
            [{ championName: "Dr. Mundo", items: [] }],
            book,
            null,
        );
        expect(fit.healerChampions).toEqual(["Dr. Mundo"]);
    });

    test("draft profile from champion ratings adds vs AD / vs tanks", () => {
        const fit = enemyFitFromItems(
            [
                { championName: "Darius", items: [] },
                { championName: "Zed", items: [] },
                { championName: "Draven", items: [] },
                { championName: "Pyke", items: [] },
                { championName: "Malphite", items: [] },
            ],
            book,
            championBook,
        );
        expect(teamFitLabels(fit)).toContain("vs AD");
        expect(itemFitLabels(3047, book, fit)).toContain("vs AD");
    });

    test("labels never change the path order or WPA", () => {
        const advice = computeAdvice(polls[6]!, ctx);
        expect(advice.path.map((r) => r.itemId)).toEqual(
            SNAPSHOT_FIXTURE.recommended.itemPath,
        );
        expect(advice.path.map((r) => r.wpa)).toEqual([
            0.42, 1.12, 0.27, 0.31, 0.61, 0.48,
        ]);
    });

    test("no snapshot: empty path, Enemy Fit still computed", () => {
        const advice = computeAdvice(polls[0]!, { ...ctx, snapshot: null });
        expect(advice.path).toEqual([]);
        expect(advice.next).toBeNull();
        expect(advice.runeDiffs).toBeNull();
        expect(advice.teamLabels).toContain("anti-heal");
    });

    test("runes the Player saved in champion select are not flagged", () => {
        expect(computeAdvice(polls[0]!, ctx).runeDiffs?.length).toBeGreaterThan(
            0,
        );
        const advice = computeAdvice(polls[0]!, {
            ...ctx,
            snapshot: { ...SNAPSHOT_FIXTURE, runesSavedByPlayer: true },
        });
        expect(advice.runeDiffs).toBeNull();
    });

    test("WPA comes from the earliest stage holding the item", () => {
        expect(wpaForItem(3031, SNAPSHOT_FIXTURE)?.wpa).toBe(0.31);
        expect(wpaForItem(9999, SNAPSHOT_FIXTURE)).toBeNull();
        expect(wpaForItem(3031, null)).toBeNull();
    });
});

describe("compareRunes", () => {
    const page = SNAPSHOT_FIXTURE.recommended.runePage!;
    const live = polls[0]!.activePlayer!.fullRunes!;

    test("reports a different keystone", () => {
        expect(compareRunes(live, page)).toEqual([
            { slot: "keystone", expected: 8005, actual: 8008 },
        ]);
    });

    test("matching page gives no differences; order inside a group does not matter", () => {
        const same: LiveFullRunes = {
            ...live,
            keystone: { id: 8005, displayName: "Press the Attack" },
            generalRunes: [8005, 8014, 9111, 9104, 8347, 8345].map((id) => ({
                id,
                displayName: "",
            })),
        };
        expect(compareRunes(same, page)).toEqual([]);
    });

    test("different secondary tree, minor runes and shard", () => {
        const other: LiveFullRunes = {
            keystone: { id: 8005, displayName: "" },
            primaryRuneTree: { id: 8000, displayName: "" },
            secondaryRuneTree: { id: 8400, displayName: "" },
            generalRunes: [8005, 9111, 9104, 8014, 8444, 8453].map((id) => ({
                id,
                displayName: "",
            })),
            statRunes: [{ id: 5005 }, { id: 5008 }, { id: 5001 }],
        };
        expect(compareRunes(other, page)).toEqual([
            { slot: "subStyle", expected: 8300, actual: 8400 },
            { slot: "secondaryA", expected: 8345, actual: 8444 },
            { slot: "secondaryB", expected: 8347, actual: 8453 },
            { slot: "defense", expected: 5011, actual: 5001 },
        ]);
    });

    test("skips slots missing from the saved page; null without data", () => {
        const partial: RunePageAdvice = {
            ...page,
            picks: page.picks.filter((p) => p.slot !== "keystone"),
            missing: ["keystone"],
        };
        expect(compareRunes(live, partial)).toEqual([]);
        expect(compareRunes(null, page)).toBeNull();
        expect(compareRunes(live, undefined)).toBeNull();
    });
});

describe("window lifecycle", () => {
    test("opens in game, closes after it, keeps otherwise", () => {
        expect(inGameWindowAction("InProgress")).toBe("open");
        for (const p of [
            "EndOfGame",
            "WaitingForStats",
            "PreEndOfGame",
            "None",
        ])
            expect(inGameWindowAction(p)).toBe("close");
        expect(inGameWindowAction("Reconnect")).toBe("keep");
        expect(inGameWindowAction(undefined)).toBe("keep");
    });

    test("passes the gameId in the query string", () => {
        expect(inGameWindowUrl(123)).toBe("ingame.html?gameId=123");
        expect(inGameWindowUrl(undefined)).toBe("ingame.html");
        expect(gameIdFromSearch("?gameId=123")).toBe(123);
        expect(gameIdFromSearch("?gameId=abc")).toBeUndefined();
        expect(gameIdFromSearch("")).toBeUndefined();
    });
});
