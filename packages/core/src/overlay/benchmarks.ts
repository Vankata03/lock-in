// Targets for the stats overlay: per-game averages for the Player's champion,
// lane and rank, read from a Lolalytics champion page and turned into
// per-minute rates.
//
// Lolalytics has no public API. The page is server-rendered HTML; we read
// the summary block ("Kills: 7.3", "Minions Killed: 215.67", "Gold: 13,352")
// and the game-length distribution from the page's embedded Qwik state.
// Both are unofficial and can break when the site changes; every parser
// returns null instead of throwing, and the overlay then shows no target.

export type LolalyticsLane = "top" | "jungle" | "middle" | "bottom" | "support";

export type LolalyticsTier =
    | "iron"
    | "bronze"
    | "silver"
    | "gold"
    | "platinum"
    | "emerald"
    | "diamond"
    | "master"
    | "grandmaster"
    | "challenger"
    | "all";

/** Averages per game for one champion, lane and tier. */
export type ChampionBenchmark = {
    kills: number;
    deaths: number;
    assists: number;
    /** Total gold earned per game. */
    gold: number;
    minions: number;
    jungleCs: number;
    /** Average game length in minutes, from the game-length distribution. */
    minutes: number;
};

export type OverlayTargets = {
    csPerMin: number;
    kda: number;
    goldPerMin: number;
};

/** Champion display names whose Lolalytics slug is not the plain lowercase name. */
const SLUG_EXCEPTIONS: Record<string, string> = {
    nunuwillump: "nunu",
    renataglasc: "renata",
    monkeyking: "wukong",
};

/**
 * Lolalytics slug from the Live Client display name: lowercase letters and
 * digits only ("Kai'Sa" → "kaisa", "Dr. Mundo" → "drmundo").
 */
export function lolalyticsSlug(championName: string) {
    const plain = championName.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!plain) return undefined;
    return SLUG_EXCEPTIONS[plain] ?? plain;
}

const LANES: Record<string, LolalyticsLane> = {
    TOP: "top",
    JUNGLE: "jungle",
    MIDDLE: "middle",
    BOTTOM: "bottom",
    UTILITY: "support",
};

/** Lolalytics lane from a Live Client position; undefined when unknown. */
export function lolalyticsLane(position: string) {
    return LANES[position.toUpperCase()];
}

const TIERS: Record<string, LolalyticsTier> = {
    IRON: "iron",
    BRONZE: "bronze",
    SILVER: "silver",
    GOLD: "gold",
    PLATINUM: "platinum",
    EMERALD: "emerald",
    DIAMOND: "diamond",
    MASTER: "master",
    GRANDMASTER: "grandmaster",
    CHALLENGER: "challenger",
};

/** Lolalytics tier from an LCU ranked tier ("PLATINUM"); "all" when unranked. */
export function lolalyticsTier(rankedTier: string | undefined) {
    return TIERS[(rankedTier ?? "").toUpperCase()] ?? "all";
}

/** Local store name of a cached benchmark. */
export function benchmarkStoreName(
    slug: string,
    lane: LolalyticsLane | undefined,
    tier: LolalyticsTier,
) {
    return `benchmarks/${slug}-${lane ?? "any"}-${tier}`;
}

const SUMMARY_FIELDS = {
    kills: "Kills",
    deaths: "Deaths",
    assists: "Assists",
    gold: "Gold",
    minions: "Minions Killed",
    jungleCs: "Jungle CS",
} as const;

const toText = (html: string) =>
    html
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<[^>]*>/g, " ")
        .replace(/\s+/g, " ");

function summaryValue(text: string, label: string) {
    const match = new RegExp(
        `(?:^|[^A-Za-z])${label}: ([0-9][0-9,]*(?:\\.[0-9]+)?)`,
    ).exec(text);
    if (!match) return undefined;
    const value = Number(match[1].replace(/,/g, ""));
    return Number.isFinite(value) ? value : undefined;
}

/**
 * Midpoint in minutes of each game-length bucket. Lolalytics labels the
 * buckets "0-15", "15-20", …, "35-40", "40+". Games under 15 minutes are
 * mostly early surrenders, so their bucket counts as 12 minutes.
 */
const BUCKET_MINUTES: Record<string, number> = {
    "1": 12,
    "2": 17.5,
    "3": 22.5,
    "4": 27.5,
    "5": 32.5,
    "6": 37.5,
    "7": 43,
};

type QwikState = { objs?: unknown[] };

/** Resolves a Qwik state reference (a base-36 index into `objs`). */
function resolveRef(objs: unknown[], value: unknown) {
    if (typeof value !== "string" || !/^[0-9a-z]+!?$/.test(value)) return value;
    const index = parseInt(value.replace("!", ""), 36);
    return index < objs.length ? objs[index] : value;
}

/** Average game length in minutes, from the `{ time, timeWin }` object in the page state. */
export function averageGameMinutes(html: string) {
    const match = /<script type="qwik\/json">([\s\S]*?)<\/script>/.exec(html);
    if (!match) return undefined;
    let state: QwikState;
    try {
        state = JSON.parse(match[1]) as QwikState;
    } catch {
        return undefined;
    }
    const objs = state.objs ?? [];
    for (const obj of objs) {
        if (
            typeof obj !== "object" ||
            obj === null ||
            Array.isArray(obj) ||
            !("time" in obj) ||
            !("timeWin" in obj)
        )
            continue;
        const time = resolveRef(objs, (obj as Record<string, unknown>).time);
        if (typeof time !== "object" || time === null) continue;
        let games = 0;
        let minutes = 0;
        for (const [bucket, raw] of Object.entries(time)) {
            const count = Number(resolveRef(objs, raw));
            const mid = BUCKET_MINUTES[bucket];
            if (mid === undefined || !Number.isFinite(count)) continue;
            games += count;
            minutes += count * mid;
        }
        if (games > 0) return minutes / games;
    }
    return undefined;
}

/** The benchmark from a Lolalytics champion build page, or null when the page has no usable stats. */
export function parseLolalyticsPage(html: string): ChampionBenchmark | null {
    const text = toText(html);
    const values: Partial<ChampionBenchmark> = {};
    for (const [key, label] of Object.entries(SUMMARY_FIELDS)) {
        const value = summaryValue(text, label);
        if (value === undefined) return null;
        values[key as keyof typeof SUMMARY_FIELDS] = value;
    }
    const minutes = averageGameMinutes(html);
    if (minutes === undefined) return null;
    return { ...(values as Omit<ChampionBenchmark, "minutes">), minutes };
}

/** Per-minute targets from a benchmark. */
export function targetsFromBenchmark(bench: ChampionBenchmark): OverlayTargets {
    return {
        csPerMin: (bench.minions + bench.jungleCs) / bench.minutes,
        kda: (bench.kills + bench.assists) / Math.max(1, bench.deaths),
        goldPerMin: bench.gold / bench.minutes,
    };
}
