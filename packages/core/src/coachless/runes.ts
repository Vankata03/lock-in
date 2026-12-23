import {
    CoachlessPath,
    CoachlessRequest,
    CoachlessRuneStatWire,
} from "./types";
import {
    CONFIDENCE_THRESHOLDS,
    FilterInput,
    RankedWpa,
    buildCommonFilters,
    fromRuneWire,
    rankByWpa,
} from "./wpa";

export const RUNE_STYLE = {
    precision: 8000,
    domination: 8100,
    sorcery: 8200,
    inspiration: 8300,
    resolve: 8400,
} as const;

const STYLE_IDS: number[] = Object.values(RUNE_STYLE);

/** Which tree each keystone belongs to. */
export const KEYSTONE_STYLE: Record<number, number> = {
    8005: RUNE_STYLE.precision, // Press the Attack
    8008: RUNE_STYLE.precision, // Lethal Tempo
    8021: RUNE_STYLE.precision, // Fleet Footwork
    8010: RUNE_STYLE.precision, // Conqueror
    8112: RUNE_STYLE.domination, // Electrocute
    8128: RUNE_STYLE.domination, // Dark Harvest
    9923: RUNE_STYLE.domination, // Hail of Blades
    8124: RUNE_STYLE.domination, // Predator
    8214: RUNE_STYLE.sorcery, // Summon Aery
    8229: RUNE_STYLE.sorcery, // Arcane Comet
    8230: RUNE_STYLE.sorcery, // Phase Rush
    8992: RUNE_STYLE.sorcery, // Deathfire Touch
    8437: RUNE_STYLE.resolve, // Grasp of the Undying
    8439: RUNE_STYLE.resolve, // Aftershock
    8465: RUNE_STYLE.resolve, // Guardian
    8351: RUNE_STYLE.inspiration, // Glacial Augment
    8360: RUNE_STYLE.inspiration, // Unsealed Spellbook
    8369: RUNE_STYLE.inspiration, // First Strike
};

type RowsWire = {
    rowOnes?: CoachlessRuneStatWire[];
    rowTwos?: CoachlessRuneStatWire[];
    rowThrees?: CoachlessRuneStatWire[];
};
type ShardsWire = {
    offense?: CoachlessRuneStatWire[];
    flex?: CoachlessRuneStatWire[];
    defense?: CoachlessRuneStatWire[];
};
/** `occurrence` is a share of games in percent here, not a count. */
type TreeShareWire = { tree: number; occurrence: number };

export type RuneSlot =
    | "keystone"
    | "primary1"
    | "primary2"
    | "primary3"
    | "secondaryA"
    | "secondaryB"
    | "offense"
    | "flex"
    | "defense";

export type RunePick = {
    slot: RuneSlot;
    stat: RankedWpa;
    /** True when no option in this row had enough games and the most played one was taken instead. */
    fallback: boolean;
    /** True when the player chose this instead of the recommended pick. */
    chosen?: boolean;
    /** Secondary picks only: the row (1-3) of the secondary tree. */
    row?: number;
};

export type RunePageAdvice = {
    primaryStyleId: number;
    subStyleId: number;
    /** Share of games (percent) that use this secondary tree with the keystone. */
    subStyleShare: number;
    /** In LCU order: keystone, 3 primary, 2 secondary, 3 shards. */
    picks: RunePick[];
    /**
     * Slots with no pick because Coachless has no data for that row (often
     * a rarely played secondary tree). The page cannot be applied until the
     * player fills them or picks another tree.
     */
    missing: RuneSlot[];
};

/** What writing a page to the client needs; any source of runes can give it. */
export type RunePageContent = {
    primaryStyleId: number;
    subStyleId: number;
    picks: { stat: { id: number } }[];
    missing: RuneSlot[];
};

/**
 * Games a keystone or rune needs before its WPA is trusted. Higher than the
 * item cards' bar: a niche keystone with a few hundred games (Fleet Footwork
 * on Kai'Sa, 770) would otherwise win and drag every row onto tiny samples.
 */
export const RUNE_MIN_GAMES = CONFIDENCE_THRESHOLDS.medium;

const isReliable = (s: RankedWpa) => s.occurrence >= RUNE_MIN_GAMES;

/**
 * Best WPA among options with at least RUNE_MIN_GAMES games. If none qualifies, the most played
 * option is used and marked as a fallback, so the page is always complete.
 */
export function pickBest(
    options: RankedWpa[],
): { stat: RankedWpa; fallback: boolean } | undefined {
    const reliable = options.filter(isReliable);
    if (reliable.length > 0) {
        return {
            stat: reliable.reduce((a, b) => (b.wpa > a.wpa ? b : a)),
            fallback: false,
        };
    }
    if (options.length === 0) return undefined;
    return {
        stat: options.reduce((a, b) => (b.occurrence > a.occurrence ? b : a)),
        fallback: true,
    };
}

