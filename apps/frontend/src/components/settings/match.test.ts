import { describe, expect, test } from "bun:test";
import { highlightSegments, matchesQuery } from "./match";

describe("matchesQuery", () => {
    test("an empty or blank query matches everything", () => {
        expect(matchesQuery("", "Risk level")).toBe(true);
        expect(matchesQuery("   ", "Risk level")).toBe(true);
    });

    test("matches case-insensitively across label and description", () => {
        expect(matchesQuery("RISK", "Risk level", "How much")).toBe(true);
        expect(matchesQuery("few games", "Risk level", "Trust few games")).toBe(
            true,
        );
    });

    test("requires every word to appear, in any order", () => {
        expect(matchesQuery("gold tab", "Item gold", "Hold Tab")).toBe(true);
        expect(matchesQuery("gold mouse", "Item gold", "Hold Tab")).toBe(false);
    });

    test("ignores accents and missing texts", () => {
        expect(matchesQuery("favourite", "Favouríte builds", undefined)).toBe(
            true,
        );
    });
});

describe("highlightSegments", () => {
    test("marks every occurrence of every word, case-insensitively", () => {
        expect(highlightSegments("gold tab", "Item gold on Tab")).toEqual([
            { text: "Item ", match: false },
            { text: "gold", match: true },
            { text: " on ", match: false },
            { text: "Tab", match: true },
        ]);
    });

    test("merges overlapping words into one segment", () => {
        expect(highlightSegments("ban banned", "Banned")).toEqual([
            { text: "Banned", match: true },
        ]);
    });

    test("an empty query or no match returns the plain text", () => {
        expect(highlightSegments("", "Risk level")).toEqual([
            { text: "Risk level", match: false },
        ]);
        expect(highlightSegments("gold", "Risk level")).toEqual([
            { text: "Risk level", match: false },
        ]);
    });
});
