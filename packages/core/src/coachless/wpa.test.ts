import { describe, expect, test } from "bun:test";
import { Role } from "../models/Role";
import { CoachlessPath } from "./types";
import {
    buildCommonFilters,
    confidenceOf,
    fetchBuildWpa,
    rankByWpa,
    reliableFirst,
    selectInPath,
    selectPatch,
    stageConditions,
} from "./wpa";

const patches = [
    { label: "26.22", major: 26, patch: 22, matchCount: 1 },
    { label: "26.23", major: 26, patch: 23, matchCount: 1 },
    { label: "26.24", major: 26, patch: 24, matchCount: 1 },
];

describe("selectPatch", () => {
    test("free account gets the previous patch", () => {
        const p = selectPatch(patches, false)!;
        expect(p.label).toBe("26.23");
        expect(p.previousPatch).toBe(true);
        expect(p.filter).toEqual({ major: 26, patch: 23, patchAdditions: 0 });
    });

    test("premium account gets the newest patch", () => {
        const p = selectPatch(patches, true)!;
        expect(p.label).toBe("26.24");
        expect(p.previousPatch).toBe(false);
    });

    test("single patch is used even for free accounts", () => {
        expect(selectPatch(patches.slice(0, 1), false)!.label).toBe("26.22");
    });

    test("no patches gives undefined", () => {
        expect(selectPatch([], true)).toBeUndefined();
    });
});

describe("rankByWpa", () => {
    test("sorts by WPA, drops tiny samples, labels confidence", () => {
        const ranked = rankByWpa([
            { id: 1, wpa: 0.01, occurrence: 6000 },
            { id: 2, wpa: 0.05, occurrence: 10 },
            { id: 3, wpa: 0.02, occurrence: 1200 },
        ]);
        expect(ranked.map((r) => r.id)).toEqual([3, 1]);
        expect(ranked.map((r) => r.confidence)).toEqual(["medium", "high"]);
    });

    test("confidence bands", () => {
        expect(confidenceOf(999)).toBe("low");
        expect(confidenceOf(1000)).toBe("medium");
        expect(confidenceOf(5000)).toBe("high");
    });
});

describe("buildCommonFilters", () => {
    const patch = { major: 26, patch: 23, patchAdditions: 0 };

    test("defaults to Emerald+ and all regions, caps and dedupes enemies", () => {
        const f = buildCommonFilters({
            patch,
            championId: 222,
            role: Role.Bottom,
            enemyChampionIds: [1, 2, 2, 3, 4, 5, 6],
        });
        expect(f.leagueTiers).toEqual([5, 6, 7]);
        expect(f.regions).toBeUndefined();
        expect(f.role).toBe(3);
        expect(f.matchupChampionIds).toEqual([1, 2, 3, 4, 5]);
    });

    test("omits matchup filter when no enemies are known", () => {
        const f = buildCommonFilters({
            patch,
            championId: 222,
            role: Role.Bottom,
        });
        expect("matchupChampionIds" in f).toBe(false);
    });
});

describe("fetchBuildWpa", () => {
    test("requests every stage and ranks each", async () => {
        const calls: { path: string; body?: any }[] = [];
        const request = async (path: string, body?: any) => {
            calls.push({ path, body });
            if (path === CoachlessPath.patches) return patches;
            if (path === CoachlessPath.keystones)
                return [{ rune: 8008, wpaOverall: 0.01, occurrence: 500 }];
            if (path === CoachlessPath.summonerSpellStats)
                return [
                    { summonerSpell: 4, wpaOverall: -0.1, occurrence: 900 },
                ];
            return [
                { itemId: 100, wpaOverall: 0.001, occurrence: 900 },
                { itemId: 200, wpaOverall: 0.02, occurrence: 900 },
            ];
        };

        const result = (await fetchBuildWpa(request, {
            championId: 222,
            role: Role.Bottom,
            enemyChampionIds: [51],
            subscribed: false,
        }))!;

        expect(result.patch.label).toBe("26.23");
        expect(
            calls.filter((c) => c.path === CoachlessPath.itemStats),
        ).toHaveLength(6);
        expect(result.items.first.map((i) => i.id)).toEqual([200, 100]);
        expect(result.keystones[0]!.id).toBe(8008);
        expect(result.summonerSpells[0]!.id).toBe(4);
        expect(calls[1]!.body.commonFilters.matchupChampionIds).toEqual([51]);
    });
});

describe("reliableFirst", () => {
    test("low-confidence rows go last, order kept", () => {
        const rows = [
            { id: 1, confidence: "low" as const },
            { id: 2, confidence: "high" as const },
            { id: 3, confidence: "low" as const },
            { id: 4, confidence: "medium" as const },
        ];
        expect(reliableFirst(rows).map((r) => r.id)).toEqual([2, 4, 1, 3]);
    });
});

describe("stageConditions", () => {
    const path = { keystone: 8008, starter: 1055, first: 3031, second: 3094 };

    test("each stage only depends on earlier choices", () => {
        expect(stageConditions("starter", path)).toEqual({
            keystone: 8008,
            starterId: null,
            firstLegendaryId: null,
            secondLegendaryId: null,
        });
        expect(stageConditions("first", path).firstLegendaryId).toBeNull();
        expect(stageConditions("second", path)).toEqual({
            keystone: 8008,
            starterId: 1055,
            firstLegendaryId: 3031,
            secondLegendaryId: null,
        });
        expect(stageConditions("third", path).secondLegendaryId).toBe(3094);
        expect(stageConditions("late", path).secondLegendaryId).toBe(3094);
    });

    test("boots depend on the 1st item, not the 2nd", () => {
        const c = stageConditions("boots", path);
        expect(c.firstLegendaryId).toBe(3031);
        expect(c.secondLegendaryId).toBeNull();
    });

    test("empty path means no conditions", () => {
        expect(stageConditions("late", {})).toEqual({
            keystone: null,
            starterId: null,
            firstLegendaryId: null,
            secondLegendaryId: null,
        });
    });
});

describe("selectInPath", () => {
    test("choosing an item clears later item choices, keeps keystone", () => {
        const path = {
            keystone: 8008,
            starter: 1055,
            first: 3031,
            second: 3094,
        };
        expect(selectInPath(path, "first", 6672)).toEqual({
            keystone: 8008,
            starter: 1055,
            first: 6672,
        });
    });

    test("clicking the chosen item again un-picks it and later items", () => {
        expect(
            selectInPath({ first: 3031, second: 3094 }, "first", 3031),
        ).toEqual({});
    });

    test("changing the keystone keeps item choices", () => {
        expect(selectInPath({ keystone: 1, first: 2 }, "keystone", 3)).toEqual({
            keystone: 3,
            first: 2,
        });
    });
});
