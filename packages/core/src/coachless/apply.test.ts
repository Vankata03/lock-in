import { describe, expect, test } from "bun:test";
import { itemBookFromDdragon } from "../overlay/items";
import { shopExclusions } from "../overlay/next-items";
import { Role } from "../models/Role";
import {
    FLASH,
    SMITE,
    buildItemSet,
    chooseSummonerSpells,
    itemPathIds,
    itemsBefore,
    orderSpellsKeepingFlash,
    mergeItemSets,
    recommendedItemPath,
} from "./apply";
import { ItemWpaByStage, RankedWpa } from "./wpa";

const r = (
    id: number,
    wpa: number,
    confidence: RankedWpa["confidence"] = "high",
): RankedWpa => ({
    id,
    wpa,
    occurrence: 1000,
    confidence,
});

const EXHAUST = 3;
const IGNITE = 14;
const GHOST = 6;

describe("chooseSummonerSpells", () => {
    const stats = [
        r(EXHAUST, 0.66, "low"),
        r(IGNITE, 0.34),
        r(GHOST, 0.07),
        r(SMITE, 0.5),
        r(FLASH, -0.13),
    ];

    test("keeps Flash, adds best reliable non-Smite spell, keeps Flash's key", () => {
        expect(
            chooseSummonerSpells(stats, {
                role: Role.Bottom,
                keepFlash: true,
                current: [FLASH, 7],
            }),
        ).toEqual([FLASH, IGNITE]);
        expect(
            chooseSummonerSpells(stats, {
                role: Role.Bottom,
                keepFlash: true,
                current: [7, FLASH],
            }),
        ).toEqual([IGNITE, FLASH]);
    });

    test("skipped spells are passed over, Flash never is", () => {
        expect(
            chooseSummonerSpells(stats, {
                role: Role.Bottom,
                keepFlash: true,
                current: [7, FLASH],
                skip: new Set([IGNITE, FLASH]),
            }),
        ).toEqual([GHOST, FLASH]);
    });

    test("Smite allowed for junglers", () => {
        expect(
            chooseSummonerSpells(stats, {
                role: Role.Jungle,
                keepFlash: true,
                current: [FLASH, 7],
            }),
        ).toEqual([FLASH, SMITE]);
    });

    test("without keepFlash takes the top two", () => {
        expect(
            chooseSummonerSpells(stats, {
                role: Role.Bottom,
                keepFlash: false,
                current: [FLASH, 7],
            }),
        ).toEqual([IGNITE, GHOST]);
    });

    test("not enough reliable data gives undefined", () => {
        expect(
            chooseSummonerSpells([r(EXHAUST, 1, "low")], {
                role: Role.Bottom,
                keepFlash: true,
                current: [FLASH, 7],
            }),
        ).toBeUndefined();
    });
});

