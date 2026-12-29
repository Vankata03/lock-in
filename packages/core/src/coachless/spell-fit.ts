// Spell Fit: whether Cleanse and Exhaust suit the enemy team. Coachless's
// spell WPA is an average over all games and the best spells are often less
// than half a point apart, so the enemy team can break the tie. A spell that
// does not suit it is skipped; WPA numbers never change.
import { Role } from "../models/Role";
import { type ChampionThreat, championThreat } from "./champion-threats";

export const CLEANSE = 1;
export const EXHAUST = 3;

/** With at most this many strong cleansable champions, Cleanse is skipped. */
export const MAX_STRONG_CC_TO_SKIP = 1;
/** From this many all-in damage threats, Exhaust suits the enemy team. */
export const MANY_ALL_IN = 3;
/** With more all-in damage threats than this, Exhaust is never skipped. */
export const MAX_ALL_IN_TO_SKIP = 1;
/** Ranged damage from this many enemies counts as "most of the team". */
export const MOST_OF_TEAM = 3;

export type SpellFit = {
    spellId: number;
    /** skip: not recommended; good: suits this team; info: too early to tell. */
    verdict: "skip" | "good" | "info";
    reason: string;
};

const enemies = (n: number) => `${n} ${n === 1 ? "enemy" : "enemies"}`;

/**
 * Notes on Cleanse and Exhaust against the enemy team, by role. Only for the
 * Player as ADC. Nothing is skipped until all five enemies are known and
 * listed.
 */
export function spellFits(
    role: Role,
    enemyTeam: ReadonlyMap<Role, string>,
): SpellFit[] {
    if (role !== Role.Bottom || enemyTeam.size === 0) return [];
    const threats = new Map<Role, ChampionThreat>();
    for (const [enemyRole, key] of enemyTeam) {
        const threat = championThreat(key);
        if (threat) threats.set(enemyRole, threat);
    }
    if (threats.size === 0) return [];
    const all = [...threats.values()];
    const complete = threats.size === 5;
    const fits: SpellFit[] = [];

    const strong = all.filter((t) => t.cc === "strong").length;
    fits.push({
        spellId: CLEANSE,
        verdict: !complete
            ? "info"
            : strong <= MAX_STRONG_CC_TO_SKIP
              ? "skip"
              : "good",
        reason: complete
            ? `${strong === 0 ? "no enemy has" : `${strong} of 5 enemies ${strong === 1 ? "has" : "have"}`} strong crowd control that Cleanse removes`
            : `${strong} of ${enemies(threats.size)} so far ${strong === 1 ? "has" : "have"} strong crowd control that Cleanse removes`,
    });

    const allIn = all.filter((t) => t.damage === "all-in").length;
    const ranged = all.filter((t) => t.damage === "ranged").length;
    const rangedLane =
        threats.get(Role.Bottom)?.damage === "ranged" &&
        threats.get(Role.Support)?.damage === "ranged";
    if (allIn >= MANY_ALL_IN)
        fits.push({
            spellId: EXHAUST,
            verdict: "good",
            reason: `${enemies(allIn)} kill with an all-in, which Exhaust weakens`,
        });
    else if (
        complete &&
        allIn <= MAX_ALL_IN_TO_SKIP &&
        (rangedLane || ranged >= MOST_OF_TEAM)
    )
        fits.push({
            spellId: EXHAUST,
            verdict: "skip",
            reason: rangedLane
                ? "the enemy ADC and support both deal their damage from range"
                : `${enemies(ranged)} deal their damage from range`,
        });
    return fits;
}

/** The spells `spellFits` rules out. */
export function skippedSpells(fits: SpellFit[]) {
    return new Set(
        fits.filter((f) => f.verdict === "skip").map((f) => f.spellId),
    );
}
