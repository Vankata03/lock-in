// ARAM: Mayhem statistics from the AramHex dataset
// (github.com/czgreat/aramhex-data, CC BY-NC 4.0): champion win rates,
// summoner spells and items, distilled from its large tables into one small
// record per champion. Pure; the app downloads and caches.

import { confidenceOf, type Confidence } from "../coachless/wpa";

export const MAYHEM_SOURCE = {
    label: "AramHex",
    url: "https://github.com/czgreat/aramhex-data",
    license: "CC BY-NC 4.0",
} as const;

/** Bump when `MayhemStats` changes shape, so cached copies are rebuilt. */
export const MAYHEM_STATS_VERSION = 1;

export type Tier = "S" | "A" | "B" | "C" | "D";
export const TIERS = [
    "S",
    "A",
    "B",
    "C",
    "D",
] as const satisfies readonly Tier[];

export type MayhemRate = {
    games: number;
    winRate: number;
    /** Share of the champion's games, 0 to 1. */
    pickRate: number;
    confidence: Confidence;
};
export type MayhemSpells = MayhemRate & { ids: [number, number] };
export type MayhemItem = MayhemRate & { id: number };
/** The first three legendary items, in buy order. */
export type MayhemCore = MayhemRate & { items: number[] };

/** A champion's place in one mode; shared with plain ARAM. */
export type RankedChampion = {
    championId: number;
    games: number;
    winRate: number;
    /** 1 is the highest win rate. */
    rank: number;
    tier: Tier;
};

/** Spells and items for one champion; all lists most picked first. */
export type ModeBuild = {
    spells: MayhemSpells[];
    boots: MayhemItem[];
    cores: MayhemCore[];
    items: MayhemItem[];
};

export type MayhemChampion = RankedChampion & ModeBuild;

export type MayhemStats = {
    version: number;
    /** The dataset's update number. */
    seq: number;
    patch: string;
    /** When the data ends, ISO 8601. */
    snapshotAt: string;
    matches: number;
    champions: Record<string, MayhemChampion>;
};

/** The dataset's `latest.json`, as far as we use it. */
export type MayhemRelease = {
    seq: number;
    patch: string;
    snapshotAt: string;
    matches: number;
};

/** The tables `buildMayhemStats` reads, as the dataset serves them. */
export const MAYHEM_TABLES = [
    "heroes",
    "core_builds",
    "hero_spells",
    "hero_items",
    "hero_item_holdings",
    "equipment_heroes",
    "equipment_recommendation_heroes",
] as const;
export type MayhemTable = (typeof MAYHEM_TABLES)[number];

/**
 * Share of all champions, by win rate, that a tier ends at: S is the best
 * tenth, A the next quarter, and so on. Win rates in the mode run from about
 * 44% to 59%, so a place among the others says more than fixed limits.
 */
const TIER_ENDS: Record<Tier, number> = {
    S: 0.1,
    A: 0.35,
    B: 0.7,
    C: 0.9,
    D: 1,
};

const MAX_SPELLS = 3;
const MAX_BOOTS = 3;
const MAX_ITEMS = 8;

/**
 * Tier 2 boots. Plain Boots (1001) are left out: they mean the game ended
 * before the upgrade.
 */
const BOOTS: ReadonlySet<number> = new Set([
    3006, 3008, 3009, 3010, 3020, 3047, 3111, 3158,
]);

type Json = Record<string, unknown>;

function isObject(v: unknown): v is Json {
    return typeof v === "object" && v !== null && !Array.isArray(v);
}
function num(v: unknown) {
    return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}
function entry(table: unknown, key: string) {
    const v = isObject(table) ? table[key] : undefined;
    return isObject(v) ? v : {};
}

export function parseMayhemRelease(latest: unknown): MayhemRelease | null {
    if (!isObject(latest)) return null;
    const seq = num(latest.seq);
    const { patch, snapshot_at: snapshotAt } = latest;
    // Only the normal rules; event data is not comparable.
    if (latest.mode !== "normal") return null;
    if (seq === undefined || !Number.isInteger(seq) || seq < 1) return null;
    if (typeof patch !== "string" || !/^\d{1,3}\.\d{1,3}$/.test(patch))
        return null;
    return {
        seq,
        patch,
        snapshotAt: typeof snapshotAt === "string" ? snapshotAt : "",
        matches: num(latest.matches) ?? 0,
    };
}

