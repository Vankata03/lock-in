import { expect, test } from "bun:test";
import {
    NO_RUNE_CHOICE,
    keystoneForChoice,
    withKeystone,
    withOverrides,
} from "./rune-choice";
import { RankedWpa } from "./wpa";

const r = (id: number, wpa: number): RankedWpa => ({
    id,
    wpa,
    occurrence: 5000,
    confidence: "high",
});
const before = [r(8008, 0.6), r(8021, 0.2)];
/** The same champion after an enemy pick changed which keystone is best. */
const after = [r(8008, 0.1), r(8021, 0.9)];

test("without a choice the best keystone is used", () => {
    expect(keystoneForChoice(before, NO_RUNE_CHOICE)?.id).toBe(8008);
    expect(keystoneForChoice(after, NO_RUNE_CHOICE)?.id).toBe(8021);
});

test("swapped runes keep their keystone when the best one changes", () => {
    const choice = withOverrides(NO_RUNE_CHOICE, { primary1: 9111 }, 8008);
    expect(keystoneForChoice(after, choice)?.id).toBe(8008);
    expect(keystoneForChoice(after, withOverrides(choice, {}, 8008))?.id).toBe(
        8021,
    );
});

test("a chosen keystone with no games in the matchup is still used", () => {
    const choice = withKeystone(NO_RUNE_CHOICE, 8005, before);
    expect(keystoneForChoice(after, choice)).toMatchObject({
        id: 8005,
        occurrence: 0,
    });
});

test("another keystone drops the swaps, the same one keeps them", () => {
    const choice = withOverrides(NO_RUNE_CHOICE, { primary1: 9111 }, 8008);
    expect(withKeystone(choice, 8008, before).overrides).toEqual({
        primary1: 9111,
    });
    expect(withKeystone(choice, 8021, before)).toEqual({
        keystone: 8021,
        overrides: {},
    });
});
