import { describe, expect, test } from "bun:test";
import {
    RUNE_STYLE,
    chooseKeystone,
    chooseSecondary,
    chooseSubStyle,
    fetchRunePage,
    RuneTreeData,
    lcuRunePage,
    pickBest,
    pickSecondary,
    runePageFor,
} from "./runes";
import { CoachlessPath } from "./types";
import { RankedWpa, confidenceOf } from "./wpa";

const r = (id: number, wpa: number, occurrence = 5000): RankedWpa => ({
    id,
    wpa,
    occurrence,
    confidence: confidenceOf(occurrence),
});
const w = (rune: number, wpaOverall: number, occurrence = 5000) => ({
    rune,
    wpaOverall,
    occurrence,
});

describe("pickBest", () => {
    test("best WPA among reliable options; a high-WPA tiny sample loses", () => {
        const p = pickBest([r(1, 0.1), r(2, 0.5), r(3, 9, 40)]);
        expect(p).toEqual({ stat: r(2, 0.5), fallback: false });
    });
    test("falls back to the most played when nothing is reliable", () => {
        const p = pickBest([r(1, 3, 500), r(2, -1, 900)]);
        expect(p?.stat.id).toBe(2);
        expect(p?.fallback).toBe(true);
    });
    test("undefined for an empty row", () => {
        expect(pickBest([])).toBeUndefined();
    });
});

test("pickBest: 1000 games needed; Kai'Sa Fleet Footwork (770) loses to Lethal Tempo", () => {
    const p = pickBest([r(8021, 0.377, 770), r(8008, 0.127, 614578)]);
    expect(p?.stat.id).toBe(8008);
    expect(p?.fallback).toBe(false);
});

test("pickBest: Alacrity +0.69 beats Bloodline -0.07 when both have 1000+ games", () => {
    const p = pickBest([
        r(9103, -0.07, 566500),
        r(9104, 0.69, 63100),
        r(9105, 4, 900),
    ]);
    expect(p?.stat.id).toBe(9104);
});

describe("chooseKeystone", () => {
    const ks = [r(8008, 0.2), r(8021, 0.6), r(8005, 1.5, 100), r(1234, 5)];
    test("best reliable known keystone", () => {
        expect(chooseKeystone(ks)?.id).toBe(8021);
    });
    test("the player's pick wins", () => {
        expect(chooseKeystone(ks, 8008)?.id).toBe(8008);
    });
});

test("chooseSubStyle: most played tree other than the primary", () => {
    const sub = chooseSubStyle(
        [
            { tree: 8000, occurrence: 90 },
            { tree: 8200, occurrence: 39.3 },
            { tree: 8300, occurrence: 59.3 },
        ],
        RUNE_STYLE.precision,
    );
    expect(sub?.tree).toBe(8300);
});

test("chooseSecondary: two different rows, best WPA, reliable before fallback", () => {
    const picks = chooseSecondary([
        [r(1, 0.3), r(2, 0.2)],
        [r(3, 0.1)],
        [r(4, 2, 20), r(5, 0.9, 100)],
    ]);
    expect(picks.map((p) => p.stat.id)).toEqual([1, 3]);
    expect(picks.map((p) => p.slot)).toEqual(["secondaryA", "secondaryB"]);
});

test("fetchRunePage builds a full 9-rune page in LCU order", async () => {
    const calls: { path: string; body: any }[] = [];
    const request = async (path: string, body?: any) => {
        calls.push({ path, body });
        if (path === CoachlessPath.secondaryTreePlaycount) {
            return [
                { tree: 8200, occurrence: 39.3 },
                { tree: 8300, occurrence: 59.3 },
            ];
        }
        if (path === CoachlessPath.shardsForKeystoneAndTree) {
            return {
                offense: [w(5005, 0.02), w(5008, -0.9)],
                flex: [w(5008, 0.01)],
                defense: [w(5001, -0.2), w(5011, 0.1)],
            };
        }
        if (body.treeToLoad === 8000) {
            return {
                rowOnes: [w(8009, -0.03), w(9111, 0.9)],
                rowTwos: [w(9104, 0.15), w(9103, -0.01)],
                rowThrees: [w(8014, 0.2), w(8017, 0.4)],
            };
        }
        return {
            rowOnes: [w(8304, 0.29), w(8321, 0.28)],
            rowTwos: [w(8313, 0.1)],
            rowThrees: [w(8347, 0.5)],
        };
    };
    const page = await fetchRunePage(request, {
        patch: { major: 16, patch: 22, patchAdditions: 0 },
        championId: 222,
        role: 3,
        tierPreset: "emerald_plus",
        keystone: r(8008, 0.4),
    });
    expect(page.primaryStyleId).toBe(8000);
    expect(page.subStyleId).toBe(8300);
    expect(page.picks.map((p) => p.stat.id)).toEqual([
        8008, 9111, 9104, 8017, 8347, 8304, 5005, 5008, 5011,
    ]);
    const secondaryCall = calls.find((c) => c.body?.treeToLoad === 8300);
    expect(secondaryCall?.body.mainTree).toBe(8000);

    const lcu = lcuRunePage(page, "Jinx");
    expect(lcu.name).toBe("WPA Helper Jinx");
    expect(lcu.selectedPerkIds).toHaveLength(9);
    expect(lcu.current).toBe(true);
});

