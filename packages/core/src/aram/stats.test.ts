import { describe, expect, test } from "bun:test";
import {
    buildAramBuild,
    buildAramStats,
    chooseAramBuild,
    patchBefore,
} from "./stats";

// Cut down from OP.GG's answers of 23 December 2026.
const list = {
    data: [
        { id: 222, average_stats: { play: 100361, win_rate: 0.515469 } },
        { id: 40, average_stats: { play: 34256, win_rate: 0.501139 } },
        { id: 3, average_stats: { play: 51023, win_rate: 0.542108 } },
        { id: 999, average_stats: null },
    ],
    meta: { version: "16.24", match_count: 7877730 },
};
const page = {
    primary_page_id: 8000,
    primary_rune_ids: [8008, 8009, 9103, 8014],
    secondary_page_id: 8100,
    secondary_rune_ids: [8135, 8139],
    stat_mod_ids: [5005, 5008, 5001],
};
const jinx = (version: string, scale: number) => ({
    data: {
        summoner_spells: [
            { ids: [4, 7], win: 31, play: 78, pick_rate: 0.1211 },
            { ids: [4, 6], win: 191, play: 376, pick_rate: 0.5839 },
        ],
        core_items: [
            {
                ids: [3032, 3085, 3031],
                win: 32 * scale,
                play: 58 * scale,
                pick_rate: 0.1883,
            },
        ],
        boots: [{ ids: [3006], win: 20468, play: 39443, pick_rate: 0.9274 }],
        last_items: [{ ids: [3085], win: 2429, play: 4415, pick_rate: 0.6829 }],
        runes: [
            { ...page, win: 17049, play: 31884, pick_rate: 0.5987 },
            {
                ...page,
                stat_mod_ids: [5005],
                win: 1,
                play: 99999,
                pick_rate: 1,
            },
        ],
    },
    meta: { version },
});

describe("buildAramStats", () => {
    test("ranks by win rate and counts ten picks per game", () => {
        const stats = buildAramStats(list)!;
        expect(stats.patch).toBe("16.24");
        expect(stats.games).toBe(787773);
        expect(stats.champions["3"]!.rank).toBe(1);
        expect(stats.champions["222"]!.rank).toBe(2);
        expect(stats.champions["999"]).toBeUndefined();
    });
    test("is null for other shapes", () => {
        expect(buildAramStats(null)).toBeNull();
        expect(buildAramStats({ ...list, data: [] })).toBeNull();
        expect(
            buildAramStats({ ...list, meta: { version: "../x" } }),
        ).toBeNull();
    });
});

describe("buildAramBuild", () => {
    const build = buildAramBuild(222, jinx("16.24", 1))!;
    test("lists the most picked first", () => {
        expect(build.spells.map((s) => s.ids)).toEqual([
            [4, 6],
            [4, 7],
        ]);
        expect(build.cores[0]).toMatchObject({
            items: [3032, 3085, 3031],
            games: 58,
            confidence: "low",
        });
        expect(build.boots[0]!.id).toBe(3006);
        expect(build.itemGames).toBe(308);
    });
    test("gives rune pages in client order and drops incomplete ones", () => {
        expect(build.runes.map((r) => r.perkIds)).toEqual([
            [8008, 8009, 9103, 8014, 8135, 8139, 5005, 5008, 5001],
        ]);
    });
    test("survives missing lists", () => {
        expect(
            buildAramBuild(1, { data: {}, meta: { version: "16.24" } }),
        ).toMatchObject({ runes: [], cores: [], itemGames: 0 });
        expect(buildAramBuild(1, { data: {} })).toBeNull();
    });
});

describe("chooseAramBuild", () => {
    const thin = buildAramBuild(222, jinx("16.24", 1))!;
    const full = buildAramBuild(222, jinx("16.23", 100))!;
    test("takes the older patch only while the new one is thin", () => {
        expect(chooseAramBuild(thin, full).patch).toBe("16.23");
        expect(chooseAramBuild(thin, null).patch).toBe("16.24");
        const grown = buildAramBuild(222, jinx("16.24", 50))!;
        expect(chooseAramBuild(grown, full).patch).toBe("16.24");
    });
    test("finds the patch before", () => {
        const patches = { data: ["16.24", "16.23"] };
        expect(patchBefore(patches, "16.24")).toBe("16.23");
        expect(patchBefore(patches, "16.23")).toBeUndefined();
        expect(patchBefore(null, "16.24")).toBeUndefined();
    });
});
