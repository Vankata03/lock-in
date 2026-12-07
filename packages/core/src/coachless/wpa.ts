import { Role } from "../models/Role";
import {
    COACHLESS_TIER_PRESETS,
    CoachlessCommonFilters,
    CoachlessItemStatWire,
    CoachlessItemStatsRequest,
    CoachlessItemType,
    CoachlessPatch,
    CoachlessPatchFilter,
    CoachlessPath,
    CoachlessRequest,
    CoachlessRuneStatWire,
    CoachlessSpellStatWire,
    CoachlessTierPreset,
    CoachlessWpaStat,
    MAX_MATCHUP_CHAMPIONS,
} from "./types";

export type Confidence = "low" | "medium" | "high";

/**
 * Sample-size bands. The standard error of a win rate is about 0.5/sqrt(n):
 * n=300 gives ±2.9 points, n=1500 gives ±1.3 points. WPA values are usually
 * a few points at most, so below 300 the sign itself is unreliable.
 */
export const CONFIDENCE_THRESHOLDS = { medium: 300, high: 1500 } as const;

export function confidenceOf(occurrence: number): Confidence {
    if (occurrence >= CONFIDENCE_THRESHOLDS.high) return "high";
    if (occurrence >= CONFIDENCE_THRESHOLDS.medium) return "medium";
    return "low";
}

export type RankedWpa = CoachlessWpaStat & { confidence: Confidence };

/** Highest WPA first. Entries below `minOccurrence` are dropped, not just flagged. */
export function rankByWpa(
    stats: CoachlessWpaStat[],
    minOccurrence = 30,
): RankedWpa[] {
    return stats
        .filter((s) => s.occurrence >= minOccurrence)
        .map((s) => ({ ...s, confidence: confidenceOf(s.occurrence) }))
        .sort((a, b) => b.wpa - a.wpa);
}

/**
 * Rows with medium or high confidence first, low-confidence rows after them.
 * Order inside each group is kept. Stops tiny-sample outliers from pushing
 * reliable options out of view.
 */
export function reliableFirst<T extends { confidence: Confidence }>(
    list: T[],
): T[] {
    return [
        ...list.filter((s) => s.confidence !== "low"),
        ...list.filter((s) => s.confidence === "low"),
    ];
}

export type SelectedPatch = {
    filter: CoachlessPatchFilter;
    label: string;
    /** True when the newest patch was skipped because the account is not Premium. */
    previousPatch: boolean;
};

/**
 * Coachless lists patches oldest first. Free accounts are refused the newest
 * patch, so they get the one before it, with no extra patches merged.
 */
export function selectPatch(
    patches: CoachlessPatch[],
    subscribed: boolean,
): SelectedPatch | undefined {
    if (patches.length === 0) return undefined;
    const index =
        !subscribed && patches.length > 1
            ? patches.length - 2
            : patches.length - 1;
    const p = patches[index]!;
    return {
        filter: { major: p.major, patch: p.patch, patchAdditions: 0 },
        label: p.label,
        previousPatch: index !== patches.length - 1,
    };
}

export type FilterInput = {
    patch: CoachlessPatchFilter;
    championId: number;
    role: Role;
    enemyChampionIds?: number[];
    tierPreset?: CoachlessTierPreset;
};

export function buildCommonFilters(input: FilterInput): CoachlessCommonFilters {
    const enemies = [...new Set(input.enemyChampionIds ?? [])].slice(
        0,
        MAX_MATCHUP_CHAMPIONS,
    );
    return {
        patch: input.patch,
        championIds: [input.championId],
        ...(enemies.length > 0 ? { matchupChampionIds: enemies } : {}),
        leagueTiers: [
            ...COACHLESS_TIER_PRESETS[input.tierPreset ?? "emerald_plus"],
        ],
        role: input.role,
    };
}

export type ItemStage =
    "starter" | "first" | "second" | "boots" | "third" | "late";

