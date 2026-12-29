import { describe, expect, test } from "bun:test";
import fixture from "./fixtures/eog-stats-block.json";
import {
    DecisionRecord,
    EogStatsInput,
    buildDecisionRecord,
    compareDecision,
    plannedItems,
    decisionStoreName,
    eogRunePage,
    findEogPlayer,
    gameIdFromDecisionStoreName,
    isDecisionRecord,
    mergeDecisionRecords,
    withItemOrder,
    recommendedFromSnapshot,
    withGameRecord,
} from "./decision-record";
import type { LockInSnapshot } from "../snapshot/lockin-snapshot";
import type { RuneSlot } from "../coachless/runes";
import { type ItemBook, itemBookFromDdragon } from "../overlay/items";
import type { GameRecord } from "../pool-comfort/game-record";

// Hand-written fixture; the real eog-stats-block shape needs a live check.
const eog = fixture as EogStatsInput;
const me = { puuid: "puuid-player", summonerId: 1001 };

const pick = (slot: RuneSlot, id: number) => ({
    slot,
    stat: { id, wpa: 0.1, occurrence: 5000, confidence: "high" as const },
    fallback: false,
});

const snapshot: LockInSnapshot = {
    version: 1,
    gameId: 7412345678,
    createdAt: 500,
    queueId: 420,
    championKey: "222",
    role: 3,
    allyChampionKeys: ["86", "64", "103", "222", "412"],
    enemyChampionKeys: ["122", "254", "157", "51", "89"],
    bans: { ally: [], enemy: [] },
    coachlessPatch: "15.23",
    recommended: {
        runePage: {
            primaryStyleId: 8000,
            subStyleId: 8100,
            subStyleShare: 40,
            picks: [
                pick("keystone", 8008),
                pick("primary1", 9111),
                pick("primary2", 9104),
                pick("primary3", 8017),
                pick("secondaryA", 8139),
                pick("secondaryB", 8135),
                pick("offense", 5005),
                pick("flex", 5008),
                pick("defense", 5001),
            ],
            missing: [],
        },
        spells: [4, 7],
        itemPath: [1055, 6672, 3006, 3031, 3036],
    },
};

const build = (over: Partial<Parameters<typeof buildDecisionRecord>[0]> = {}) =>
    buildDecisionRecord({ eog, player: me, snapshot, now: 1000, ...over });

describe("findEogPlayer", () => {
    test("finds the Player in the teams by puuid", () => {
        const found = findEogPlayer(eog, { puuid: "puuid-player" });
        expect(found?.player.championId).toBe(222);
        expect(found?.team?.isWinningTeam).toBe(true);
    });

    test("finds the Player by summoner id", () => {
        expect(findEogPlayer(eog, { summonerId: 1001 })?.player.puuid).toBe(
            "puuid-player",
        );
    });

    test("falls back to localPlayer and its team without an identity", () => {
        const found = findEogPlayer(eog, undefined);
        expect(found?.player.championId).toBe(222);
        expect(found?.team?.teamId).toBe(100);
    });

    test("never takes another player's localPlayer entry", () => {
        expect(findEogPlayer(eog, { puuid: "someone-else" })).toBeNull();
    });

    test("null without localPlayer and no match", () => {
        expect(
            findEogPlayer({ ...eog, localPlayer: undefined }, { puuid: "x" }),
        ).toBeNull();
    });
});

