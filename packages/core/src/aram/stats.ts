// Plain ARAM statistics from OP.GG: win rates per champion, and one build
// (runes, summoner spells and items) per champion. Pure; the app downloads
// and caches.

import { confidenceOf } from "../coachless/wpa";
import {
    tierOf,
    type MayhemRate,
    type ModeBuild,
    type RankedChampion,
} from "../mayhem/stats";

export const ARAM_SOURCE = {
    label: "OP.GG",
    url: "https://op.gg/lol/modes/aram",
} as const;

/** Bump when `AramStats` or `AramBuild` changes shape. */
export const ARAM_STATS_VERSION = 1;

export type AramStats = {
    version: number;
    patch: string;
    games: number;
    champions: Record<string, RankedChampion>;
};

export type AramRunes = MayhemRate & {
    primaryStyleId: number;
    subStyleId: number;
    /** In client order: keystone, 3 primary, 2 secondary, 3 shards. */
    perkIds: number[];
};

export type AramBuild = ModeBuild & {
    version: number;
    championId: number;
    /** The patch the build comes from; can be older than the win rates. */
    patch: string;
    /** Games behind the item lists. */
    itemGames: number;
    /** Most picked first. */
    runes: AramRunes[];
};

const MAX_RUNES = 3;
const MAX_SPELLS = 3;
const MAX_CORES = 3;
const MAX_BOOTS = 3;
const MAX_ITEMS = 8;
const PLAYERS = 10;

/**
 * Below this many games behind its item lists, a build is taken from the
 * patch before. OP.GG counts items in far fewer games of the running patch:
 * 308 for Jinx on 16.24 against tens of thousands on 16.23.
 */
export const MIN_ITEM_GAMES = 2000;

type Json = Record<string, unknown>;

function isObject(v: unknown): v is Json {
    return typeof v === "object" && v !== null && !Array.isArray(v);
}
function num(v: unknown) {
    return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}
function ids(v: unknown) {
    return Array.isArray(v)
        ? v.filter((id): id is number => Number.isInteger(id) && id > 0)
        : [];
}
export function isPatch(v: unknown): v is string {
    return typeof v === "string" && /^\d{1,3}\.\d{1,3}$/.test(v);
}

/** Null when the answer has another shape. */
export function buildAramStats(body: unknown): AramStats | null {
    if (!isObject(body) || !isObject(body.meta)) return null;
    const { version: patch, match_count: picks } = body.meta;
    if (!isPatch(patch) || !Array.isArray(body.data)) return null;
    const ranked = body.data
        .flatMap((row) => {
            if (!isObject(row) || !isObject(row.average_stats)) return [];
            const championId = num(row.id);
            const games = num(row.average_stats.play);
            const winRate = num(row.average_stats.win_rate);
            return championId && games && winRate !== undefined
                ? [{ championId, games, winRate }]
                : [];
        })
        .sort((a, b) => b.winRate - a.winRate);
    if (ranked.length === 0) return null;
    return {
        version: ARAM_STATS_VERSION,
        patch,
        // OP.GG counts every player's pick, ten per game.
        games: Math.round((num(picks) ?? 0) / PLAYERS),
        champions: Object.fromEntries(
            ranked.map((c, i) => [
                String(c.championId),
                {
                    ...c,
                    rank: i + 1,
                    tier: tierOf(i + 1, ranked.length),
                },
            ]),
        ),
    };
}

function rate(row: Json): MayhemRate | undefined {
    const games = num(row.play);
    const wins = num(row.win);
    if (!games || wins === undefined) return undefined;
    return {
        games,
        winRate: wins / games,
        pickRate: num(row.pick_rate) ?? 0,
        confidence: confidenceOf(games),
    };
}

/** Rows with their ids and rates, most picked first. */
function rows(list: unknown) {
    if (!Array.isArray(list)) return [];
    return list
        .flatMap((row) => {
            const r = isObject(row) ? rate(row) : undefined;
            return r ? [{ row: row as Json, ids: ids(row.ids), rate: r }] : [];
        })
        .sort((a, b) => b.rate.games - a.rate.games);
}

/** Null when the answer has another shape. */
export function buildAramBuild(
    championId: number,
    body: unknown,
): AramBuild | null {
    if (!isObject(body) || !isObject(body.meta) || !isObject(body.data))
        return null;
    const patch = body.meta.version;
    if (!isPatch(patch)) return null;
    const { data } = body;
    const cores = rows(data.core_items).filter((c) => c.ids.length > 0);
    const single = (list: unknown, max: number) =>
        rows(list)
            .flatMap((r) => (r.ids[0] ? [{ id: r.ids[0], ...r.rate }] : []))
            .slice(0, max);
    const top = cores[0]?.rate;
    return {
        version: ARAM_STATS_VERSION,
        championId,
        patch,
        itemGames:
            top && top.pickRate > 0 ? Math.round(top.games / top.pickRate) : 0,
        runes: rows(data.runes)
            .flatMap(({ row, rate }) => {
                const primary = ids(row.primary_rune_ids);
                const secondary = ids(row.secondary_rune_ids);
                const shards = ids(row.stat_mod_ids);
                const primaryStyleId = num(row.primary_page_id);
                const subStyleId = num(row.secondary_page_id);
                // The client refuses an incomplete page.
                if (
                    !primaryStyleId ||
                    !subStyleId ||
                    primary.length !== 4 ||
                    secondary.length !== 2 ||
                    shards.length !== 3
                )
                    return [];
                return [
                    {
                        ...rate,
                        primaryStyleId,
                        subStyleId,
                        perkIds: [...primary, ...secondary, ...shards],
                    },
                ];
            })
            .slice(0, MAX_RUNES),
        spells: rows(data.summoner_spells)
            .flatMap((r) =>
                r.ids.length === 2
                    ? [{ ids: r.ids as [number, number], ...r.rate }]
                    : [],
            )
            .slice(0, MAX_SPELLS),
        cores: cores
            .slice(0, MAX_CORES)
            .map((c) => ({ items: c.ids, ...c.rate })),
        boots: single(data.boots, MAX_BOOTS),
        items: single(data.last_items, MAX_ITEMS),
    };
}

/** The patch before `patch` in OP.GG's list, newest first. */
export function patchBefore(body: unknown, patch: string) {
    if (!isObject(body) || !Array.isArray(body.data)) return undefined;
    const patches = body.data.filter(isPatch);
    const at = patches.indexOf(patch);
    return at < 0 ? undefined : patches[at + 1];
}

/** The newer build, unless its items are thin and the older one has more. */
export function chooseAramBuild(newer: AramBuild, older: AramBuild | null) {
    return newer.itemGames < MIN_ITEM_GAMES &&
        older &&
        older.itemGames > newer.itemGames
        ? older
        : newer;
}
