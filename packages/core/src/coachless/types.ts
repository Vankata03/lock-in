// Wire types for the Coachless (coachless.gg) stats API.
// Coachless has no public API docs; shapes follow what its website sends,
// as also used by github.com/controlado/lol-autobuild.

export type CoachlessPatch = {
    label: string;
    major: number;
    patch: number;
    matchCount: number;
};

export type CoachlessPatchFilter = {
    major: number;
    patch: number;
    /** Extra previous patches merged in. Premium only; free accounts must send 0. */
    patchAdditions: number;
};

export type CoachlessCommonFilters = {
    patch: CoachlessPatchFilter;
    championIds: number[];
    /** Enemy champions to condition on. At most MAX_MATCHUP_CHAMPIONS. */
    matchupChampionIds?: number[];
    leagueTiers: number[];
    /** Omitted or empty means all regions. */
    regions?: number[];
    /** Same codes as DraftGap's Role: 0 top, 1 jungle, 2 middle, 3 bottom, 4 support. */
    role: number;
};

/**
 * One entity (item, rune, spell) with its WPA in percentage points, as Coachless
 * returns it: 1.04 means +1.04 points of win probability (magnitudes match the
 * coachless.gg site, checked 2026-12-07).
 */
export type CoachlessWpaStat = {
    id: number;
    wpa: number;
    occurrence: number;
};

export type CoachlessItemStatWire = {
    itemId: number;
    wpaOverall: number;
    occurrence: number;
};

export type CoachlessRuneStatWire = {
    rune: number;
    wpaOverall: number;
    occurrence: number;
};

export type CoachlessSpellStatWire = {
    summonerSpell: number;
    wpaOverall: number;
    occurrence: number;
};

export type CoachlessItemStatsRequest = {
    commonFilters: CoachlessCommonFilters;
    itemSlots?: number[];
    itemType: number;
    keystone: number | null;
    starterId: number | null;
    firstPurchaseId: number | null;
    firstLegendaryId: number | null;
    secondLegendaryId: number | null;
    loadFirstEpicPurchase: boolean;
    includeSupportItems: boolean;
};

export const MAX_MATCHUP_CHAMPIONS = 5;

export const CoachlessItemType = {
    Legendaries: 1,
    Boots: 2,
    Support: 3,
    Starter: 6,
} as const;

export const COACHLESS_TIER_PRESETS = {
    gold_plus: [3, 4, 5, 6, 7],
    platinum_plus: [4, 5, 6, 7],
    emerald_plus: [5, 6, 7],
    diamond_plus: [6, 7],
    master_plus: [7],
} as const;

export type CoachlessTierPreset = keyof typeof COACHLESS_TIER_PRESETS;

export const CoachlessPath = {
    patches: "/api/ChampionWinprob/GetPatches",
    itemStats: "/api/ChampionWinprob/GetGlobalItemStatistics",
    summonerSpellStats: "/api/ChampionWinprob/GetGlobalSummonerSpellStatistics",
    keystones: "/api/Rune/GetKeystoneData",
    secondaryTreePlaycount: "/api/Rune/GetSecondaryTreePlaycount",
    runesForKeystoneAndTree: "/api/Rune/GetRunesForKeystoneAndTree",
    shardsForKeystoneAndTree: "/api/Rune/GetShardsForKeystoneAndTree",
} as const;

/** Transport injected by the app (Tauri command in the desktop app). Body present = POST. */
export type CoachlessRequest = (
    path: string,
    body?: unknown,
) => Promise<unknown>;
