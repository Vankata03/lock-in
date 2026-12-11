import { get, set } from "idb-keyval";
import {
    PatchDiff,
    buildPatchDiff,
    championIdsByKey,
    championSpellsChanged,
    championsToSpellCheck,
    patchDiffKey,
    withSpellCheck,
} from "@draftgap/core/src/patch/diff";
import { ddragonVersionFor } from "@draftgap/core/src/patch/version";
import {
    fetchChampionDetail,
    fetchChampions,
    fetchDdragonVersions,
    fetchItems,
    fetchRunes,
} from "./ddragon";

async function readCached(key: string) {
    try {
        return (await get<PatchDiff>(key)) ?? null;
    } catch {
        return null;
    }
}

async function writeCached(diff: PatchDiff) {
    try {
        await set(patchDiffKey(diff.from, diff.to), diff);
    } catch (e) {
        console.warn("Could not cache the Patch-Changed diff", e);
    }
}

/**
 * The Patch-Changed diff from the data patch to the live patch (game
 * patches, "16.23" → "16.24"). Read from IndexedDB when it was computed
 * before. Null when Data Dragon has no version for one of the patches yet
 * (patch day) or cannot be reached.
 */
export async function loadPatchDiff(
    fromPatch: string,
    toPatch: string,
): Promise<PatchDiff | null> {
    let versions: string[];
    try {
        versions = await fetchDdragonVersions();
    } catch (e) {
        console.warn("Data Dragon versions unavailable", e);
        return null;
    }
    const from = ddragonVersionFor(versions, fromPatch);
    const to = ddragonVersionFor(versions, toPatch);
    if (!from || !to) return null;

    const cached = await readCached(patchDiffKey(from, to));
    if (cached) return cached;

    try {
        const [items0, items1, runes0, runes1, champs0, champs1] =
            await Promise.all([
                fetchItems(from),
                fetchItems(to),
                fetchRunes(from),
                fetchRunes(to),
                fetchChampions(from),
                fetchChampions(to),
            ]);
        const diff = buildPatchDiff({
            from,
            to,
            items: [items0, items1],
            runes: [runes0, runes1],
            champions: [champs0, champs1],
        });
        await writeCached(diff);
        return diff;
    } catch (e) {
        console.warn("Could not build the Patch-Changed diff", e);
        return null;
    }
}

/**
 * Compares abilities for the champions in `wanted` not checked yet, one
 * champion at a time, and returns the extended diff (cached again).
 */
export async function addSpellChecks(
    diff: PatchDiff,
    wanted: string[],
): Promise<PatchDiff> {
    const todo = championsToSpellCheck(diff, wanted);
    if (todo.length === 0) return diff;
    const ids = championIdsByKey(await fetchChampions(diff.to));
    let next = diff;
    for (const key of todo) {
        const id = ids[key];
        if (!id) continue;
        try {
            const [before, after] = await Promise.all([
                fetchChampionDetail(diff.from, id),
                fetchChampionDetail(diff.to, id),
            ]);
            next = withSpellCheck(
                next,
                key,
                championSpellsChanged(before, after),
            );
        } catch (e) {
            // New champion in the live patch, or offline: try again next time.
            console.warn(`Could not compare abilities of ${id}`, e);
        }
    }
    if (next !== diff) await writeCached(next);
    return next;
}
