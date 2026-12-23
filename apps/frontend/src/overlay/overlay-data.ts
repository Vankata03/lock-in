import { invoke, isTauri } from "@tauri-apps/api/core";
import {
    ChampionBenchmark,
    LolalyticsLane,
    LolalyticsTier,
    benchmarkStoreName,
    lolalyticsLane,
    lolalyticsSlug,
    lolalyticsTier,
    parseLolalyticsPage,
} from "@lockin/core/src/overlay/benchmarks";
import {
    ChampionBook,
    DdragonChampion,
    championBookFromDdragon,
} from "@lockin/core/src/overlay/enemy-fit-items";
import {
    DdragonItem,
    ItemBook,
    itemBookFromDdragon,
} from "@lockin/core/src/overlay/items";
import {
    ItemPrices,
    itemPricesFromDdragon,
} from "@lockin/core/src/overlay/live-stats";
import {
    LockInSnapshot,
    lockInSnapshotStoreName,
} from "@lockin/core/src/snapshot/lockin-snapshot";
import {
    getGameSettings,
    getGameflowSession,
    getRankedStats,
} from "../api/lcu-api";
import { readStore, writeStore } from "../api/local-store";
import { MAX_MINIMAP_SCALE, OverlayLayout, readLayout } from "./panel-layout";

const DDRAGON = "https://ddragon.leagueoflegends.com";

export type GameData = {
    version: string;
    prices: ItemPrices;
    items: ItemBook;
    /** Null when only the champion file could not be loaded. */
    champions: ChampionBook | null;
};

/** Items and champions of the live patch; null when Data Dragon is unreachable. */
export async function fetchGameData(): Promise<GameData | null> {
    try {
        const versions = (await fetch(`${DDRAGON}/api/versions.json`).then(
            (r) => r.json(),
        )) as string[];
        if (!versions[0]) return null;
        const base = `${DDRAGON}/cdn/${versions[0]}/data/en_US`;
        const [items, champions] = await Promise.all([
            fetch(`${base}/item.json`).then((r) => r.json()),
            fetch(`${base}/champion.json`)
                .then((r) => r.json())
                .catch(() => null),
        ]);
        const itemData = items.data as Record<string, DdragonItem>;
        return {
            version: versions[0],
            prices: itemPricesFromDdragon(itemData),
            items: itemBookFromDdragon(itemData),
            champions: champions
                ? championBookFromDdragon(
                      champions.data as Record<string, DdragonChampion>,
                  )
                : null,
        };
    } catch {
        return null;
    }
}

const SNAPSHOT_ATTEMPTS = 6;
const SNAPSHOT_RETRY_MS = 5000;

/**
 * The lock-in snapshot of the running game, found by the client's game id.
 * Null when champion select saved none (custom game, app opened too late).
 * Retries while the client does not answer yet.
 */
export async function loadCurrentSnapshot(): Promise<LockInSnapshot | null> {
    for (let attempt = 0; attempt < SNAPSHOT_ATTEMPTS; attempt++) {
        if (attempt > 0)
            await new Promise((r) => setTimeout(r, SNAPSHOT_RETRY_MS));
        const session = await getGameflowSession().catch(() => null);
        const gameId = session?.gameData?.gameId;
        if (!gameId) continue;
        return readStore<LockInSnapshot>(lockInSnapshotStoreName(gameId)).catch(
            () => null,
        );
    }
    return null;
}

/** The Player's solo queue tier as Lolalytics names it; "all" when unranked or unknown. */
export async function fetchSoloTier(): Promise<LolalyticsTier> {
    try {
        const stats = await getRankedStats();
        return lolalyticsTier(stats?.queueMap?.RANKED_SOLO_5x5?.tier);
    } catch {
        return "all";
    }
}

/** A cached benchmark is fetched again after this long. */
const BENCHMARK_TTL_MS = 3 * 24 * 60 * 60 * 1000;

type CachedBenchmark = { fetchedAt: number; benchmark: ChampionBenchmark };

async function fetchBenchmark(
    slug: string,
    lane: LolalyticsLane | undefined,
    tier: LolalyticsTier,
) {
    const name = benchmarkStoreName(slug, lane, tier);
    const cached = await readStore<CachedBenchmark>(name).catch(() => null);
    if (cached && Date.now() - cached.fetchedAt < BENCHMARK_TTL_MS)
        return cached.benchmark;
    try {
        const html = (await invoke("benchmark_page", {
            champion: slug,
            lane: lane ?? null,
            tier,
        })) as string | null;
        const benchmark = html ? parseLolalyticsPage(html) : null;
        if (!benchmark) return cached?.benchmark ?? null;
        await writeStore(name, {
            fetchedAt: Date.now(),
            benchmark,
        } satisfies CachedBenchmark).catch(() => undefined);
        return benchmark;
    } catch {
        // Offline or the site changed: an old value beats none.
        return cached?.benchmark ?? null;
    }
}

/**
 * Lolalytics averages for this champion, position and tier. Falls back to
 * the champion's most played lane, then to all tiers. Null when none parse.
 */
export async function loadBenchmark(
    championName: string,
    position: string,
    tier: LolalyticsTier,
) {
    if (!isTauri()) return null;
    const slug = lolalyticsSlug(championName);
    if (!slug) return null;
    const lane = lolalyticsLane(position);
    const attempts: [LolalyticsLane | undefined, LolalyticsTier][] = [
        [lane, tier],
        ...(lane ? [[undefined, tier] as [undefined, LolalyticsTier]] : []),
        ...(tier !== "all"
            ? [[lane, "all"] as [LolalyticsLane | undefined, LolalyticsTier]]
            : []),
    ];
    for (const [l, t] of attempts) {
        const benchmark = await fetchBenchmark(slug, l, t);
        if (benchmark) return benchmark;
    }
    return null;
}

const LAYOUT_STORE = "overlay/layout";

export async function loadLayout() {
    return readLayout(
        await readStore<Partial<OverlayLayout>>(LAYOUT_STORE).catch(() => null),
    );
}

/** The Player's minimap size setting, or the largest when it is unknown. */
export async function loadMinimapScale() {
    const settings = await getGameSettings().catch(() => null);
    return settings?.HUD?.MinimapScale ?? MAX_MINIMAP_SCALE;
}

export async function saveLayout(layout: OverlayLayout) {
    await writeStore(LAYOUT_STORE, layout).catch((e) =>
        console.error("overlay layout", e),
    );
}
