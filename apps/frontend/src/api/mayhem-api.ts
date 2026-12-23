import { invoke, isTauri } from "@tauri-apps/api/core";
import {
    MAYHEM_STATS_VERSION,
    MAYHEM_TABLES,
    buildMayhemStats,
    parseMayhemRelease,
    type MayhemRelease,
} from "@lockin/core/src/mayhem/stats";
import {
    MAYHEM_AUGMENTS_VERSION,
    buildMayhemAugments,
    type ScreenWord,
} from "@lockin/core/src/mayhem/augments";
import { lcuGet } from "./lcu-api";
import { readStore, writeStore } from "./local-store";

/** How often to ask whether the dataset has a new release. */
export const MAYHEM_CHECK_MS = 6 * 60 * 60 * 1000;

/** Data distilled from one release of the dataset. */
type Distilled = { version: number; seq: number };
type Cached<T> = { checkedAt: number; stats: T };

async function fetchTables<K extends string>(
    release: MayhemRelease,
    tables: readonly K[],
) {
    return Object.fromEntries(
        await Promise.all(
            tables.map(
                async (table) =>
                    [
                        table,
                        await invoke("mayhem_table", {
                            seq: release.seq,
                            patch: release.patch,
                            table,
                        }),
                    ] as const,
            ),
        ),
    ) as Record<K, unknown>;
}

/**
 * What `build` makes of the newest release, from the local cache unless the
 * dataset has a newer one. Falls back to the cached copy when the download
 * fails, and throws when there is none. Desktop only.
 */
async function loadDistilled<T extends Distilled>(
    storeName: string,
    version: number,
    build: (release: MayhemRelease) => Promise<T | null>,
): Promise<T> {
    if (!isTauri()) throw new Error("Only available in the desktop app");
    const stored = await readStore<Cached<T>>(storeName).catch(() => null);
    const cached = stored?.stats?.version === version ? stored : null;
    if (cached && Date.now() - cached.checkedAt < MAYHEM_CHECK_MS)
        return cached.stats;

    try {
        const release = parseMayhemRelease(await invoke("mayhem_latest"));
        if (!release) throw new Error("Unexpected Mayhem release data");
        const stats =
            cached?.stats.seq === release.seq
                ? cached.stats
                : await build(release);
        if (!stats) throw new Error("Unexpected Mayhem data");
        await writeStore(storeName, {
            checkedAt: Date.now(),
            stats,
        } satisfies Cached<T>).catch(() => undefined);
        return stats;
    } catch (e) {
        if (!cached) throw e;
        console.warn("Could not refresh the Mayhem data", e);
        return cached.stats;
    }
}

/** ARAM: Mayhem champion statistics. */
export function loadMayhemStats() {
    return loadDistilled(
        "mayhem/stats",
        MAYHEM_STATS_VERSION,
        async (release) =>
            buildMayhemStats(
                release,
                await fetchTables(release, MAYHEM_TABLES),
            ),
    );
}

const AUGMENT_LIST_URL =
    "https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/cherry-augments.json";

/**
 * The game's augment list, from the League client in the language the Player
 * uses, or the English one from CommunityDragon.
 */
async function fetchAugmentList(): Promise<unknown> {
    const own = await lcuGet<unknown>(
        "lol-game-data/assets/v1/cherry-augments.json",
    ).catch(() => null);
    if (Array.isArray(own) && own.length > 0) return own;
    const res = await fetch(AUGMENT_LIST_URL);
    if (!res.ok) throw new Error(`Augment names returned ${res.status}`);
    return res.json();
}

/** Augment names, and their tiers per champion. */
export function loadMayhemAugments() {
    return loadDistilled(
        "mayhem/augments",
        MAYHEM_AUGMENTS_VERSION,
        async (release) => {
            const [tables, list] = await Promise.all([
                fetchTables(release, ["augments", "hero_augments"]),
                fetchAugmentList(),
            ]);
            return buildMayhemAugments(
                release,
                tables.augments,
                tables.hero_augments,
                list,
            );
        },
    );
}

/** Words in the title row of the augment cards; null without game focus. */
export function readAugmentTitles() {
    return invoke<ScreenWord[] | null>("mayhem_read_titles");
}

/** Champion cards the Player can still choose from; empty when unknown. */
export async function getChampionCards(): Promise<number[]> {
    const ids = await lcuGet<unknown>(
        "lol-lobby-team-builder/champ-select/v1/subset-champion-list",
    ).catch(() => null);
    return Array.isArray(ids)
        ? ids.filter((id): id is number => typeof id === "number")
        : [];
}
