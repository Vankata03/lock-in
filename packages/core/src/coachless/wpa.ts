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
 * Sample-size bands. The standard error of a win rate is about 0.5/sqrt(n),
 * so the 95% margin is about ±1/sqrt(n) points: n=1000 gives ±3.1, n=5000
 * gives ±1.4, n=20000 gives ±0.7. Most WPA values are within ±1.5 points, so
 * below 1000 games even the sign is a guess.
 */
export const CONFIDENCE_THRESHOLDS = { medium: 1000, high: 5000 } as const;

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
    | "starter"
    | "first"
    | "second"
    | "boots"
    | "third"
    | "late";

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

/**
 * Choices the player has made so far, earliest first. Later item stages are
 * rated given these choices, the way the Coachless site does.
 */
export type BuildPath = {
    keystone?: number;
    starter?: number;
    first?: number;
    second?: number;
};

export type PathKey = keyof BuildPath;

const ITEM_PATH_ORDER: PathKey[] = ["starter", "first", "second"];

/**
 * Picks (or un-picks, when already chosen) one step of the build path.
 * Changing an item step clears the item steps after it, since those were
 * rated given the old choice. The keystone never clears item steps.
 */
export function selectInPath(
    path: BuildPath,
    key: PathKey,
    id: number,
): BuildPath {
    const next: BuildPath = { ...path };
    if (path[key] === id) delete next[key];
    else next[key] = id;
    const i = ITEM_PATH_ORDER.indexOf(key);
    if (i !== -1) {
        for (const later of ITEM_PATH_ORDER.slice(i + 1)) delete next[later];
    }
    return next;
}

export type StageConditions = {
    keystone: number | null;
    starterId: number | null;
    firstLegendaryId: number | null;
    secondLegendaryId: number | null;
};

/**
 * Which earlier choices a stage is conditioned on. A stage never depends on
 * itself or on anything chosen after it; boots depend on the 1st item only.
 */
export function stageConditions(
    stage: ItemStage,
    path: BuildPath,
): StageConditions {
    const after = (s: ItemStage) =>
        ITEM_STAGE_ORDER.indexOf(stage) > ITEM_STAGE_ORDER.indexOf(s);
    return {
        keystone: path.keystone ?? null,
        starterId: after("starter") ? (path.starter ?? null) : null,
        firstLegendaryId: after("first") ? (path.first ?? null) : null,
        secondLegendaryId:
            after("second") && stage !== "boots" ? (path.second ?? null) : null,
    };
}

/** Order used for conditioning. Boots sit after the 1st item. */
const ITEM_STAGE_ORDER: ItemStage[] = [
    "starter",
    "first",
    "boots",
    "second",
    "third",
    "late",
];

function itemRequest(
    filters: CoachlessCommonFilters,
    spec: (typeof ITEM_STAGES)[number],
    role: Role,
    conditions: StageConditions,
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
        ...conditions,
        firstPurchaseId: null,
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

/** Picks the patch to use: the previous one on free accounts. */
export async function fetchPatch(
    request: CoachlessRequest,
    subscribed: boolean,
): Promise<SelectedPatch | undefined> {
    const patches = (await request(CoachlessPath.patches)) as CoachlessPatch[];
    return selectPatch(patches, subscribed);
}

/** Keystone and summoner spell WPA for one champion and role. */
export async function fetchRunesAndSpells(
    request: CoachlessRequest,
    input: FilterInput,
): Promise<Pick<BuildWpa, "keystones" | "summonerSpells">> {
    const filters = buildCommonFilters(input);
    const [keystoneWire, spellWire] = await Promise.all([
        request(CoachlessPath.keystones, { commonFilters: filters }) as Promise<
            CoachlessRuneStatWire[]
        >,
        request(CoachlessPath.summonerSpellStats, {
            commonFilters: filters,
            pairedSpell: null,
        }) as Promise<CoachlessSpellStatWire[]>,
    ]);
    return {
        keystones: rankByWpa(fromRuneWire(keystoneWire ?? [])),
        summonerSpells: rankByWpa(fromSpellWire(spellWire ?? [])),
    };
}

/** Item WPA for one build stage, given the earlier choices in `path`. */
export async function fetchStageItems(
    request: CoachlessRequest,
    input: FilterInput & { stage: ItemStage; path: BuildPath },
): Promise<RankedWpa[]> {
    const spec = ITEM_STAGES.find((s) => s.stage === input.stage)!;
    const wire = (await request(
        CoachlessPath.itemStats,
        itemRequest(
            buildCommonFilters(input),
            spec,
            input.role,
            stageConditions(input.stage, input.path),
        ),
    )) as CoachlessItemStatWire[];
    return rankByWpa(fromItemWire(wire ?? []));
}

export const ITEM_STAGES_IN_ORDER: ItemStage[] = ITEM_STAGES.map(
    (s) => s.stage,
);

/**
 * Fetches item WPA for every build stage plus keystone and summoner spell WPA,
 * for one champion in one role. Eight requests after the patch list.
 */
export async function fetchBuildWpa(
    request: CoachlessRequest,
    input: Omit<FilterInput, "patch"> & {
        subscribed: boolean;
        path?: BuildPath;
    },
): Promise<BuildWpa | undefined> {
    const patch = await fetchPatch(request, input.subscribed);
    if (!patch) return undefined;
    const filterInput = { ...input, patch: patch.filter };

    const [runesAndSpells, ...stageItems] = await Promise.all([
        fetchRunesAndSpells(request, filterInput),
        ...ITEM_STAGES.map((spec) =>
            fetchStageItems(request, {
                ...filterInput,
                stage: spec.stage,
                path: input.path ?? {},
            }),
        ),
    ]);

    const items = {} as ItemWpaByStage;
    ITEM_STAGES.forEach((spec, i) => {
        items[spec.stage] = stageItems[i] ?? [];
    });

    return { patch, items, ...runesAndSpells };
}
