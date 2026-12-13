import { createRoot, createSignal } from "solid-js";
import { Role } from "@lockin/core/src/models/Role";
import {
    CoachlessTierPreset,
    COACHLESS_TIER_PRESETS,
} from "@lockin/core/src/coachless/types";
import {
    BuildPath,
    ITEM_STAGES_IN_ORDER,
    ItemStage,
    SelectedPatch,
    fetchPatch,
    fetchRunesAndSpells,
    fetchStageItems,
    stageConditions,
} from "@lockin/core/src/coachless/wpa";
import { QueryClient } from "@tanstack/solid-query";
import { RankedWpa } from "@lockin/core/src/coachless/wpa";
import { fetchRuneTrees } from "@lockin/core/src/coachless/runes";
import { coachlessRequest } from "./coachless-api";
import { STORAGE_KEYS } from "../utils/storage-keys";

const TIER_STORAGE_KEY = STORAGE_KEYS.coachlessTier;

/*
 * The rank bracket is not picked from the Player's solo-queue tier
 * (`lol-ranked/v1/current-ranked-stats`). The Player is around Platinum 2,
 * and no source we use is confirmed to serve a bracket that fits: Coachless
 * data is assumed Emerald+ on the free tier (Platinum+ and Gold+ are in
 * COACHLESS_TIER_PRESETS, but whether a free account may request them is
 * not verified), and DraftGap's datasets are Emerald+ only. Emerald+ stays
 * the default; the Rank selector in the Builds view remains a manual choice.
 */
function readTier(): CoachlessTierPreset {
    try {
        const v = localStorage.getItem(TIER_STORAGE_KEY);
        if (v && v in COACHLESS_TIER_PRESETS) return v as CoachlessTierPreset;
    } catch {
        // storage unavailable; use the default
    }
    return "emerald_plus";
}

function createTierState() {
    const [tier, setTier] = createSignal<CoachlessTierPreset>(readTier());
    return { tier, setTier };
}

const tierState = createRoot(createTierState);

/** Rank bracket for Coachless data, shared by the panel and lock-in prefetch. Remembered per machine. */
export const coachlessTier = tierState.tier;

export function setCoachlessTier(tier: CoachlessTierPreset) {
    tierState.setTier(tier);
    try {
        localStorage.setItem(TIER_STORAGE_KEY, tier);
    } catch {
        // not persisted; fine for this session
    }
}

export type WpaQueryInput = {
    championKey: string;
    role: Role;
    /** Enemy champion keys to filter on. Must be empty on free accounts (403 otherwise). */
    matchupIds: number[];
    tierPreset: CoachlessTierPreset;
};

// Coachless data changes once a patch; fetch each input once per session.
const CACHE_FOREVER = {
    staleTime: Infinity,
    gcTime: Infinity,
    refetchOnWindowFocus: false,
    retry: 0,
} as const;

/**
 * The patch comes back from disk instantly and is re-checked in the
 * background, so a new Coachless patch is picked up without a restart.
 */
export function patchQueryOptions(subscribed: boolean) {
    return {
        queryKey: ["coachless-patch", subscribed] as const,
        queryFn: () => fetchPatch(coachlessRequest, subscribed),
        ...CACHE_FOREVER,
        staleTime: 60 * 60 * 1000,
    };
}

function filterInput(input: WpaQueryInput, patch: SelectedPatch) {
    return {
        championId: Number(input.championKey),
        role: input.role,
        enemyChampionIds: input.matchupIds,
        tierPreset: input.tierPreset,
        patch: patch.filter,
    };
}

function baseKey(input: WpaQueryInput, patch: SelectedPatch) {
    return [
        input.championKey,
        input.role,
        input.matchupIds,
        input.tierPreset,
        patch.label,
    ] as const;
}

export function runesAndSpellsQueryOptions(
    input: WpaQueryInput,
    patch: SelectedPatch,
) {
    return {
        queryKey: ["coachless-runes-spells", ...baseKey(input, patch)] as const,
        queryFn: () =>
            fetchRunesAndSpells(coachlessRequest, filterInput(input, patch)),
        ...CACHE_FOREVER,
    };
}

/**
 * One stage's items. The key holds only the choices this stage depends on,
 * so picking a 2nd item does not refetch the starter or 1st item cards.
 */
export function stageItemsQueryOptions(
    input: WpaQueryInput,
    patch: SelectedPatch,
    stage: ItemStage,
    path: BuildPath,
) {
    const conditions = stageConditions(stage, path);
    return {
        queryKey: [
            "coachless-stage",
            stage,
            ...baseKey(input, patch),
            conditions,
        ] as const,
        queryFn: () =>
            fetchStageItems(coachlessRequest, {
                ...filterInput(input, patch),
                stage,
                path,
            }),
        ...CACHE_FOREVER,
    };
}

/** Every rune and shard WPA for one keystone; the page is derived from it. */
export function runeTreesQueryOptions(
    input: WpaQueryInput,
    patch: SelectedPatch,
    keystone: RankedWpa | undefined,
) {
    return {
        queryKey: [
            "coachless-rune-trees",
            ...baseKey(input, patch),
            keystone?.id,
        ] as const,
        queryFn: () =>
            fetchRuneTrees(coachlessRequest, {
                ...filterInput(input, patch),
                keystone: keystone!,
            }),
        ...CACHE_FOREVER,
    };
}

/** Warms the cache for a champion with no build path chosen (used while hovering in champ select). */
export async function prefetchBuildWpa(
    queryClient: QueryClient,
    input: WpaQueryInput,
    subscribed: boolean,
) {
    const patch = await queryClient.fetchQuery(patchQueryOptions(subscribed));
    if (!patch) return;
    await Promise.all([
        queryClient.prefetchQuery(runesAndSpellsQueryOptions(input, patch)),
        ...ITEM_STAGES_IN_ORDER.map((stage) =>
            queryClient.prefetchQuery(
                stageItemsQueryOptions(input, patch, stage, {}),
            ),
        ),
    ]);
}

/**
 * True when every query `prefetchBuildWpa` would fill for this input is
 * already in the cache with data. Used to skip pre-warm fetches.
 */
export function isBuildWpaCached(
    queryClient: QueryClient,
    input: WpaQueryInput,
    patch: SelectedPatch,
) {
    const has = (queryKey: readonly unknown[]) =>
        queryClient.getQueryData(queryKey) !== undefined;
    return (
        has(runesAndSpellsQueryOptions(input, patch).queryKey) &&
        ITEM_STAGES_IN_ORDER.every((stage) =>
            has(stageItemsQueryOptions(input, patch, stage, {}).queryKey),
        )
    );
}
