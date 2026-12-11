// Turns ranked WPA into things the League client can apply:
// a summoner spell pair and an item set. Pure; the app does the writing.

import { Role } from "../models/Role";
import { ItemStage, ItemWpaByStage, RankedWpa } from "./wpa";
import { pickBest } from "./runes";

export const FLASH = 4;
export const SMITE = 11;

function reliable(stats: RankedWpa[]) {
    return stats.filter((s) => s.confidence !== "low");
}

/**
 * Picks two summoner spells by WPA, reliable samples only.
 * With `keepFlash`, Flash stays and the best other spell joins it, and Flash
 * stays on the key the player already has it on.
 * Smite is only considered for junglers.
 * Returns undefined when there is not enough reliable data.
 */
export function chooseSummonerSpells(
    stats: RankedWpa[],
    opts: { role: Role; keepFlash: boolean; current: [number, number] },
): [number, number] | undefined {
    const candidates = reliable(stats)
        .filter((s) => opts.role === Role.Jungle || s.id !== SMITE)
        .sort((a, b) => b.wpa - a.wpa)
        .map((s) => s.id);

    if (opts.keepFlash) {
        const other = candidates.find((id) => id !== FLASH);
        if (other === undefined) return undefined;
        return orderSpellsKeepingFlash([FLASH, other], opts.current);
    }

    const [first, second] = candidates;
    if (first === undefined || second === undefined) return undefined;
    return orderSpellsKeepingFlash([first, second], opts.current);
}

/**
 * Keeps Flash on the key the Player already has it on (`spell1Id` is D,
 * `spell2Id` is F); the other spell goes on the other key. Flash goes on D
 * when the Player has no Flash yet. A pair without Flash is unchanged.
 */
export function orderSpellsKeepingFlash(
    pair: [number, number],
    current: [number, number],
): [number, number] {
    if (!pair.includes(FLASH)) return pair;
    const other = pair[0] === FLASH ? pair[1] : pair[0];
    return current[1] === FLASH ? [other, FLASH] : [FLASH, other];
}

/** Item ids of a recommended item path, in buy order. */
export function itemPathIds(
    path: Partial<Record<PathStage, PathPick>>,
): number[] {
    return PATH_STAGES.map((s) => path[s]?.stat.id).filter(
        (id): id is number => id !== undefined,
    );
}

export type LcuItemSet = {
    title: string;
    associatedChampions: number[];
    associatedMaps: number[];
    blocks: { type: string; items: { id: string; count: number }[] }[];
    map: string;
    mode: string;
    preferredItemSlots: unknown[];
    sortrank: number;
    startedFrom: string;
    type: string;
    uid: string;
};

const BLOCKS: { stage: ItemStage; label: string }[] = [
    { stage: "starter", label: "Starter" },
    { stage: "first", label: "1st item" },
    { stage: "boots", label: "Boots" },
    { stage: "second", label: "2nd item" },
    { stage: "third", label: "3rd item" },
    { stage: "late", label: "4th+ item" },
];

/** Items per block, best WPA first. Several so the player can still choose. */
export const ITEMS_PER_BLOCK = 4;

export const ITEM_SET_TITLE_PREFIX = "WPA Helper";

/**
 * Stable UUID per champion, so re-saving replaces our own set. The client
 * stores item sets by UUID; the fixed prefix marks the ones this app made.
 */
export function itemSetUid(championId: number) {
    return `0a7e1b00-0000-4000-8000-${String(championId).padStart(12, "0")}`;
}

/** One item set for the client: a block per build stage, reliable items only, WPA order. */
export function buildItemSet(
    items: ItemWpaByStage,
    opts: { championId: number; championName: string; patchLabel: string },
): LcuItemSet {
    return {
        title: `${ITEM_SET_TITLE_PREFIX} ${opts.championName}`,
        associatedChampions: [opts.championId],
        associatedMaps: [11],
        blocks: BLOCKS.map(({ stage, label }) => ({
            type: `${label} (WPA, patch ${opts.patchLabel})`,
            items: reliable(items[stage])
                .sort((a, b) => b.wpa - a.wpa)
                .slice(0, ITEMS_PER_BLOCK)
                .map((s) => ({ id: String(s.id), count: 1 })),
        })).filter((b) => b.items.length > 0),
        map: "any",
        mode: "any",
        preferredItemSlots: [],
        sortrank: 0,
        startedFrom: "blank",
        type: "custom",
        uid: itemSetUid(opts.championId),
    };
}

/** Replaces this app's set for the same champion, keeps every other set the player has. */
/** Early builds used ids like "wpa-helper-498", which are not UUIDs; the client hides those sets. */
const LEGACY_UID = /^wpa-helper-(\d+)$/;

/**
 * Replaces our set for this champion and drops our legacy-id set for the
 * same champion. Other sets, including other apps' sets, are kept as they are.
 */
export function mergeItemSets(
    existing: LcuItemSet[],
    ours: LcuItemSet,
): LcuItemSet[] {
    const championId = ours.associatedChampions[0];
    return [
        ...existing.filter((s) => {
            if (s.uid === ours.uid) return false;
            const legacy = LEGACY_UID.exec(s.uid);
            return !(legacy && Number(legacy[1]) === championId);
        }),
        ours,
    ];
}

/** Build stages shown as the recommended item order, earliest first. */
export const PATH_STAGES = [
    "starter",
    "first",
    "boots",
    "second",
    "third",
] as const satisfies readonly ItemStage[];

export type PathStage = (typeof PATH_STAGES)[number];

export type PathPick = { stat: RankedWpa; chosen: boolean };

/**
 * One item per stage for the recommended build. The player's pick wins;
 * otherwise the best item by `pickBest` that is not already earlier in the
 * build. Stages the player has not picked are rated without the earlier
 * choice, so the same item often tops several stages; a build can't hold
 * the same item twice.
 */
export function recommendedItemPath(
    items: Partial<Record<ItemStage, RankedWpa[] | undefined>>,
    chosen: Partial<Record<ItemStage, number | undefined>>,
): Partial<Record<PathStage, PathPick>> {
    const taken = new Set<number>();
    const result: Partial<Record<PathStage, PathPick>> = {};
    for (const stage of PATH_STAGES) {
        const stats = items[stage];
        if (!stats || stats.length === 0) continue;
        const chosenId = chosen[stage];
        const mine =
            chosenId !== undefined
                ? stats.find((s) => s.id === chosenId)
                : undefined;
        const pick: PathPick | undefined = mine
            ? { stat: mine, chosen: true }
            : (() => {
                  const best = pickBest(stats.filter((s) => !taken.has(s.id)));
                  return best && { stat: best.stat, chosen: false };
              })();
        if (!pick) continue;
        taken.add(pick.stat.id);
        result[stage] = pick;
    }
    return result;
}

/** Item ids the recommended build already holds before `stage`. */
export function itemsBefore(
    path: Partial<Record<PathStage, PathPick>>,
    stage: ItemStage,
): Set<number> {
    const end =
        stage === "late"
            ? PATH_STAGES.length
            : PATH_STAGES.indexOf(stage as PathStage);
    return new Set(
        PATH_STAGES.slice(0, Math.max(end, 0))
            .map((s) => path[s]?.stat.id)
            .filter((id): id is number => id !== undefined),
    );
}