describe("buildItemSet", () => {
    const empty = {
        starter: [],
        first: [],
        second: [],
        boots: [],
        third: [],
        late: [],
    };
    const pick = (stat: RankedWpa) => ({ stat, chosen: false });
    const items: ItemWpaByStage = {
        ...empty,
        first: [r(1, 2), r(2, 1.5), r(4, 0.2), r(5, 0.1), r(3, 5, "low")],
        boots: [r(3006, 0.2), r(3111, -0.5)],
        second: [r(2, 1.4), r(6, 1)],
        late: [r(7, 1.1), r(8, 0.9), r(9, 0.5), r(10, 0.1), r(1, 3)],
    };
    const path = {
        first: pick(items.first[0]!),
        boots: pick(items.boots[0]!),
        second: pick(items.second[1]!),
    };
    const opts = {
        championId: 222,
        championName: "Jinx",
        patchLabel: "16.22",
    };

    test("first block is the recommended build, in buy order", () => {
        const set = buildItemSet({ path, items }, opts);
        expect(set.title).toBe("Lock-In Jinx");
        expect(set.associatedChampions).toEqual([222]);
        expect(set.uid).toMatch(
            /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
        );
        expect(set.blocks[0]).toEqual({
            type: "Build · patch 16.22",
            items: [
                { id: "1", count: 1 },
                { id: "3006", count: 1 },
                { id: "6", count: 1 },
            ],
        });
    });

    test("one row per stage; close positive or fitting swaps, reliable only, no starter, each item once", () => {
        const set = buildItemSet(
            {
                path: { ...path, starter: pick(r(1055, 1)) },
                items: { ...items, starter: [r(1055, 1), r(1054, 0.9)] },
                badges: (id) => (id === 5 ? ["vs AP"] : []),
            },
            opts,
        );
        const row = (type: string, ids: number[]) => ({
            type,
            items: ids.map((id) => ({ id: String(id), count: 1 })),
        });
        expect(set.blocks.slice(1)).toEqual([
            row("1st alt +1.50 / +0.10 vs AP", [2, 5]),
            row("4th+ +1.10 / +0.90 / +0.50", [7, 8, 9]),
        ]);
    });

    test("exports game item ids for Coachless-only ids (Stormrazor)", () => {
        const storm = r(3097, 2);
        const set = buildItemSet(
            {
                path: { first: pick(storm) },
                items: { ...empty, first: [storm], late: [r(3097, 1)] },
            },
            opts,
        );
        expect(set.blocks[0]!.items).toEqual([{ id: "3095", count: 1 }]);
    });

    test("block titles stay short enough for the shop", () => {
        const set = buildItemSet(
            { path, items, badges: () => ["vs tanks", "vs AD"] },
            opts,
        );
        for (const b of set.blocks)
            expect(b.type.length).toBeLessThanOrEqual(30);
    });

    test("merge replaces only our set for the same champion", () => {
        const ours = buildItemSet({ path, items }, opts);
        const theirs = { ...ours, uid: "player-made", title: "Mine" };
        const old = { ...ours, title: "old" };
        const merged = mergeItemSets([theirs, old], ours);
        expect(merged.map((s) => s.title)).toEqual(["Mine", "Lock-In Jinx"]);
    });
    test("drops the legacy-id set for the same champion only", () => {
        const ours = buildItemSet({ path, items }, opts);
        const legacyJinx = { ...ours, uid: "wpa-helper-222" };
        const legacyZeri = {
            ...ours,
            uid: "wpa-helper-221",
            associatedChampions: [221],
        };
        const merged = mergeItemSets([legacyJinx, legacyZeri], ours);
        expect(merged.map((s) => s.uid)).toEqual(["wpa-helper-221", ours.uid]);
    });
});

