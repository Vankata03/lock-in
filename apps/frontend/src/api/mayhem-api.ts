import { invoke, isTauri } from "@tauri-apps/api/core";
import {
    MAYHEM_STATS_VERSION,
    MAYHEM_TABLES,
    buildMayhemStats,
    parseMayhemRelease,
    type MayhemStats,
    type MayhemTable,
} from "@lockin/core/src/mayhem/stats";
import { lcuGet } from "./lcu-api";
import { readStore, writeStore } from "./local-store";

/** How often to ask whether the dataset has a new release. */
export const MAYHEM_CHECK_MS = 6 * 60 * 60 * 1000;
const STORE_NAME = "mayhem/stats";

type CachedStats = { checkedAt: number; stats: MayhemStats };

/**
 * ARAM: Mayhem statistics, from the local cache unless the dataset has a
 * newer release. Falls back to the cached copy when the download fails, and
 * throws when there is none. Desktop only.
 */
export async function loadMayhemStats(): Promise<MayhemStats> {
    if (!isTauri()) throw new Error("Only available in the desktop app");
    const stored = await readStore<CachedStats>(STORE_NAME).catch(() => null);
    const cached =
        stored?.stats?.version === MAYHEM_STATS_VERSION ? stored : null;
    if (cached && Date.now() - cached.checkedAt < MAYHEM_CHECK_MS)
        return cached.stats;

    try {
        const release = parseMayhemRelease(await invoke("mayhem_latest"));
        if (!release) throw new Error("Unexpected Mayhem release data");
        const stats =
            cached?.stats.seq === release.seq
                ? cached.stats
                : buildMayhemStats(
                      release,
                      Object.fromEntries(
                          await Promise.all(
                              MAYHEM_TABLES.map(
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
                      ) as Record<MayhemTable, unknown>,
                  );
        if (!stats) throw new Error("Unexpected Mayhem champion data");
        await writeStore(STORE_NAME, {
            checkedAt: Date.now(),
            stats,
        } satisfies CachedStats).catch(() => undefined);
        return stats;
    } catch (e) {
        if (!cached) throw e;
        console.warn("Could not refresh the Mayhem data", e);
        return cached.stats;
    }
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
