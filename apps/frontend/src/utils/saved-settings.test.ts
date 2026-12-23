import { expect, test } from "bun:test";
import { createSavedSettings } from "./saved-settings";
import { STORAGE_KEYS } from "./storage-keys";

const FAVOURITES = STORAGE_KEYS.favouritePicks;

function setup(
    local: Record<string, string>,
    file: unknown,
    readFails = false,
) {
    const state = { local: { ...local }, file };
    const settings = createSavedSettings({
        storage: {
            getItem: (key) => state.local[key] ?? null,
            setItem: (key, value) => {
                state.local[key] = value;
            },
        },
        read: async () => {
            if (readFails) throw new Error("locked");
            return state.file;
        },
        write: async (value) => {
            state.file = value;
        },
    });
    return { state, settings };
}

test("favourites come back after localStorage is lost", async () => {
    const { state, settings } = setup({}, { [FAVOURITES]: '["222:3"]' });
    await settings.restore();
    expect(state.local[FAVOURITES]).toBe('["222:3"]');
});

test("the first start copies existing favourites into the file", async () => {
    const { state, settings } = setup({ [FAVOURITES]: '["222:3"]' }, null);
    await settings.restore();
    await settings.flush();
    expect(state.file).toEqual({ [FAVOURITES]: '["222:3"]' });
});

test("a change reaches both localStorage and the file", async () => {
    const { state, settings } = setup({}, { [FAVOURITES]: '["222:3"]' });
    await settings.restore();
    settings.save(FAVOURITES, "[]");
    settings.save(FAVOURITES, '["51:3"]');
    await settings.flush();
    expect(state.local[FAVOURITES]).toBe('["51:3"]');
    expect(state.file).toEqual({ [FAVOURITES]: '["51:3"]' });
});

test("a failed read never overwrites the file", async () => {
    const file = { [FAVOURITES]: '["222:3"]' };
    const { state, settings } = setup({}, file, true);
    await settings.restore();
    settings.save(FAVOURITES, "[]");
    await settings.flush();
    expect(state.file).toEqual(file);
});
