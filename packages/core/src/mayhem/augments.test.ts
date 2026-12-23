import { describe, expect, test } from "bun:test";
import {
    buildMayhemAugments,
    matchAugmentTitle,
    offeredAugments,
    type ScreenWord,
} from "./augments";

const release = { seq: 29, patch: "16.24", snapshotAt: "", matches: 1 };
const names = {
    1: "Flashy",
    2: "Flash 2",
    3: "Upgrade Sword of Blossoming Dawn",
    4: "Goliath",
    5: "BONK!",
    6: "Scopier Weapons",
    7: "Scopiest Weapons",
    8: "Mystic Punch",
};
const words = (text: string, x: number, y = 0.41): ScreenWord[] =>
    text.split(" ").map((t, i) => ({ text: t, x: x + (i - 1) * 0.04, y }));

describe("buildMayhemAugments", () => {
    const augments = {
        10: { name: "a", rarity: "gold" },
        11: { name: "b", rarity: "gold" },
        12: { name: "c", rarity: "silver" },
        13: { name: "d", rarity: "gold" },
    };
    const list = [
        { id: 10, nameTRA: "Goliath" },
        { id: 11, nameTRA: "Zealot" },
        { id: 12, nameTRA: "Deft" },
        { id: 13, nameTRA: "Recoil" },
        { id: 99, nameTRA: "Arena only" },
    ];
    const rows = {
        222: {
            10: { games: 4000, wins: 1800 },
            11: { games: 4000, wins: 2200 },
            12: { games: 4000, wins: 1000 },
            13: { games: 100, wins: 100 },
        },
    };

    test("ranks within a rarity and skips small samples", () => {
        const built = buildMayhemAugments(release, augments, rows, list)!;
        const own = built.tiers["222"]!;
        expect(own["11"]).toBe("A");
        expect(own["10"]).toBe("C");
        // The only silver one, first of its rarity despite 25% wins.
        expect(own["12"]).toBe("B");
        expect(own["13"]).toBeUndefined();
        expect(built.names["99"]).toBeUndefined();
    });

    test("keeps no win rate", () => {
        const built = buildMayhemAugments(release, augments, rows, list);
        expect(JSON.stringify(built)).not.toMatch(/win|games/i);
    });

    test("is null for other shapes", () => {
        expect(buildMayhemAugments(release, null, rows, list)).toBeNull();
        expect(buildMayhemAugments(release, augments, rows, {})).toBeNull();
        expect(buildMayhemAugments(release, augments, rows, [])).toBeNull();
    });
});

describe("matchAugmentTitle", () => {
    test("ignores case, spaces and punctuation", () => {
        expect(matchAugmentTitle("GOLIATH", names)).toBe("4");
        expect(matchAugmentTitle("Bonk", names)).toBe("5");
        expect(matchAugmentTitle("Flash2", names)).toBe("2");
    });
    test("allows a misread letter", () => {
        expect(matchAugmentTitle("BONKI", names)).toBe("5");
        expect(matchAugmentTitle("Mystlc Punch", names)).toBe("8");
    });
    test("prefers the exact one of two close names", () => {
        expect(matchAugmentTitle("Scopier Weapons", names)).toBe("6");
        expect(matchAugmentTitle("Scopiest Weapons", names)).toBe("7");
    });
    test("gives nothing when unsure or unknown", () => {
        expect(matchAugmentTitle("Flashz", names)).toBeUndefined();
        expect(matchAugmentTitle("Purchase", names)).toBeUndefined();
        expect(matchAugmentTitle("!", names)).toBeUndefined();
    });
});

describe("offeredAugments", () => {
    test("reads three cards, one with a wrapped title", () => {
        const found = offeredAugments(
            [
                ...words("Goliath", -0.33),
                ...words("Upgrade Sword of", 0.01, 0.385),
                ...words("Blossoming Dawn", 0.01),
                ...words("Mystic Punch", 0.35),
            ],
            names,
        );
        expect(found.map((f) => f.id)).toEqual(["4", "3", "8"]);
    });
    test("reads four cards", () => {
        const found = offeredAugments(
            [
                ...words("Goliath", -0.5),
                ...words("Flashy", -0.16),
                ...words("Mystic Punch", 0.18),
                ...words("BONK!", 0.52),
            ],
            names,
        );
        expect(found.map((f) => f.id)).toEqual(["4", "1", "8", "5"]);
    });
    test("keeps the cards it knows and leaves out the others", () => {
        const found = offeredAugments(
            [
                ...words("Goliath", -0.33),
                ...words("Unreadable", 0.01),
                ...words("Flashy", 0.35),
            ],
            names,
        );
        expect(found.map((f) => f.id)).toEqual(["4", "1"]);
    });
    test("one match alone is not an offer", () => {
        expect(offeredAugments(words("Goliath", 0.01), names)).toEqual([]);
    });
});
