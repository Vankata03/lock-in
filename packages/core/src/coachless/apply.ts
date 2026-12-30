// Turns ranked WPA into things the League client can apply:
// a summoner spell pair and an item set. Pure; the app does the writing.

import { Role } from "../models/Role";
import { ItemStage, ItemWpaByStage, RankedWpa } from "./wpa";
import { pickBest } from "./runes";
import { gameItemId } from "./items";
import { type SkipsItem, skippedItems } from "./item-fit";

export const FLASH = 4;
export const SMITE = 11;

function reliable(stats: RankedWpa[]) {
    return stats.filter((s) => s.confidence !== "low");
}

/**
 * Picks two summoner spells by WPA, reliable samples only.
 * With `keepFlash`, Flash stays and the best other spell joins it, and Flash
 * stays on the key the player already has it on.
 * Smite is only considered for junglers. Spells in `skip` (see `spellFits`)
 * are passed over; Flash never is.
 * Returns undefined when there is not enough reliable data.
 */
export function chooseSummonerSpells(
    stats: RankedWpa[],
    opts: {
        role: Role;
        keepFlash: boolean;
        current: [number, number];
        skip?: ReadonlySet<number>;
    },
): [number, number] | undefined {
    const candidates = reliable(stats)
        .filter((s) => opts.role === Role.Jungle || s.id !== SMITE)
        .filter((s) => s.id === FLASH || !opts.skip?.has(s.id))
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

/**
 * Whether the shop refuses item `id` next to one of `others`, for example
 * Mortal Reminder next to Lord Dominik's Regards. See `shopExclusions`.
 */
export type Excludes = (id: number, others: number[]) => boolean;

const NO_EXCLUSIONS: Excludes = () => false;
const NO_SKIPS: SkipsItem = () => undefined;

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

/** Short stage names; block titles in the in-game shop have little room. */
const STAGE_LABEL: Record<ItemStage, string> = {
    starter: "Start",
    first: "1st",
    boots: "Boots",
    second: "2nd",
    third: "3rd",
    late: "4th+",
};

/** Stages that get a swap row. The starter is bought once, so it gets none. */
const SWAP_STAGES = [
    "first",
    "boots",
    "second",
    "third",
    "late",
] as const satisfies readonly ItemStage[];

/** A swap within this many WPA points of the build's pick counts as close. */
export const CLOSE_WPA = 0.5;
/** Swaps per stage row, at most. */
export const SWAPS_PER_STAGE = 2;
/** Items in the 4th+ row. */
export const LATE_ITEMS = 3;
/** Longest block title the shop shows whole. */
export const MAX_TITLE = 30;

export const ITEM_SET_TITLE_PREFIX = "Lock-In";

/**
 * Stable UUID per champion, so re-saving replaces our own set. The client
 * stores item sets by UUID; the fixed prefix marks the ones this app made.
 */
export function itemSetUid(championId: number) {
    return `0a7e1b00-0000-4000-8000-${String(championId).padStart(12, "0")}`;
}

/** WPA in percentage points, signed, like the app shows it: +1.04. */
function wpaText(wpa: number) {
    return `${wpa > 0 ? "+" : ""}${wpa.toFixed(2)}`;
}

/**
 * Items worth showing next to `pick` in the shop: reliable, not already in
 * the build, and either fitting the enemy team, or with a positive WPA
 * within `CLOSE_WPA` of the pick. Best WPA first.
 */
function swapsFor(
    stats: RankedWpa[],
    pick: RankedWpa | undefined,
    taken: Set<number>,
    badges: (id: number) => readonly string[],
    max: number,
) {
    return reliable(stats)
        .filter((s) => !taken.has(s.id))
        .filter(
            (s) =>
                badges(s.id).length > 0 ||
                (s.wpa > 0 && (!pick || pick.wpa - s.wpa <= CLOSE_WPA)),
        )
        .sort((a, b) => b.wpa - a.wpa)
        .slice(0, max);
}

/**
 * The item set for the in-game shop. The shop shows block titles but no
 * text per item, so:
 * - The first block is the recommended build, in buy order, exactly as the
 *   app shows it.
 * - After it, one row per stage holds that stage's swaps. The title lists
 *   each swap's WPA, and its Enemy Fit label if it has one, in the same
 *   order as the items: `2nd alt +0.40 / +0.10 vs AP`.
 * - The 4th+ stage has no pick in the build, so its row lists the best
 *   items with a positive WPA.
 * No swap is an item the shop refuses next to the rest of the build.
 * Titles stay within `MAX_TITLE` characters; a row drops its last swap
 * rather than run longer.
 */
export function buildItemSet(
    build: {
        path: Partial<Record<PathStage, PathPick>>;
        items: ItemWpaByStage;
        /** Enemy Fit labels for an item; none when the enemy is unknown. */
        badges?: (id: number) => readonly string[];
        excludes?: Excludes;
        /** Items that do not suit the draft; they are no swaps either. */
        skips?: SkipsItem;
    },
    opts: { championId: number; championName: string; patchLabel: string },
): LcuItemSet {
    const badges = build.badges ?? (() => []);
    const excludes = build.excludes ?? NO_EXCLUSIONS;
    const skips = build.skips ?? NO_SKIPS;
    const pathIds = itemPathIds(build.path);
    const taken = new Set(pathIds);

    const blocks: LcuItemSet["blocks"] = [];
    if (pathIds.length > 0)
        blocks.push({
            type: `Build · patch ${opts.patchLabel}`,
            items: pathIds.map((id) => ({
                id: String(gameItemId(id)),
                count: 1,
            })),
        });

    for (const stage of SWAP_STAGES) {
        const late = stage === "late";
        const pick = late ? undefined : build.path[stage]?.stat;
        // A swap replaces this stage's pick, so only the others count.
        const rest = pathIds.filter((id) => id !== pick?.id);
        let list = swapsFor(
            (build.items[stage] ?? []).filter(
                (s) => !excludes(s.id, rest) && !skips(s.id, stage),
            ),
            pick,
            taken,
            badges,
            late ? LATE_ITEMS : SWAPS_PER_STAGE,
        );
        const title = (l: RankedWpa[]) =>
            `${STAGE_LABEL[stage]}${late ? "" : " alt"} ${l
                .map((s) => {
                    const fit = badges(s.id)[0];
                    return `${wpaText(s.wpa)}${fit ? ` ${fit}` : ""}`;
                })
                .join(" / ")}`;
        while (list.length > 1 && title(list).length > MAX_TITLE)
            list = list.slice(0, -1);
        if (list.length === 0) continue;
        // An item shows up once, at its earliest stage.
        list.forEach((s) => taken.add(s.id));
        blocks.push({
            type: title(list),
            items: list.map((s) => ({
                id: String(gameItemId(s.id)),
                count: 1,
            })),
        });
    }

    return {
        title: `${ITEM_SET_TITLE_PREFIX} ${opts.championName}`,
        associatedChampions: [opts.championId],
        associatedMaps: [11],
        blocks,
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

/** An item with a better WPA that does not suit the draft, see `itemFit`. */
export type SkippedPick = { stat: RankedWpa; reason: string };

export type PathPick = {
    stat: RankedWpa;
    chosen: boolean;
    /** Items this pick replaced, best WPA first. */
    skipped?: SkippedPick[];
};

/**
 * One item per stage for the recommended build. The player's pick wins;
 * otherwise the best item by `pickBest` that is not already earlier in the
 * build. Stages the player has not picked are rated without the earlier
 * choice, so the same item often tops several stages; a build can't hold
 * the same item twice. Nor can it hold two items that exclude each other, so
 * an item is also skipped when `excludes` rules it out next to an earlier
 * item or next to one of the player's picks. An item that does not suit the
 * draft is passed over for the next best one (`skips`); the player's picks
 * never are.
 */
export function recommendedItemPath(
    items: Partial<Record<ItemStage, RankedWpa[] | undefined>>,
    chosen: Partial<Record<ItemStage, number | undefined>>,
    excludes: Excludes = NO_EXCLUSIONS,
    skips: SkipsItem = NO_SKIPS,
): Partial<Record<PathStage, PathPick>> {
    const taken = new Set<number>();
    const picks = Object.values(chosen).filter((id) => id !== undefined);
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
                  const others = [...taken, ...picks];
                  const available = stats.filter(
                      (s) => !others.includes(s.id) && !excludes(s.id, others),
                  );
                  const unfit = skippedItems(available, stage, skips);
                  const best = pickBest(
                      available.filter((s) => !unfit.has(s.id)),
                  );
                  if (!best) return undefined;
                  const skipped = reliable(available)
                      .filter((s) => unfit.has(s.id) && s.wpa > best.stat.wpa)
                      .sort((a, b) => b.wpa - a.wpa)
                      .map((stat) => ({ stat, reason: unfit.get(stat.id)! }));
                  return {
                      stat: best.stat,
                      chosen: false,
                      ...(skipped.length > 0 ? { skipped } : {}),
                  };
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