describe("buildDecisionRecord", () => {
    test("recommended versus actual with the result", () => {
        const r = build()!;
        expect(r).toMatchObject({
            version: 1,
            gameId: 7412345678,
            recordedAt: 1000,
            queueId: 420,
            championKey: "222",
            win: true,
            durationSec: 1834,
            snapshotFound: true,
        });
        expect(r.actual).toEqual({
            items: [6672, 3006, 3031, 3094, 1055],
            trinket: 3363,
            spells: [7, 4],
            runePage: {
                keystone: 8008,
                primaryStyleId: 8000,
                subStyleId: 8100,
                perkIds: [8008, 9111, 9104, 8014, 8139, 8135],
                statPerkIds: [5005, 5008, 5011],
            },
        });
        expect(r.recommended).toEqual({
            runePage: {
                keystone: 8008,
                primaryStyleId: 8000,
                subStyleId: 8100,
                perkIds: [8008, 9111, 9104, 8017, 8139, 8135],
                statPerkIds: [5005, 5008, 5001],
            },
            spells: [4, 7],
            itemPath: [1055, 6672, 3006, 3031, 3036],
            coachlessPatch: "15.23",
        });
        expect(r.comparison).toEqual({
            itemsInBoth: [1055, 6672, 3006, 3031],
            recommendedNotBuilt: [3036],
            builtNotRecommended: [3094],
            keystoneMatch: true,
            runesMatch: 7,
            runesCompared: 9,
            spellsMatch: true,
        });
        expect(decisionStoreName(r.gameId)).toBe("decisions/7412345678");
    });

    test("missing snapshot still writes the record with recommended null", () => {
        const r = build({ snapshot: null })!;
        expect(r.snapshotFound).toBe(false);
        expect(r.recommended).toBeNull();
        expect(r.comparison).toBeNull();
        expect(r.actual?.items.length).toBe(5);
    });

    test("a snapshot for another game is not used", () => {
        const r = build({ snapshot: { ...snapshot, gameId: 1 } })!;
        expect(r.snapshotFound).toBe(false);
    });

    test("win from WIN/LOSE stats when the team flag is missing", () => {
        const noFlags = structuredClone(eog);
        for (const t of noFlags.teams!) delete t.isWinningTeam;
        expect(build({ eog: noFlags })!.win).toBe(true);
        const lost = structuredClone(noFlags);
        for (const p of [lost.localPlayer!, ...lost.teams![0]!.players!])
            if (p.puuid === "puuid-player") p.stats = { LOSE: 1 };
        expect(build({ eog: lost })!.win).toBe(false);
    });

    test("runes null when the stats have no perk ids", () => {
        expect(eogRunePage({ WIN: 1 })).toBeNull();
        const noPerks = structuredClone(eog);
        for (const p of [
            noPerks.localPlayer!,
            ...noPerks.teams!.flatMap((t) => t.players!),
        ])
            p.stats = { WIN: 1 };
        const r = build({ eog: noPerks })!;
        expect(r.actual?.runePage).toBeNull();
        expect(r.comparison?.keystoneMatch).toBeNull();
        expect(r.comparison?.runesMatch).toBeNull();
        expect(r.comparison?.itemsInBoth.length).toBe(4);
    });

    test("ARAM, Arena and custom games are skipped unless a snapshot exists", () => {
        const aram = { ...eog, gameMode: "ARAM", queueType: "ARAM" };
        expect(build({ eog: aram, snapshot: null })).toBeNull();
        expect(build({ eog: aram })).not.toBeNull();
        expect(
            build({ snapshot: null, queue: { queueId: 1700, mapId: 30 } }),
        ).toBeNull();
        expect(
            build({ eog: { ...eog, gameType: "CUSTOM_GAME" }, snapshot: null }),
        ).toBeNull();
        expect(
            build({ snapshot: null, queue: { queueId: 420, isCustom: true } }),
        ).toBeNull();
        expect(
            build({ snapshot: null, queue: { queueId: 420 } }),
        ).not.toBeNull();
    });

    test("null without a gameId or when the Player is not found", () => {
        expect(build({ eog: { ...eog, gameId: undefined } })).toBeNull();
        expect(build({ player: { puuid: "nobody" } })).toBeNull();
    });

    test("privacy: no other player's identity or build in the record", () => {
        const json = JSON.stringify(build());
        expect(json).not.toContain("puuid");
        expect(json).not.toContain("summoner");
        expect(json).not.toContain("Name");
        for (let i = 0; i < 5; i++) {
            expect(json).not.toContain(`Ally${i}`);
            expect(json).not.toContain(`Enemy${i}`);
            expect(json).not.toContain(`puuid-enemy-${i}`);
        }
        expect(json).not.toContain("puuid-player");
        // Enemy-only items and keystone (Conqueror 8010) never leak in.
        expect(json).not.toContain("6673");
        expect(json).not.toContain("8010");
        expect(json).not.toContain("3071");
    });
});

