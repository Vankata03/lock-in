import { isTauri } from "@tauri-apps/api/core";
import { readStore, writeStore } from "../api/local-store";
import { STORAGE_KEYS } from "./storage-keys";

/*
 * The Player's settings and favourites. localStorage is what the app reads,
 * but WebView2 can lose it (a cleared profile, or the updater closing the
 * app before a write reaches the disk). So the desktop app also keeps them
 * in a file in the app data folder, and that file wins at startup.
 */

const SAVED_KEYS = [
    STORAGE_KEYS.config,
    STORAGE_KEYS.favouritePicks,
    STORAGE_KEYS.coachlessTier,
    STORAGE_KEYS.keepFlash,
];

type SavedSettings = Record<string, string>;

type Backend = {
    storage: Pick<Storage, "getItem" | "setItem">;
    read: () => Promise<unknown>;
    write: (value: SavedSettings) => Promise<void>;
};

export function createSavedSettings({ storage, read, write }: Backend) {
    let values: SavedSettings = {};
    /** False until the file was read, so a failed read never overwrites it. */
    let canWrite = false;
    let queue = Promise.resolve();

    const writeFile = () => {
        const snapshot = { ...values };
        queue = queue
            .then(() => write(snapshot))
            .catch((e) => console.warn("Could not save the settings file", e));
    };

    /** Copies the file into localStorage. Without a file, starts one from localStorage. */
    const restore = async () => {
        let file: unknown;
        try {
            file = await read();
        } catch (e) {
            console.warn("Could not read the settings file", e);
            return;
        }
        canWrite = true;
        const saved = (file ?? {}) as Record<string, unknown>;
        let missing = false;
        for (const key of SAVED_KEYS) {
            const value = saved[key];
            if (typeof value === "string") {
                values[key] = value;
                storage.setItem(key, value);
                continue;
            }
            const local = storage.getItem(key);
            if (local === null) continue;
            values[key] = local;
            missing = true;
        }
        if (missing) writeFile();
    };

    const save = (key: string, value: string) => {
        try {
            storage.setItem(key, value);
        } catch {
            // Storage unavailable or full: the file still gets the value.
        }
        if (!canWrite || values[key] === value) return;
        values = { ...values, [key]: value };
        writeFile();
    };

    return { restore, save, flush: () => queue };
}

// The dev app shares the app data folder with the installed one but has its
// own localStorage, so it gets its own file.
const STORE_NAME = import.meta.env?.DEV ? "settings-dev" : "settings";

const settings = createSavedSettings({
    storage: {
        getItem: (key) => localStorage.getItem(key),
        setItem: (key, value) => localStorage.setItem(key, value),
    },
    read: () => readStore(STORE_NAME),
    write: (value) => writeStore(STORE_NAME, value),
});

/** Must finish before anything reads the settings; see main.ts. */
export async function restoreSavedSettings() {
    if (isTauri()) await settings.restore();
}

/** Saves one setting to localStorage and, on desktop, to the settings file. */
export const saveSetting = settings.save;

/** Resolves once every setting saved so far is on disk. */
export const flushSavedSettings = settings.flush;
