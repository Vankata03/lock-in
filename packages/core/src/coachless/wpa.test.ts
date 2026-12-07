import { describe, expect, test } from "bun:test";
import { Role } from "../models/Role";
import { CoachlessPath } from "./types";
import {
    buildCommonFilters,
    confidenceOf,
    fetchBuildWpa,
    rankByWpa,
    reliableFirst,
    selectPatch,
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
            { id: 1, wpa: 0.01, occurrence: 2000 },
            { id: 2, wpa: 0.05, occurrence: 10 },
            { id: 3, wpa: 0.02, occurrence: 400 },
        ]);
        expect(ranked.map((r) => r.id)).toEqual([3, 1]);
        expect(ranked.map((r) => r.confidence)).toEqual(["medium", "high"]);
    });

    test("confidence bands", () => {
        expect(confidenceOf(299)).toBe("low");
        expect(confidenceOf(300)).toBe("medium");
        expect(confidenceOf(1500)).toBe("high");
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
