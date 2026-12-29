// A team's one clear weak spot, for the game plan. Only extremes count: most
// teams have none. It describes the team and never changes the win chance.
import type { ChampionDamageProfile } from "../models/dataset/ChampionDamageProfile";

/** Riot's own champion ratings, 0 to 3, as shown in the League client. */
export type ChampionTraits = {
    durability: number;
    crowdControl: number;
};

export type WeakSpot =
    | { kind: "damage"; type: "physical" | "magic"; share: number }
    | { kind: "control" }
    | { kind: "frontline" };

/*
 * Limits from 2,500 random drafts weighted by how often champions are played
 * (30-day dataset, patch 16.24). Share of teams past each limit: physical 6%,
 * magic 3%, crowd control 7%, durability 4%.
 */
const ONE_SIDED_DAMAGE = 0.7;
const LOW_CONTROL = 7;
const LOW_DURABILITY = 5;

/**
 * Reads the ratings from a CommunityDragon champion file
 * (`v1/champions/{id}.json`). Null when it has none.
 */
export function championTraits(file: unknown): ChampionTraits | null {
    const info = (file as { playstyleInfo?: Partial<ChampionTraits> } | null)
        ?.playstyleInfo;
    if (
        typeof info?.durability !== "number" ||
        typeof info.crowdControl !== "number"
    )
        return null;
    return { durability: info.durability, crowdControl: info.crowdControl };
}

/**
 * The first weak spot that applies: one-sided damage (measured in games),
 * then little crowd control, then no frontline. `traits` holds one entry per
 * champion; ratings are used only for a full team with all five known.
 */
export function findWeakSpot(
    damage: ChampionDamageProfile,
    traits: (ChampionTraits | null)[],
): WeakSpot | undefined {
    if (traits.length < 5) return undefined;
    const total = damage.physical + damage.magic + damage.true;
    for (const type of ["physical", "magic"] as const) {
        const share = total > 0 ? damage[type] / total : 0;
        if (share >= ONE_SIDED_DAMAGE) return { kind: "damage", type, share };
    }
    const known = traits.filter((t): t is ChampionTraits => t !== null);
    if (known.length < traits.length) return undefined;
    const sum = (key: keyof ChampionTraits) =>
        known.reduce((acc, t) => acc + t[key], 0);
    if (sum("crowdControl") <= LOW_CONTROL) return { kind: "control" };
    if (sum("durability") <= LOW_DURABILITY) return { kind: "frontline" };
    return undefined;
}
