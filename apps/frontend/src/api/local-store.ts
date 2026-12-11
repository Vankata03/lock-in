import { invoke, isTauri } from "@tauri-apps/api/core";

/*
 * JSON files under the app data folder (`<app data>/store/<name>.json`).
 * A name is `entry` or `folder/entry`, each part `[a-z0-9][a-z0-9_-]{0,63}`,
 * e.g. `games/1234567890`. Desktop only: outside it reads give null, lists
 * are empty and writes throw.
 */

/** The stored value, or null when the entry does not exist. */
export async function readStore<T>(name: string): Promise<T | null> {
    if (!isTauri()) return null;
    return (await invoke("local_store_read", { name })) as T | null;
}

/** Creates or replaces an entry. The write is atomic. */
export async function writeStore(name: string, value: unknown) {
    if (!isTauri())
        throw new Error("Local store is only available in the desktop app");
    await invoke("local_store_write", { name, value });
}

/** Names of entries starting with `prefix` (e.g. `games/`), sorted. */
export async function listStore(prefix = ""): Promise<string[]> {
    if (!isTauri()) return [];
    return (await invoke("local_store_list", { prefix })) as string[];
}