describe("compareDecision", () => {
    const rec = recommendedFromSnapshot(snapshot);

    test("spells match in either order, differ otherwise", () => {
        const actual = build()!.actual!;
        expect(compareDecision(rec, actual)?.spellsMatch).toBe(true);
        expect(
            compareDecision(rec, { ...actual, spells: [4, 21] })?.spellsMatch,
        ).toBe(false);
        expect(
            compareDecision(rec, { ...actual, spells: null })?.spellsMatch,
        ).toBeNull();
    });

    test("duplicate items count once", () => {
        const c = compareDecision(
            { ...rec, itemPath: [3006, 3006] },
            {
                items: [3006, 3006, 1055],
                trinket: null,
                spells: null,
                runePage: null,
            },
        )!;
        expect(c.itemsInBoth).toEqual([3006]);
        expect(c.builtNotRecommended).toEqual([1055]);
    });

    test("null without either side", () => {
        expect(compareDecision(null, build()!.actual)).toBeNull();
        expect(compareDecision(rec, null)).toBeNull();
    });
});

describe("compareDecision with item data", () => {
    const item = (
        id: number,
        total: number,
        over: Partial<ItemBook[number]> = {},
    ) => ({
        id,
        name: `Item ${id}`,
        description: "",
        tags: [],
        from: [],
        into: [],
        gold: { base: 0, total },
        purchasable: true,
        ...over,
    });
    const book: ItemBook = {
        1018: item(1018, 600),
        1055: item(1055, 450),
        3006: item(3006, 1100, { tags: ["Boots"] }),
        3031: item(3031, 3500),
        3095: item(3095, 3200),
        3004: item(3004, 2900, { transformsInto: [3042] }),
        3042: item(3042, 2900),
    };
    const compare = (itemPath: number[], items: number[]) =>
        compareDecision(
            { runePage: null, spells: null, itemPath, coachlessPatch: null },
            { items, trinket: null, spells: null, runePage: null },
            book,
        );

    test("Coachless's Stormrazor id matches the game's, also without item data", () => {
        expect(compare([3097], [3095])).toMatchObject({
            itemsInBoth: [3095],
            recommendedNotBuilt: [],
            builtNotRecommended: [],
        });
        const c = compareDecision(
            {
                runePage: null,
                spells: null,
                itemPath: [3097],
                coachlessPatch: null,
            },
            { items: [3095], trinket: null, spells: null, runePage: null },
        );
        expect(c?.itemsInBoth).toEqual([3095]);
    });

    test("only big items count: no starting items, boots or components", () => {
        expect(compare([1055, 3006, 3031], [1018, 3095])).toMatchObject({
            itemsInBoth: [],
            recommendedNotBuilt: [3031],
            builtNotRecommended: [3095],
        });
    });

    test("an item that turned into another one counts as built", () => {
        expect(compare([3004], [3042])).toMatchObject({
            itemsInBoth: [3004],
            recommendedNotBuilt: [],
            builtNotRecommended: [],
        });
    });

    test("items missing from the data still count", () => {
        expect(compare([9999], [])?.recommendedNotBuilt).toEqual([9999]);
    });

    test("a merge corrects a stored comparison once", () => {
        const old = build()!;
        const fixed = mergeDecisionRecords(old, old, book);
        expect(fixed.changed).toBe(true);
        expect(fixed.record.comparison?.itemsInBoth).not.toContain(1055);
        expect(
            mergeDecisionRecords(fixed.record, fixed.record, book).changed,
        ).toBe(false);
    });
});

describe("prediction", () => {
    const prediction = {
        patch: "16.24.1",
        winrate: 0.525,
        phases: [0.48, 0.49, 0.53, 0.59, 0.58],
        early: 0.485,
        late: 0.585,
    };

    test("is copied from the snapshot and left out when it has none", () => {
        expect(
            build({ snapshot: { ...snapshot, prediction } })?.prediction,
        ).toEqual(prediction);
        expect(build()).not.toHaveProperty("prediction");
    });

    test("survives a merge with a record without it", () => {
        const withIt = build({ snapshot: { ...snapshot, prediction } })!;
        const without = build()!;
        expect(mergeDecisionRecords(withIt, without)).toMatchObject({
            record: { prediction },
            changed: false,
        });
        expect(mergeDecisionRecords(without, withIt)).toMatchObject({
            record: { prediction },
            changed: true,
        });
    });
});