/** The best keystone with enough games, or the one the player picked. */
export function chooseKeystone(
    keystones: RankedWpa[],
    chosen?: number,
): RankedWpa | undefined {
    if (chosen !== undefined) return keystones.find((k) => k.id === chosen);
    return pickBest(keystones.filter((k) => k.id in KEYSTONE_STYLE))?.stat;
}

/** Coachless gives no WPA per secondary tree, so the most played other tree is used. */
export function chooseSubStyle(
    shares: TreeShareWire[],
    primaryStyleId: number,
): TreeShareWire | undefined {
    return shares
        .filter((t) => t.tree !== primaryStyleId && STYLE_IDS.includes(t.tree))
        .reduce<
            TreeShareWire | undefined
        >((best, t) => (!best || t.occurrence > best.occurrence ? t : best), undefined);
}

/**
 * Two secondary runes from different rows: the two rows whose best reliable
 * rune has the highest WPA.
 */
export function chooseSecondary(rows: RankedWpa[][]): RunePick[] {
    const bestPerRow = rows
        .map((row) => pickBest(row))
        .filter((p): p is NonNullable<typeof p> => p !== undefined)
        .sort((a, b) => {
            if (a.fallback !== b.fallback) return a.fallback ? 1 : -1;
            return b.stat.wpa - a.stat.wpa;
        });
    return bestPerRow.slice(0, 2).map((p, i) => ({
        slot: i === 0 ? "secondaryA" : "secondaryB",
        ...p,
    }));
}

const rank = (wire: CoachlessRuneStatWire[] | undefined) =>
    rankByWpa(fromRuneWire(wire ?? []), 1);

/** Rune rows 1-3 of one tree, each ranked by WPA. */
export type RuneRows = [RankedWpa[], RankedWpa[], RankedWpa[]];

export type ShardRow = "offense" | "flex" | "defense";

/**
 * Everything Coachless knows about the rune page for one keystone: every
 * rune of the primary tree, every rune of each possible secondary tree and
 * every shard. The page shown and applied is derived from this.
 */
export type RuneTreeData = {
    keystone: RankedWpa;
    primaryStyleId: number;
    primaryRows: RuneRows;
    /** The four other trees, most played first. */
    secondaryTrees: {
        styleId: number;
        /** Share of games (percent) using this tree as secondary with the keystone. */
        share: number;
        rows: RuneRows;
    }[];
    shards: Record<ShardRow, RankedWpa[]>;
};

const rows = (wire: RowsWire | null | undefined): RuneRows => [
    rank(wire?.rowOnes),
    rank(wire?.rowTwos),
    rank(wire?.rowThrees),
];

/** All rune and shard WPA for one keystone, in one round trip. */
export async function fetchRuneTrees(
    request: CoachlessRequest,
    input: FilterInput & { keystone: RankedWpa },
): Promise<RuneTreeData> {
    const keystoneId = input.keystone.id;
    const primaryStyleId = KEYSTONE_STYLE[keystoneId];
    if (primaryStyleId === undefined) {
        throw new Error(`Unknown keystone ${keystoneId}`);
    }
    const commonFilters = buildCommonFilters(input);

    const rowsFor = (tree: number) =>
        request(CoachlessPath.runesForKeystoneAndTree, {
            commonFilters,
            keystone: keystoneId,
            mainTree: primaryStyleId,
            treeToLoad: tree,
        }) as Promise<RowsWire | null>;
    // Every possible secondary tree is requested together with the rest, so
    // the page needs one round trip instead of waiting for the tree shares.
    const otherTrees = STYLE_IDS.filter((t) => t !== primaryStyleId);
    const [shares, primary, shards, ...otherRows] = await Promise.all([
        request(CoachlessPath.secondaryTreePlaycount, {
            commonFilters,
            tree: primaryStyleId,
            keystone: keystoneId,
        }) as Promise<TreeShareWire[] | null>,
        rowsFor(primaryStyleId),
        request(CoachlessPath.shardsForKeystoneAndTree, {
            commonFilters,
            keystone: keystoneId,
        }) as Promise<ShardsWire | null>,
        ...otherTrees.map(rowsFor),
    ]);

    const shareList = (shares as TreeShareWire[] | null) ?? [];
    const shardRows = shards as ShardsWire | null;
    return {
        keystone: input.keystone,
        primaryStyleId,
        primaryRows: rows(primary as RowsWire | null),
        secondaryTrees: otherTrees
            .map((styleId, i) => ({
                styleId,
                share:
                    shareList.find((t) => t.tree === styleId)?.occurrence ?? 0,
                rows: rows(otherRows[i] as RowsWire | null),
            }))
            .sort((a, b) => b.share - a.share),
        shards: {
            offense: rank(shardRows?.offense),
            flex: rank(shardRows?.flex),
            defense: rank(shardRows?.defense),
        },
    };
}

