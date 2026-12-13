/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import { STORAGE_KEYS, migrateLegacyStorageKeys } from "./storage-keys";

function memoryStorage(initial: Record<string, string>) {
    const data = new Map(Object.entries(initial));
    return {
        data,
        storage: {
            getItem: (k: string) => data.get(k) ?? null,
            setItem: (k: string, v: string) => void data.set(k, v),
            removeItem: (k: string) => void data.delete(k),
        } as Storage,
    };
}

describe("migrateLegacyStorageKeys", () => {
    test("moves DraftGap and WPA Helper values to the current keys", () => {
        const { data, storage } = memoryStorage({
            "draftgap-config": '{"theme":"dark"}',
            "wpa-helper.keep-flash": "false",
        });
        migrateLegacyStorageKeys(storage);
        expect(Object.fromEntries(data)).toEqual({
            [STORAGE_KEYS.config]: '{"theme":"dark"}',
            [STORAGE_KEYS.keepFlash]: "false",
        });
    });

    test("never overwrites a value already under the current key", () => {
        const { data, storage } = memoryStorage({
            "draftgap-config": "old",
            [STORAGE_KEYS.config]: "new",
        });
        migrateLegacyStorageKeys(storage);
        expect(Object.fromEntries(data)).toEqual({
            [STORAGE_KEYS.config]: "new",
        });
    });
});