describe("plannedItems", () => {
    const DOMINIK = 3036;
    const MORTAL = 3033;
    const penetration = { gold: { total: 3000 }, from: ["3035"] };
    const shop = itemBookFromDdragon({
        [DOMINIK]: penetration,
        [MORTAL]: penetration,
        3031: { gold: { total: 3500 } },
    });
    const path = [3031, DOMINIK, MORTAL];

    test("keeps one of two items that exclude each other, the built one first", () => {
        expect(plannedItems(path, [], shop)).toEqual([3031, DOMINIK]);
        expect(plannedItems(path, [MORTAL], shop)).toEqual([3031, MORTAL]);
    });

    test("an alternative the build did not name is still a difference", () => {
        expect(plannedItems([3031, MORTAL], [DOMINIK], shop)).toEqual([
            3031,
            MORTAL,
        ]);
    });
});

describe("item order", () => {
    const itemOrder = {
        version: 1 as const,
        gameId: 7412345678,
        complete: true,
        items: [{ id: 6672, time: 700 }],
    };
    const stored = { complete: true, items: itemOrder.items };

    test("can be added to a record that missed it", () => {
        const record = build()!;
        expect(withItemOrder(record, itemOrder).itemOrder).toEqual(stored);
        expect(withItemOrder(record, { ...itemOrder, gameId: 1 })).toBe(record);
        expect(withItemOrder(record, null)).toBe(record);
    });

    test("is copied for the same game only and survives a merge", () => {
        const withIt = build({ itemOrder })!;
        expect(withIt.itemOrder).toEqual(stored);
        expect(
            build({ itemOrder: { ...itemOrder, gameId: 1 } }),
        ).not.toHaveProperty("itemOrder");
        expect(mergeDecisionRecords(withIt, build()!).record.itemOrder).toEqual(
            stored,
        );
    });
});

describe("mergeDecisionRecords", () => {
    test("re-writing the same game is a no-op", () => {
        const first = build()!;
        const again = build({ now: 9999 })!;
        const { record, changed } = mergeDecisionRecords(first, again);
        expect(changed).toBe(false);
        expect(record.recordedAt).toBe(1000);
    });

    test("known values win over nulls in both directions", () => {
        const withSnap = build()!;
        const noSnap: DecisionRecord = {
            ...build({ snapshot: null, now: 2000 })!,
            win: null,
        };
        const a = mergeDecisionRecords(withSnap, noSnap);
        expect(a.changed).toBe(false);
        expect(a.record.recommended).not.toBeNull();
        expect(a.record.win).toBe(true);

        const b = mergeDecisionRecords(noSnap, withSnap);
        expect(b.changed).toBe(true);
        expect(b.record.recordedAt).toBe(2000);
        expect(b.record.snapshotFound).toBe(true);
        expect(b.record.comparison?.keystoneMatch).toBe(true);
    });

    test("a record for another game replaces nothing", () => {
        const r = build()!;
        const other = { ...r, gameId: 5 };
        expect(mergeDecisionRecords(other, r).record).toBe(r);
    });
});

describe("withGameRecord", () => {
    const game: GameRecord = {
        version: 1,
        gameId: 7412345678,
        gameCreation: 0,
        queueId: 420,
        mapId: 11,
        championId: 222,
        role: 3,
        lane: "BOTTOM",
        laneRole: "DUO_CARRY",
        win: false,
        durationSec: 1800,
        kills: 0,
        deaths: 0,
        assists: 0,
        cs: 0,
        damageToChampions: 0,
        teamDamageToChampions: null,
        source: "lcu-match-history",
    };

    test("fills a missing result from the game store", () => {
        const r = { ...build()!, win: null, durationSec: null };
        expect(withGameRecord(r, game)).toMatchObject({
            win: false,
            durationSec: 1800,
        });
    });

    test("never overrides the end-of-game result", () => {
        expect(withGameRecord(build()!, game).win).toBe(true);
        expect(withGameRecord(build()!, { ...game, gameId: 1 })).toEqual(
            build()!,
        );
    });
});

describe("store names", () => {
    test("round trip and validation", () => {
        expect(gameIdFromDecisionStoreName("decisions/42")).toBe(42);
        expect(gameIdFromDecisionStoreName("games/42")).toBeNull();
        expect(isDecisionRecord(build())).toBe(true);
        expect(isDecisionRecord({ version: 2, gameId: 1 })).toBe(false);
    });
});