/** A secondary rune the player picked, with the row it sits in (1-3). */
export type SecondaryChoice = { row: number; id: number };

/**
 * The player's changes to the recommended page. Anything left out stays
 * recommended. `secondary` only counts together with `subStyleId`.
 */
export type RuneOverrides = {
    primary1?: number;
    primary2?: number;
    primary3?: number;
    subStyleId?: number;
    secondary?: SecondaryChoice[];
    offense?: number;
    flex?: number;
    defense?: number;
};

/**
 * Adds a secondary rune the way the League client does: a rune from a row
 * already used replaces that row's rune, otherwise the older of the two
 * picks is dropped.
 */
export function pickSecondary(
    current: SecondaryChoice[],
    choice: SecondaryChoice,
): SecondaryChoice[] {
    if (current.some((c) => c.id === choice.id)) return current;
    const sameRow = current.findIndex((c) => c.row === choice.row);
    if (sameRow !== -1) {
        return current.map((c, i) => (i === sameRow ? choice : c));
    }
    return [...current, choice].slice(-2);
}

const unknownStat = (id: number): RankedWpa => ({
    id,
    wpa: 0,
    occurrence: 0,
    confidence: "low",
});

/** The stat for an id from a row, or an empty stat for a rune with no games. */
const statIn = (row: RankedWpa[], id: number) =>
    row.find((s) => s.id === id) ?? unknownStat(id);

/** Best two secondary runes of a tree, each tagged with its row. */
function recommendedSecondary(tree: RuneRows): RunePick[] {
    const picks = chooseSecondary(tree);
    return picks.map((p) => ({
        ...p,
        row: tree.findIndex((row) => row.includes(p.stat)) + 1,
    }));
}

/**
 * The page to show and apply: the recommended rune in every row, except
 * where the player chose another. Chosen picks are marked `chosen`.
 */
export function runePageFor(
    data: RuneTreeData,
    overrides: RuneOverrides = {},
): RunePageAdvice {
    const picks: RunePick[] = [
        { slot: "keystone", stat: data.keystone, fallback: false },
    ];
    const missing: RuneSlot[] = [];
    const add = (
        slot: RuneSlot,
        row: RankedWpa[],
        chosenId: number | undefined,
    ) => {
        if (chosenId !== undefined) {
            picks.push({
                slot,
                stat: statIn(row, chosenId),
                fallback: false,
                chosen: true,
            });
            return;
        }
        const p = pickBest(row);
        if (p) picks.push({ slot, ...p });
        else missing.push(slot);
    };
    add("primary1", data.primaryRows[0], overrides.primary1);
    add("primary2", data.primaryRows[1], overrides.primary2);
    add("primary3", data.primaryRows[2], overrides.primary3);

    const sub =
        data.secondaryTrees.find((t) => t.styleId === overrides.subStyleId) ??
        data.secondaryTrees[0];
    const subChosen = sub !== undefined && sub.styleId === overrides.subStyleId;
    const chosenSecondary =
        subChosen && overrides.secondary?.length
            ? overrides.secondary.slice(-2)
            : undefined;
    const second: RunePick[] = !sub
        ? []
        : chosenSecondary
          ? chosenSecondary.map((c) => ({
                slot: "secondaryA" as RuneSlot,
                stat: statIn(sub.rows[c.row - 1] ?? [], c.id),
                fallback: false,
                chosen: true,
                row: c.row,
            }))
          : recommendedSecondary(sub.rows).map((p) => ({
                ...p,
                chosen: subChosen || undefined,
            }));
    const secondarySlots: RuneSlot[] = ["secondaryA", "secondaryB"];
    second.forEach((p, i) => (p.slot = secondarySlots[i]));
    picks.push(...second);
    missing.push(...secondarySlots.slice(second.length));

    add("offense", data.shards.offense, overrides.offense);
    add("flex", data.shards.flex, overrides.flex);
    add("defense", data.shards.defense, overrides.defense);

    return {
        primaryStyleId: data.primaryStyleId,
        subStyleId: sub?.styleId ?? 0,
        subStyleShare: sub?.share ?? 0,
        picks,
        missing,
    };
}

/** The recommended page for one keystone. */
export async function fetchRunePage(
    request: CoachlessRequest,
    input: FilterInput & { keystone: RankedWpa },
): Promise<RunePageAdvice> {
    return runePageFor(await fetchRuneTrees(request, input));
}

/**
 * Shard rows in the order the League client shows them. Ids Coachless
 * returns that are not listed here are shown after these.
 */