describe("recommendedItemPath", () => {
    const IE = 3031;
    const KRAKEN = 6672;
    const RFC = 3094;
    const BERSERKERS = 3006;
    const DBLADE = 1055;
    const g = (id: number, wpa: number, occurrence = 5000) => ({
        ...r(id, wpa),
        occurrence,
    });

    test("never recommends the same item for two stages", () => {
        const path = recommendedItemPath(
            {
                starter: [g(DBLADE, 2)],
                first: [g(IE, 1.5), g(KRAKEN, 1)],
                boots: [g(BERSERKERS, 1.9)],
                second: [g(IE, 1.9), g(KRAKEN, 1.8)],
                third: [g(KRAKEN, 2), g(IE, 1.2), g(RFC, 1)],
            },
            {},
        );
        expect(path.first?.stat.id).toBe(IE);
        expect(path.second?.stat.id).toBe(KRAKEN);
        expect(path.third?.stat.id).toBe(RFC);
    });

    test("the player's pick wins even if it repeats an earlier stage", () => {
        const path = recommendedItemPath(
            { first: [g(IE, 1.5)], second: [g(IE, 1.9), g(KRAKEN, 1)] },
            { second: IE },
        );
        expect(path.second).toEqual({ stat: g(IE, 1.9), chosen: true });
    });

    describe("items the shop refuses together", () => {
        const DOMINIK = 3036;
        const MORTAL = 3033;
        const lastWhisper = { gold: { total: 3000 }, from: ["3035"] };
        const excludes = shopExclusions(
            itemBookFromDdragon({
                [DOMINIK]: lastWhisper,
                [MORTAL]: lastWhisper,
                [IE]: { gold: { total: 3500 } },
            }),
        );
        const second = [g(MORTAL, 1.8), g(DOMINIK, 1.3), g(IE, 1)];
        const third = [g(MORTAL, 0.7), g(DOMINIK, 0.6), g(IE, 0.2)];

        test("are never both recommended", () => {
            const path = recommendedItemPath({ second, third }, {}, excludes);
            expect(itemPathIds(path)).toEqual([MORTAL, IE]);
        });

        test("an earlier stage gives way to the player's pick", () => {
            const path = recommendedItemPath(
                { first: second, second },
                { second: DOMINIK },
                excludes,
            );
            expect(itemPathIds(path)).toEqual([IE, DOMINIK]);
        });

        test("the item set offers the other one only as a swap for it", () => {
            const items = {
                starter: [],
                first: [],
                boots: [],
                second,
                third: [g(IE, 0.7), g(DOMINIK, 0.6)],
                late: [g(DOMINIK, 2), g(KRAKEN, 1)],
            };
            const ids = (stage: string, all: ItemWpaByStage) =>
                buildItemSet(
                    {
                        path: recommendedItemPath(all, {}, excludes),
                        items: all,
                        excludes,
                    },
                    { championId: 1, championName: "X", patchLabel: "1" },
                )
                    .blocks.find((b) => b.type.startsWith(stage))
                    ?.items.map((i) => Number(i.id));
            expect(ids("2nd", items)).toEqual([DOMINIK]);
            const close = { ...items, second: [g(MORTAL, 2), g(DOMINIK, 1)] };
            expect(ids("3rd", close)).toBeUndefined();
            expect(ids("4th+", close)).toEqual([KRAKEN]);
        });
    });

    test("skips low-sample items when a reliable one is left", () => {
        const path = recommendedItemPath(
            { first: [g(IE, 3, 200), g(KRAKEN, 1)] },
            {},
        );
        expect(path.first?.stat.id).toBe(KRAKEN);
    });

    test("itemsBefore lists earlier picks only", () => {
        const path = recommendedItemPath(
            {
                first: [g(IE, 1)],
                boots: [g(BERSERKERS, 1)],
                second: [g(KRAKEN, 1)],
            },
            {},
        );
        expect([...itemsBefore(path, "second")].sort()).toEqual(
            [IE, BERSERKERS].sort(),
        );
        expect(itemsBefore(path, "first").size).toBe(0);
        expect(itemsBefore(path, "late").size).toBe(3);
    });
});

describe("orderSpellsKeepingFlash", () => {
    const HEAL = 7;
    test("Flash on D stays on D", () => {
        expect(orderSpellsKeepingFlash([HEAL, FLASH], [FLASH, 14])).toEqual([
            FLASH,
            HEAL,
        ]);
    });
    test("Flash on F stays on F", () => {
        expect(orderSpellsKeepingFlash([FLASH, HEAL], [14, FLASH])).toEqual([
            HEAL,
            FLASH,
        ]);
    });
    test("no Flash now: Flash goes on D", () => {
        expect(orderSpellsKeepingFlash([HEAL, FLASH], [14, 3])).toEqual([
            FLASH,
            HEAL,
        ]);
    });
    test("pair without Flash is unchanged", () => {
        expect(orderSpellsKeepingFlash([HEAL, 14], [14, FLASH])).toEqual([
            HEAL,
            14,
        ]);
    });
    test("chooseSummonerSpells without keepFlash still keeps Flash's key", () => {
        expect(
            chooseSummonerSpells([r(FLASH, 0.5), r(IGNITE, 0.3)], {
                role: Role.Bottom,
                keepFlash: false,
                current: [7, FLASH],
            }),
        ).toEqual([IGNITE, FLASH]);
    });
});

describe("itemPathIds", () => {
    test("ids in buy order, missing stages skipped", () => {
        const path = recommendedItemPath(
            { first: [r(3031, 1)], starter: [r(1055, 1)], third: [r(3094, 1)] },
            {},
        );
        expect(itemPathIds(path)).toEqual([1055, 3031, 3094]);
    });
});
