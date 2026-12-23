import { describe, expect, test } from "bun:test";
import { mergeItemSets } from "../coachless/apply";
import { benchOptions, type BenchSession } from "./bench";
import { abyssItemSet } from "./item-set";
import {
    buildMayhemStats,
    parseMayhemRelease,
    tierOf,
    type MayhemTable,
} from "./stats";

const latest = {
    seq: 29,
    patch: "16.24",
    mode: "normal",
    matches: 64451257,
    snapshot_at: "2026-12-23T11:00:00+08:00",
};
const row = (games: number, wins: number) => ({ games, wins });

// Jinx rows are from the dataset's seq 29; the rest is cut down.
const tables: Record<MayhemTable, unknown> = {
    heroes: {
        "222": row(5579339, 2618340),
        "10": row(4182364, 2320702),
        "1": row(1420039, 706836),
    },
    core_builds: {
        "222": [
            {
                items: ["3032", "3031", "3036"],
                ...row(4872, 2362),
                pick: 0.0369,
            },
            {
                items: ["6676", "3085", "3031"],
                ...row(9500, 4803),
                pick: 0.0719,
            },
        ],
    },
    hero_spells: {
        "222": {
            "4+32": row(1401498, 637634),
            "4+6": row(3828656, 1817677),
            "4+7": row(97324, 45194),
            "1+4": row(50113, 24259),
        },
    },
    hero_items: {
        "222": {
            "3085": row(1889999, 905000),
            "3031": row(2401872, 1128423),
            "3153": row(1021523, 472097),
        },
    },
    hero_item_holdings: {
        "222": {
            "1001": row(288439, 134448),
            "3008": row(565745, 285183),
            "3006": row(2433061, 1159986),
            "3031": row(2401872, 1128423),
        },
    },
    equipment_heroes: { "222": row(5500000, 2600000) },
    equipment_recommendation_heroes: { "222": row(5000000, 2300000) },
};
const stats = buildMayhemStats(parseMayhemRelease(latest)!, tables)!;
const jinx = stats.champions["222"]!;

describe("parseMayhemRelease", () => {
    test("reads the normal data", () => {
        expect(parseMayhemRelease(latest)).toEqual({
            seq: 29,
            patch: "16.24",
            matches: 64451257,
            snapshotAt: "2026-12-23T11:00:00+08:00",
        });
    });
    test("refuses event data and values that would end up in a URL", () => {
        expect(
            parseMayhemRelease({ ...latest, mode: "first-prismatic" }),
        ).toBeNull();
        expect(parseMayhemRelease({ ...latest, patch: "../x" })).toBeNull();
        expect(parseMayhemRelease({ ...latest, seq: "29" })).toBeNull();
        expect(parseMayhemRelease(null)).toBeNull();
    });
});

describe("buildMayhemStats", () => {
    test("ranks champions by win rate", () => {
        expect(stats.champions["10"]!.rank).toBe(1);
        expect(jinx.rank).toBe(3);
        expect(jinx.winRate).toBeCloseTo(0.4693, 4);
    });
    test("lists the most picked first", () => {
        expect(jinx.spells.map((s) => s.ids)).toEqual([
            [4, 6],
            [4, 32],
            [4, 7],
        ]);
        expect(jinx.cores[0]!.items).toEqual([6676, 3085, 3031]);
        expect(jinx.cores.map((c) => c.confidence)).toEqual(["high", "medium"]);
        expect(jinx.items.map((i) => i.id)).toEqual([3031, 3085, 3153]);
    });
    test("boots are finished boots only, over their own sample", () => {
        expect(jinx.boots.map((b) => b.id)).toEqual([3006, 3008]);
        expect(jinx.boots[0]!.pickRate).toBeCloseTo(2433061 / 5500000, 5);
    });
    test("a champion without build tables still has its win rate", () => {
        expect(stats.champions["1"]).toMatchObject({
            spells: [],
            cores: [],
            items: [],
        });
    });
    test("null when the champion table is unusable", () => {
        const release = parseMayhemRelease(latest)!;
        expect(buildMayhemStats(release, { ...tables, heroes: [] })).toBeNull();
        expect(buildMayhemStats(release, { ...tables, heroes: {} })).toBeNull();
    });
    test("tiers follow the place among all champions", () => {
        expect(
            [1, 17, 18, 61, 62, 121, 122, 156, 157, 173].map((r) =>
                tierOf(r, 173),
            ),
        ).toEqual(["S", "S", "A", "A", "B", "B", "C", "C", "D", "D"]);
    });
});

describe("benchOptions", () => {
    const session: BenchSession = {
        localPlayerCellId: 2,
        myTeam: [
            { cellId: 1, championId: 86 },
            { cellId: 2, championId: 222 },
        ],
        benchChampions: [{ championId: 1 }, { championId: 10 }],
    };
    test("best win rate first, with the gain over the own champion", () => {
        const options = benchOptions(session, [], stats);
        expect(options.map((o) => [o.championId, o.source])).toEqual([
            [10, "bench"],
            [1, "bench"],
            [222, "own"],
        ]);
        expect(options[0]!.gain).toBeCloseTo(0.0856, 3);
        expect(options[2]!.gain).toBeUndefined();
    });
    test("cards count only until a champion is taken", () => {
        expect(benchOptions(session, [86], stats)).toHaveLength(3);
        const choosing = {
            ...session,
            myTeam: [{ cellId: 2, championId: 0 }],
            benchChampions: [],
        };
        expect(
            benchOptions(choosing, [222, 10], stats).map((o) => o.championId),
        ).toEqual([10, 222]);
    });
    test("champions without data come last; older clients send ids", () => {
        const options = benchOptions(
            {
                ...session,
                benchChampions: undefined,
                benchChampionIds: [999, 10],
            },
            [],
            stats,
        );
        expect(options.map((o) => o.championId)).toEqual([10, 222, 999]);
        expect(options[2]!.stats).toBeUndefined();
    });
});

describe("abyssItemSet", () => {
    const set = abyssItemSet("mayhem", jinx, {
        championName: "Jinx",
        patch: "16.24",
    });
    test("cores first, no core item repeated among the others", () => {
        expect(
            set.blocks.map((b) => [b.type, b.items.map((i) => i.id)]),
        ).toEqual([
            ["Core · patch 16.24", ["6676", "3085", "3031"]],
            ["Core 2 · 4% pick", ["3032", "3031", "3036"]],
            ["Boots", ["3006", "3008"]],
            ["Other popular items", ["3153"]],
        ]);
        expect(set.associatedMaps).toEqual([12]);
    });
    test("does not replace the Summoner's Rift set", () => {
        const rift = { ...set, uid: "0a7e1b00-0000-4000-8000-000000000222" };
        expect(mergeItemSets([rift], set)).toEqual([rift, set]);
    });
    test("ARAM and Mayhem keep a set each", () => {
        const aram = abyssItemSet("aram", jinx, {
            championName: "Jinx",
            patch: "16.23",
        });
        expect(aram.title).toBe("Lock-In ARAM Jinx");
        expect(mergeItemSets([aram], set)).toEqual([aram, set]);
    });
});
