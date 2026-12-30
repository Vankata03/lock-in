// Enemy fit: which items suit the enemy team. Coachless's matchup filter is
// Premium only, so on a free account this is how Build Advice adapts to the
// enemy. It never changes a WPA number or the order; it only labels items.

export type EnemyProfile = {
    /** Share of the enemy team's damage that is physical, 0..1. */
    physicalShare: number;
    /** Share of the enemy team's damage that is magic, 0..1. */
    magicShare: number;
    /** Share of the enemy team's damage that is true damage, 0..1. */
    trueShare: number;
    /** Enemy champions whose primary Data Dragon class is Tank. */
    tanks: number;
    /** Enemy champions known so far. */
    known: number;
};

export type ItemTraits = {
    armor: boolean;
    magicResist: boolean;
    /** Percentage penetration. Lethality does little against high armor. */
    armorPen: boolean;
    /** Percentage penetration, not a flat amount. */
    magicPen: boolean;
    antiHeal: boolean;
};

export type FitBadge = "vs AD" | "vs AP" | "vs tanks";

/** A team counts as AD- or AP-heavy when that damage type is at least this share. */
export const HEAVY_DAMAGE_SHARE = 0.6;
/** Penetration is flagged once the enemy has at least this many tanks. */
export const MANY_TANKS = 2;

export function enemyProfile(
    damage: { physical: number; magic: number; true: number },
    enemyChampionTags: string[][],
): EnemyProfile {
    const total = damage.physical + damage.magic + damage.true;
    return {
        physicalShare: total > 0 ? damage.physical / total : 0,
        magicShare: total > 0 ? damage.magic / total : 0,
        trueShare: total > 0 ? damage.true / total : 0,
        tanks: enemyChampionTags.filter((tags) => tags[0] === "Tank").length,
        known: enemyChampionTags.length,
    };
}

/** Reads traits from a Data Dragon item entry (`tags` and `description`). */
export function itemTraitsFromDdragon(item: {
    tags?: string[];
    description?: string;
}): ItemTraits {
    const tags = item.tags ?? [];
    const text = (item.description ?? "").replace(/<[^>]+>/g, "");
    return {
        armor: tags.includes("Armor"),
        magicResist: tags.includes("SpellBlock"),
        armorPen:
            tags.includes("ArmorPenetration") && !/\d\s*Lethality/.test(text),
        magicPen:
            tags.includes("MagicPenetration") &&
            !/\d\s*Magic Penetration/.test(text),
        antiHeal: /Grievous Wounds/i.test(text),
    };
}

export function fitBadges(
    traits: ItemTraits,
    profile: EnemyProfile,
): FitBadge[] {
    if (profile.known === 0) return [];
    const badges: FitBadge[] = [];
    if (traits.armor && profile.physicalShare >= HEAVY_DAMAGE_SHARE)
        badges.push("vs AD");
    if (traits.magicResist && profile.magicShare >= HEAVY_DAMAGE_SHARE)
        badges.push("vs AP");
    if ((traits.armorPen || traits.magicPen) && profile.tanks >= MANY_TANKS)
        badges.push("vs tanks");
    return badges;
}