export const SHARD_LAYOUT: Record<ShardRow, number[]> = {
    offense: [5008, 5005, 5007],
    flex: [5008, 5010, 5001],
    defense: [5011, 5013, 5001],
};

export const RUNE_PAGE_PREFIX = "Lock-In";

/** Name prefixes the app used before the rename. Such a page is still ours and is renamed when updated. */
const LEGACY_RUNE_PAGE_PREFIXES = ["WPA Helper"];

function isOwnRunePageName(name: string) {
    return [RUNE_PAGE_PREFIX, ...LEGACY_RUNE_PAGE_PREFIXES].some((p) =>
        name.startsWith(p),
    );
}

/** The client caps rune page names at this length. */
export const RUNE_PAGE_NAME_MAX = 25;

/**
 * The page body for POST lol-perks/v1/pages and, with `id`, for
 * PUT lol-perks/v1/pages/{id}. `current: true` asks the client to make the
 * page the active one.
 */
export function lcuRunePage(advice: RunePageContent, championName: string) {
    if (advice.missing.length > 0) {
        throw new Error(
            `Rune page is incomplete: ${advice.missing.join(", ")} not picked`,
        );
    }
    return {
        name: `${RUNE_PAGE_PREFIX} ${championName}`.slice(
            0,
            RUNE_PAGE_NAME_MAX,
        ),
        primaryStyleId: advice.primaryStyleId,
        subStyleId: advice.subStyleId,
        selectedPerkIds: advice.picks.map((p) => p.stat.id),
        current: true,
    };
}

/** The body for PUT lol-perks/v1/pages/{id}: the whole page, id kept. */
export function lcuRunePageUpdate(
    pageId: number,
    advice: RunePageContent,
    championName: string,
) {
    return { id: pageId, ...lcuRunePage(advice, championName) };
}

/** The fields of a client rune page the slot decision needs. */
export type RunePageSlot = {
    id: number;
    name: string;
    isDeletable: boolean;
};

/** The fields of `lol-perks/v1/inventory` the slot decision needs. */
export type RunePageInventory = {
    ownedPageCount?: number;
    canAddCustomPage?: boolean;
};

/**
 * How Apply runes writes the page. The app's own page (a custom page whose
 * name starts with RUNE_PAGE_PREFIX) is updated in place. Without one, a
 * page is created only when a custom slot is free. The Player's other pages
 * are never deleted or changed.
 */
export type RunePageWrite =
    | { kind: "update"; pageId: number }
    | { kind: "create" }
    | { kind: "no-slot" };

export function decideRunePageWrite(
    pages: RunePageSlot[],
    inventory: RunePageInventory | null | undefined,
): RunePageWrite {
    const ours = pages.find((p) => p.isDeletable && isOwnRunePageName(p.name));
    if (ours) return { kind: "update", pageId: ours.id };
    if (typeof inventory?.canAddCustomPage === "boolean") {
        return inventory.canAddCustomPage
            ? { kind: "create" }
            : { kind: "no-slot" };
    }
    if (typeof inventory?.ownedPageCount === "number") {
        const custom = pages.filter((p) => p.isDeletable).length;
        return custom < inventory.ownedPageCount
            ? { kind: "create" }
            : { kind: "no-slot" };
    }
    // Unknown inventory: try to create; the client refuses when full and
    // nothing of the Player's is touched.
    return { kind: "create" };
}

export const NO_RUNE_PAGE_SLOT_MESSAGE = `All your rune page slots are used. Rename one of your pages so its name starts with "${RUNE_PAGE_PREFIX}" and the app will reuse that page.`;

/** Stat shards are not in Data Dragon's rune data. */
export const SHARD_NAMES: Record<number, string> = {
    5001: "Health Scaling",
    5002: "Armor",
    5003: "Magic Resist",
    5005: "Attack Speed",
    5007: "Ability Haste",
    5008: "Adaptive Force",
    5010: "Move Speed",
    5011: "Health",
    5012: "Resist Scaling",
    5013: "Tenacity and Slow Resist",
};

/** File names under CommunityDragon's perk-images/statmods (from its perks.json). */
const SHARD_ICON_FILES: Record<number, string> = {
    5001: "statmodshealthplusicon.png",
    5002: "statmodsarmoricon.png",
    5003: "statmodsmagicresicon.png",
    5005: "statmodsattackspeedicon.png",
    5007: "statmodscdrscalingicon.png",
    5008: "statmodsadaptiveforceicon.png",
    5010: "statmodsmovementspeedicon.png",
    5011: "statmodshealthscalingicon.png",
    5012: "statmodsadaptiveforcescalingicon.png",
    5013: "statmodstenacityicon.png",
};

export function shardIconUrl(id: number): string | undefined {
    const file = SHARD_ICON_FILES[id];
    return file
        ? `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/perk-images/statmods/${file}`
        : undefined;
}
