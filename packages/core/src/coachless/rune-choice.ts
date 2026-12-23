import { KEYSTONE_STYLE, RuneOverrides, chooseKeystone } from "./runes";
import { RankedWpa } from "./wpa";

/** What the player changed on one champion's rune page. */
export type RuneChoice = {
    /** The keystone the player clicked. Item stages are rated given it. */
    keystone?: number;
    /**
     * The keystone the overrides were made on. The runes only fit its tree,
     * so it stays even when new enemies make another keystone the best one.
     */
    pinnedKeystone?: number;
    overrides: RuneOverrides;
};

export const NO_RUNE_CHOICE: RuneChoice = { overrides: {} };

/**
 * The keystone of the page: the player's, else the best one. A player's
 * keystone without games against the current enemies gets an empty stat.
 */
export function keystoneForChoice(
    keystones: RankedWpa[],
    choice: RuneChoice,
): RankedWpa | undefined {
    const id = choice.keystone ?? choice.pinnedKeystone;
    const found = chooseKeystone(keystones, id);
    if (found || id === undefined || !(id in KEYSTONE_STYLE)) return found;
    return { id, wpa: 0, occurrence: 0, confidence: "low" };
}

/** Swaps runes on the page. No swaps left means no pinned keystone either. */
export function withOverrides(
    choice: RuneChoice,
    overrides: RuneOverrides,
    keystoneId: number | undefined,
): RuneChoice {
    return {
        keystone: choice.keystone,
        pinnedKeystone:
            Object.keys(overrides).length > 0 ? keystoneId : undefined,
        overrides,
    };
}

/**
 * Sets or clears the clicked keystone. The swapped runes are kept only when
 * the page's keystone stays the same.
 */
export function withKeystone(
    choice: RuneChoice,
    keystone: number | undefined,
    keystones: RankedWpa[],
): RuneChoice {
    const next: RuneChoice = { keystone, overrides: {} };
    const before = keystoneForChoice(keystones, choice)?.id;
    return keystoneForChoice(keystones, next)?.id === before
        ? { ...choice, keystone }
        : next;
}