function rate(row: Json, championGames: number): MayhemRate | undefined {
    const games = num(row.games);
    const wins = num(row.wins);
    if (!games || wins === undefined || championGames <= 0) return undefined;
    return {
        games,
        winRate: wins / games,
        pickRate: games / championGames,
        confidence: confidenceOf(games),
    };
}

const byGames = (a: MayhemRate, b: MayhemRate) => b.games - a.games;

function itemRates(rows: Json, championGames: number): MayhemItem[] {
    return Object.entries(rows)
        .flatMap(([id, row]) => {
            const r = isObject(row) ? rate(row, championGames) : undefined;
            return r ? [{ id: Number(id), ...r }] : [];
        })
        .sort(byGames);
}

function spellPairs(rows: Json, championGames: number): MayhemSpells[] {
    return Object.entries(rows)
        .flatMap(([key, row]) => {
            const [a, b] = key.split("+").map(Number);
            const r = isObject(row) ? rate(row, championGames) : undefined;
            return a && b && r
                ? [{ ids: [a, b] as [number, number], ...r }]
                : [];
        })
        .sort(byGames)
        .slice(0, MAX_SPELLS);
}

/** The dataset gives each core its own pick share; its sample is smaller. */
function coreBuilds(rows: unknown): MayhemCore[] {
    if (!Array.isArray(rows)) return [];
    return rows
        .flatMap((row) => {
            if (!isObject(row) || !Array.isArray(row.items)) return [];
            const items = row.items.map(Number).filter((id) => id > 0);
            const games = num(row.games);
            const wins = num(row.wins);
            if (items.length === 0 || !games || wins === undefined) return [];
            return [
                {
                    items,
                    games,
                    winRate: wins / games,
                    pickRate: num(row.pick) ?? 0,
                    confidence: confidenceOf(games),
                },
            ];
        })
        .sort(byGames);
}

/** The tier of place `rank` (from 1) among `total` champions. */
export function tierOf(rank: number, total: number): Tier {
    return TIERS.find((t) => rank <= Math.round(TIER_ENDS[t] * total)) ?? "D";
}

/** Null when the champion table is missing or has another shape. */
export function buildMayhemStats(
    release: MayhemRelease,
    tables: Record<MayhemTable, unknown>,
): MayhemStats | null {
    if (!isObject(tables.heroes)) return null;
    const ranked = Object.entries(tables.heroes)
        .flatMap(([key, row]) => {
            const games = isObject(row) ? num(row.games) : undefined;
            const wins = isObject(row) ? num(row.wins) : undefined;
            return games && wins !== undefined && Number(key) > 0
                ? [{ key, games, winRate: wins / games }]
                : [];
        })
        .sort((a, b) => b.winRate - a.winRate);
    if (ranked.length === 0) return null;

    const champions: MayhemStats["champions"] = {};
    ranked.forEach(({ key, games, winRate }, i) => {
        const holdingGames =
            num(entry(tables.equipment_heroes, key).games) ?? games;
        const itemGames =
            num(entry(tables.equipment_recommendation_heroes, key).games) ??
            games;
        champions[key] = {
            championId: Number(key),
            games,
            winRate,
            rank: i + 1,
            tier: tierOf(i + 1, ranked.length),
            spells: spellPairs(entry(tables.hero_spells, key), games),
            boots: itemRates(
                entry(tables.hero_item_holdings, key),
                holdingGames,
            )
                .filter((b) => BOOTS.has(b.id))
                .slice(0, MAX_BOOTS),
            cores: coreBuilds(
                isObject(tables.core_builds)
                    ? tables.core_builds[key]
                    : undefined,
            ),
            items: itemRates(entry(tables.hero_items, key), itemGames)
                .filter((item) => !BOOTS.has(item.id))
                .slice(0, MAX_ITEMS),
        };
    });
    return { version: MAYHEM_STATS_VERSION, ...release, champions };
}
