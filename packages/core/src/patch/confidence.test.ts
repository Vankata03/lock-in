import { describe, expect, test } from "bun:test";
import {
    lowerConfidence,
    patchChangedTooltip,
    patchTag,
    tagPatchChanged,
} from "./confidence";
import { RankedWpa } from "../coachless/wpa";

describe("Patch-Changed Confidence", () => {
    test("lowers by one level, low stays low", () => {
        expect(lowerConfidence("high")).toBe("medium");
        expect(lowerConfidence("medium")).toBe("low");
        expect(lowerConfidence("low")).toBe("low");
    });

    test("tags only changed ids and never touches WPA or order", () => {
        const stats: RankedWpa[] = [
            { id: 3031, wpa: 1.2, occurrence: 9000, confidence: "high" },
            { id: 6672, wpa: 0.8, occurrence: 2000, confidence: "medium" },
            { id: 3006, wpa: -0.3, occurrence: 400, confidence: "low" },
        ];
        const tagged = tagPatchChanged(stats, new Set([3031, 3006]));
        expect(tagged.map((s) => s.id)).toEqual([3031, 6672, 3006]);
        expect(tagged.map((s) => s.wpa)).toEqual([1.2, 0.8, -0.3]);
        expect(tagged.map((s) => s.confidence)).toEqual([
            "high",
            "medium",
            "low",
        ]);
        expect(tagged.map((s) => s.displayConfidence)).toEqual([
            "medium",
            "medium",
            "low",
        ]);
        expect(tagged.map((s) => s.patchChanged)).toEqual([true, false, true]);
        // Input untouched.
        expect(stats[0]).not.toHaveProperty("patchChanged");
    });

    test("single tag and tooltip", () => {
        expect(patchTag({ id: 1, confidence: "medium" }, new Set([1]))).toEqual(
            { patchChanged: true, displayConfidence: "low" },
        );
        expect(patchChangedTooltip("26.24", "26.23")).toBe(
            "Stats changed in 26.24; WPA is from 26.23",
        );
    });
});
