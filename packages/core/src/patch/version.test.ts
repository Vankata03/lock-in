import { describe, expect, test } from "bun:test";
import {
    ddragonVersionFor,
    displayPatch,
    gamePatchFromLabel,
    gamePatchOf,
    patchesDiffer,
} from "./version";
import { VERSIONS } from "./fixtures/ddragon";

describe("patch versions", () => {
    test("game version to game patch", () => {
        expect(gamePatchOf("16.24.123.4567")).toBe("16.24");
        expect(gamePatchOf('"16.24.123.4567"')).toBe("16.24");
        expect(gamePatchOf("16.3.1")).toBe("16.3");
        expect(gamePatchOf("")).toBeNull();
        expect(gamePatchOf(null)).toBeNull();
        expect(gamePatchOf("garbage")).toBeNull();
    });

    test("display label to game patch and back", () => {
        expect(gamePatchFromLabel("26.23")).toBe("16.23");
        expect(gamePatchFromLabel("16.23")).toBe("16.23");
        expect(gamePatchFromLabel("25.S1.1")).toBeNull();
        expect(displayPatch("16.24")).toBe("26.24");
        expect(displayPatch("26.24")).toBe("26.24");
    });

    test("maps a game patch to the Data Dragon version", () => {
        expect(ddragonVersionFor(VERSIONS, "16.23")).toBe("16.23.1");
        expect(ddragonVersionFor(VERSIONS, "16.2")).toBeNull();
        // Patch day: Data Dragon has not published the live patch yet.
        expect(ddragonVersionFor(VERSIONS, "16.25")).toBeNull();
        // Newest first: the first match wins.
        expect(ddragonVersionFor(["16.23.2", "16.23.1"], "16.23")).toBe(
            "16.23.2",
        );
    });

    test("patchesDiffer needs both patches", () => {
        expect(patchesDiffer("16.23", "16.24")).toBe(true);
        expect(patchesDiffer("16.24", "16.24")).toBe(false);
        expect(patchesDiffer(null, "16.24")).toBe(false);
    });
});
