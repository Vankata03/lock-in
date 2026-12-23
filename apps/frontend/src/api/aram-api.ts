import { invoke, isTauri } from "@tauri-apps/api/core";
import {
    ARAM_STATS_VERSION,
    MIN_ITEM_GAMES,
    buildAramBuild,
    buildAramStats,
    chooseAramBuild,
    patchBefore,
} from "@lockin/core/src/aram/stats";
import { readStore, writeStore } from "./local-store";

/** How long OP.GG's ARAM numbers are used before asking again. */
export const ARAM_CHECK_MS = 6 * 60 * 60 * 1000;

type Cached<T> = { fetchedAt: number; value: T };

/**
 * `load`'s result, cached in the local store. Falls back to an old copy when
 * loading fails, and throws when there is none. Desktop only.
 */
async function cached<T extends { version: number }>(
    storeName: string,
    load: () => Promise<T | null>,
): Promise<T> {
    if (!isTauri()) throw new Error("Only available in the desktop app");
    const stored = await readStore<Cached<T>>(storeName).catch(() => null);
    const old = stored?.value?.version === ARAM_STATS_VERSION ? stored : null;
    if (old && Date.now() - old.fetchedAt < ARAM_CHECK_MS) return old.value;
    try {
        const value = await load();
        if (!value) throw new Error("Unexpected ARAM data");
        await writeStore(storeName, {
            fetchedAt: Date.now(),
            value,
        } satisfies Cached<T>).catch(() => undefined);
        return value;
    } catch (e) {
        if (!old) throw e;
        console.warn("Could not refresh the ARAM data", e);
        return old.value;
    }
}

/** Win rates and tiers of every champion in plain ARAM. */
export function loadAramStats() {
    return cached("aram/stats", async () =>
        buildAramStats(await invoke("opgg_aram")),
    );
}

/**
 * The champion's build on `patch`, or on the patch before while OP.GG has
 * few games with items for the new one.
 */
export function loadAramBuild(championId: number, patch: string) {
    return cached(`aram/build-${championId}`, async () => {
        const fetchBuild = async (from: string) =>
            buildAramBuild(
                championId,
                await invoke("opgg_aram", {
                    champion: championId,
                    patch: from,
                }),
            );
        const build = await fetchBuild(patch);
        if (!build || build.itemGames >= MIN_ITEM_GAMES) return build;
        const older = await invoke("opgg_aram_patches")
            .then((body) => patchBefore(body, patch))
            .then((before) => (before ? fetchBuild(before) : null))
            .catch(() => null);
        return chooseAramBuild(build, older);
    });
}