const ITEM_STAGES: {
    stage: ItemStage;
    itemType: number;
    itemSlots?: number[];
    includeSupportItems?: boolean;
}[] = [
    { stage: "starter", itemType: CoachlessItemType.Starter },
    {
        stage: "first",
        itemType: CoachlessItemType.Legendaries,
        itemSlots: [1],
        includeSupportItems: true,
    },
    {
        stage: "second",
        itemType: CoachlessItemType.Legendaries,
        itemSlots: [2],
    },
    { stage: "boots", itemType: CoachlessItemType.Boots },
    { stage: "third", itemType: CoachlessItemType.Legendaries, itemSlots: [3] },
    {
        stage: "late",
        itemType: CoachlessItemType.Legendaries,
        itemSlots: [4, 5, 6],
    },
];

function itemRequest(
    filters: CoachlessCommonFilters,
    spec: (typeof ITEM_STAGES)[number],
    role: Role,
): CoachlessItemStatsRequest {
    // Support players' first item is the support item line.
    const itemType =
        spec.stage === "first" && role === Role.Support
            ? CoachlessItemType.Support
            : spec.itemType;
    return {
        commonFilters: filters,
        ...(spec.itemSlots ? { itemSlots: spec.itemSlots } : {}),
        itemType,
        keystone: null,
        starterId: null,
        firstPurchaseId: null,
        firstLegendaryId: null,
        secondLegendaryId: null,
        loadFirstEpicPurchase: false,
        includeSupportItems: spec.includeSupportItems ?? false,
    };
}

export function fromItemWire(
    stats: CoachlessItemStatWire[],
): CoachlessWpaStat[] {
    return stats.map((s) => ({
        id: s.itemId,
        wpa: s.wpaOverall,
        occurrence: s.occurrence,
    }));
}

export function fromSpellWire(
    stats: CoachlessSpellStatWire[],
): CoachlessWpaStat[] {
    return stats.map((s) => ({
        id: s.summonerSpell,
        wpa: s.wpaOverall,
        occurrence: s.occurrence,
    }));
}

export function fromRuneWire(
    stats: CoachlessRuneStatWire[],
): CoachlessWpaStat[] {
    return stats.map((s) => ({
        id: s.rune,
        wpa: s.wpaOverall,
        occurrence: s.occurrence,
    }));
}

export type ItemWpaByStage = Record<ItemStage, RankedWpa[]>;

export type BuildWpa = {
    patch: SelectedPatch;
    items: ItemWpaByStage;
    keystones: RankedWpa[];
    summonerSpells: RankedWpa[];
};

/**
 * Fetches item WPA for every build stage plus keystone and summoner spell WPA,
 * for one champion in one role, conditioned on the enemy champions known so far.
 * Eight requests; callers should cache the result per patch and input.
 */
export async function fetchBuildWpa(
    request: CoachlessRequest,
    input: Omit<FilterInput, "patch"> & { subscribed: boolean },
): Promise<BuildWpa | undefined> {
    const patches = (await request(CoachlessPath.patches)) as CoachlessPatch[];
    const patch = selectPatch(patches, input.subscribed);
    if (!patch) return undefined;

    const filters = buildCommonFilters({ ...input, patch: patch.filter });

    const [keystoneWire, spellWire, ...stageWire] = await Promise.all([
        request(CoachlessPath.keystones, { commonFilters: filters }) as Promise<
            CoachlessRuneStatWire[]
        >,
        request(CoachlessPath.summonerSpellStats, {
            commonFilters: filters,
            pairedSpell: null,
        }) as Promise<CoachlessSpellStatWire[]>,
        ...ITEM_STAGES.map(
            (spec) =>
                request(
                    CoachlessPath.itemStats,
                    itemRequest(filters, spec, input.role),
                ) as Promise<CoachlessItemStatWire[]>,
        ),
    ]);

    const items = {} as ItemWpaByStage;
    ITEM_STAGES.forEach((spec, i) => {
        items[spec.stage] = rankByWpa(fromItemWire(stageWire[i] ?? []));
    });

    return {
        patch,
        items,
        keystones: rankByWpa(fromRuneWire(keystoneWire ?? [])),
        summonerSpells: rankByWpa(fromSpellWire(spellWire ?? [])),
    };
}
