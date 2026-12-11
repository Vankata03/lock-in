import { describe, expect, test } from "bun:test";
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
    const items: ItemWpaByStage = {
        ...empty,
        first: [r(1, 0.1), r(2, 0.9), r(3, 5, "low")],
        boots: [r(3006, 0.2)],
    };

    test("blocks in build order, reliable only, best WPA first, empty blocks dropped", () => {
        const set = buildItemSet(items, {
            championId: 222,
            championName: "Jinx",
            patchLabel: "16.22",
        });
        expect(set.title).toBe("WPA Helper Jinx");
        expect(set.associatedChampions).toEqual([222]);
        expect(set.uid).toMatch(
            /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
        );
        expect(set.blocks.map((b) => b.type)).toEqual([
            "1st item (WPA, patch 16.22)",
            "Boots (WPA, patch 16.22)",
        ]);
        expect(set.blocks[0]!.items.map((i) => i.id)).toEqual(["2", "1"]);
    });

    test("merge replaces only our set for the same champion", () => {
        const ours = buildItemSet(items, {
            championId: 222,
            championName: "Jinx",
            patchLabel: "16.22",
        });
        const theirs = { ...ours, uid: "player-made", title: "Mine" };
        const old = { ...ours, title: "old" };
        const merged = mergeItemSets([theirs, old], ours);
        expect(merged.map((s) => s.title)).toEqual(["Mine", "WPA Helper Jinx"]);
    });
    test("drops the legacy-id set for the same champion only", () => {
        const ours = buildItemSet(items, {
            championId: 222,
            championName: "Jinx",
            patchLabel: "16.22",
        });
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