describe("pickSecondary", () => {
    const start = [
        { row: 1, id: 10 },
        { row: 2, id: 20 },
    ];
    test("a rune from a used row replaces that row's rune", () => {
        expect(pickSecondary(start, { row: 2, id: 21 })).toEqual([
            { row: 1, id: 10 },
            { row: 2, id: 21 },
        ]);
    });
    test("a rune from a new row drops the older pick", () => {
        expect(pickSecondary(start, { row: 3, id: 30 })).toEqual([
            { row: 2, id: 20 },
            { row: 3, id: 30 },
        ]);
    });
    test("picking a rune already chosen changes nothing", () => {
        expect(pickSecondary(start, { row: 1, id: 10 })).toBe(start);
    });
});

describe("runePageFor", () => {
    const data: RuneTreeData = {
        keystone: r(8008, 0.4),
        primaryStyleId: 8000,
        primaryRows: [
            [r(9111, 0.9), r(8009, -0.03)],
            [r(9104, 0.15), r(9103, -0.01)],
            [r(8017, 0.4), r(8014, 0.2)],
        ],
        secondaryTrees: [
            {
                styleId: 8300,
                share: 59.3,
                rows: [[r(8304, 0.29)], [r(8313, 0.1)], [r(8347, 0.5)]],
            },
            {
                styleId: 8400,
                share: 20,
                rows: [[r(8446, 0.7)], [r(8444, 0.3)], [r(8451, 0.65)]],
            },
        ],
        shards: {
            offense: [r(5005, 0.02), r(5008, -0.9)],
            flex: [r(5008, 0.01)],
            defense: [r(5011, 0.1), r(5001, -0.2)],
        },
    };
    const ids = (overrides = {}) =>
        runePageFor(data, overrides).picks.map((p) => p.stat.id);

    test("no overrides: the recommended page, most played secondary tree", () => {
        const page = runePageFor(data);
        expect(page.subStyleId).toBe(8300);
        expect(ids()).toEqual([
            8008, 9111, 9104, 8017, 8347, 8304, 5005, 5008, 5011,
        ]);
        expect(page.picks.some((p) => p.chosen)).toBe(false);
        expect(page.picks.find((p) => p.slot === "secondaryA")?.row).toBe(3);
    });

    test("a chosen primary rune or shard replaces only its row", () => {
        const page = runePageFor(data, { primary2: 9103, defense: 5001 });
        expect(page.picks.map((p) => p.stat.id)).toEqual([
            8008, 9111, 9103, 8017, 8347, 8304, 5005, 5008, 5001,
        ]);
        expect(page.picks.filter((p) => p.chosen).map((p) => p.slot)).toEqual([
            "primary2",
            "defense",
        ]);
    });

    test("another secondary tree gets its own best two runes", () => {
        const page = runePageFor(data, { subStyleId: 8400 });
        expect(page.subStyleId).toBe(8400);
        expect(page.subStyleShare).toBe(20);
        expect(ids({ subStyleId: 8400 }).slice(4, 6)).toEqual([8446, 8451]);
    });

    test("chosen secondary runes are used as given", () => {
        expect(
            ids({
                subStyleId: 8300,
                secondary: [
                    { row: 2, id: 8313 },
                    { row: 3, id: 8347 },
                ],
            }).slice(4, 6),
        ).toEqual([8313, 8347]);
    });

    test("secondary runes for another tree are ignored", () => {
        expect(
            ids({
                secondary: [
                    { row: 2, id: 8313 },
                    { row: 3, id: 8347 },
                ],
            }).slice(4, 6),
        ).toEqual([8347, 8304]);
    });

    test("a chosen rune with no games still goes on the page", () => {
        const page = runePageFor(data, { primary1: 8299 });
        const p = page.picks.find((x) => x.slot === "primary1")!;
        expect(p.stat).toEqual({
            id: 8299,
            wpa: 0,
            occurrence: 0,
            confidence: "low",
        });
    });
});

describe("runePageFor with gaps in the data", () => {
    const data: RuneTreeData = {
        keystone: r(8008, 0.4),
        primaryStyleId: 8000,
        primaryRows: [[r(9111, 0.9)], [r(9104, 0.15)], [r(8017, 0.4)]],
        secondaryTrees: [
            {
                styleId: 8300,
                share: 80,
                rows: [[r(8304, 0.29)], [r(8313, 0.1)], [r(8347, 0.5)]],
            },
            // A rarely played tree: data in one row only.
            { styleId: 8100, share: 2, rows: [[r(8126, 1.2, 300)], [], []] },
        ],
        shards: {
            offense: [r(5005, 0.02)],
            flex: [r(5008, 0.01)],
            defense: [],
        },
    };

    test("never throws; lists the slots it could not fill", () => {
        const page = runePageFor(data, { subStyleId: 8100 });
        expect(page.subStyleId).toBe(8100);
        expect(page.missing).toEqual(["secondaryB", "defense"]);
        expect(page.picks.find((p) => p.slot === "secondaryA")?.stat.id).toBe(
            8126,
        );
        expect(() => lcuRunePage(page, "Jinx")).toThrow(/incomplete/);
    });

    test("one chosen secondary rune plus a second fills the page", () => {
        const page = runePageFor(data, {
            subStyleId: 8100,
            secondary: [
                { row: 1, id: 8126 },
                { row: 3, id: 8135 },
            ],
            defense: 5011,
        });
        expect(page.missing).toEqual([]);
        expect(page.picks.map((p) => p.stat.id).slice(4, 6)).toEqual([
            8126, 8135,
        ]);
    });

    test("going back to the recommended tree gives a full page again", () => {
        expect(runePageFor(data, { defense: 5011 }).missing).toEqual([]);
    });
});
