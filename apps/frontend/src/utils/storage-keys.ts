// localStorage keys. Importing this module also moves values saved under the
// app's earlier names (DraftGap, then WPA Helper) to the current keys, so
// import it before anything reads localStorage.

export const STORAGE_KEYS = {
    config: "lockin.config",
    favouritePicks: "lockin.favourite-picks",
    importFavouritesLastAsked: "lockin.import-favourites-last-asked",
    coachlessTier: "lockin.coachless-tier",
    keepFlash: "lockin.keep-flash",
    coachlessPrewarm: "lockin.coachless-prewarm",
} as const;

const LEGACY_KEYS: [legacy: string, current: string][] = [
    ["draftgap-config", STORAGE_KEYS.config],
    ["draftgap-favourite-picks", STORAGE_KEYS.favouritePicks],
    [
        "draftgap-import-favourites-last-asked",
        STORAGE_KEYS.importFavouritesLastAsked,
    ],
    ["wpa-helper.coachless-tier", STORAGE_KEYS.coachlessTier],
    ["wpa-helper.keep-flash", STORAGE_KEYS.keepFlash],
    ["wpa-helper.coachless-prewarm", STORAGE_KEYS.coachlessPrewarm],
];

export function migrateLegacyStorageKeys(storage: Storage) {
    for (const [legacy, current] of LEGACY_KEYS) {
        try {
            const value = storage.getItem(legacy);
            if (value === null) continue;
            if (storage.getItem(current) === null) {
                storage.setItem(current, value);
            }
            storage.removeItem(legacy);
        } catch {
            // Storage unavailable or full: keep the legacy value for next time.
        }
    }
}

try {
    migrateLegacyStorageKeys(localStorage);
} catch {
    // No localStorage (tests, blocked storage): nothing to migrate.
}
