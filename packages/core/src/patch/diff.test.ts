import { describe, expect, test } from "bun:test";
import {
    buildPatchDiff,
    championIdsByKey,
    championSpellsChanged,
    championsToSpellCheck,
    diffChampionStats,
    diffItems,
    diffRunes,
    patchDiffKey,
    withSpellCheck,
} from "./diff";
import {
    CHAMPIONS_NEW,
    CHAMPIONS_OLD,
    ITEMS_NEW,
    ITEMS_OLD,
    RUNES_NEW,
    RUNES_OLD,
    caitlynDetail,
} from "./fixtures/ddragon";

describe("Patch-Changed diff", () => {
    test("items: gold, stats and description changes; whitespace and new items ignored", () => {
        expect(diffItems(ITEMS_OLD, ITEMS_NEW)).toEqual([3006, 3031, 6672]);
        expect(diffItems(ITEMS_OLD, ITEMS_OLD)).toEqual([]);
    });

    test("runes: long description changes only", () => {
        expect(diffRunes(RUNES_OLD, RUNES_NEW)).toEqual([8008]);
    });

    test("champions: base stats, key order ignored, new champions skipped", () => {
        expect(diffChampionStats(CHAMPIONS_OLD, CHAMPIONS_NEW)).toEqual([
            "222",
        ]);
        expect(championIdsByKey(CHAMPIONS_NEW)["51"]).toBe("Caitlyn");
    });

    test("champion abilities: cooldown or tooltip changes", () => {
        const base = caitlynDetail([10, 9, 8, 7, 6]);
        expect(
            championSpellsChanged(base, caitlynDetail([10, 9, 8, 7, 6])),
        ).toBe(false);
        expect(
            championSpellsChanged(base, caitlynDetail([9, 8, 7, 6, 5])),
        ).toBe(true);
        expect(
            championSpellsChanged(
                base,
                caitlynDetail([10, 9, 8, 7, 6], "Fires a stronger peacemaker"),
            ),
        ).toBe(true);
    });

    test("builds a diff and adds ability checks lazily", () => {
        const diff = buildPatchDiff({
            from: "16.23.1",
            to: "16.24.1",
            items: [ITEMS_OLD, ITEMS_NEW],
            runes: [RUNES_OLD, RUNES_NEW],
            champions: [CHAMPIONS_OLD, CHAMPIONS_NEW],
        });
        expect(diff.champions).toEqual(["222"]);
        expect(championsToSpellCheck(diff, ["51", "222", "51", ""])).toEqual([
            "51",
            "222",
        ]);

        const checked = withSpellCheck(
            withSpellCheck(diff, "51", true),
            "222",
            false,
        );
        expect(checked.champions).toEqual(["222", "51"]);
        expect(checked.spellsChecked).toEqual(["51", "222"]);
        expect(championsToSpellCheck(checked, ["51", "22"])).toEqual(["22"]);
        // Checking again changes nothing.
        expect(withSpellCheck(checked, "51", false)).toBe(checked);
        // Survives a JSON round trip (IndexedDB / local store).
        expect(JSON.parse(JSON.stringify(checked))).toEqual(checked);
        expect(patchDiffKey(diff.from, diff.to)).toBe(
            "patch-diff/16.23.1-16.24.1",
        );
    });
});
