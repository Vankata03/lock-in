import { describe, expect, test } from "bun:test";
import { itemBookFromDdragon } from "@lockin/core/src/overlay/items";
import { createItemOrderRecorder } from "./item-order-recorder";

const book = itemBookFromDdragon({
    3031: { gold: { total: 3500 } },
    3095: { gold: { total: 3200 } },
});
const settle = () => new Promise((r) => setTimeout(r, 0));

function memoryStore(initial?: unknown) {
    const writes: unknown[] = [];
    let failReads = 0;
    return {
        writes,
        failNextRead: () => failReads++,
        read: async () => {
            if (failReads-- > 0) throw new Error("busy");
            return writes.at(-1) ?? initial ?? null;
        },
        write: async (_: string, value: unknown) => void writes.push(value),
    };
}

describe("createItemOrderRecorder", () => {
    test("writes only when the order changes", async () => {
        const store = memoryStore();
        const record = createItemOrderRecorder(store);
        record(1, [3095], 700, book);
        await settle();
        for (const t of [701, 702, 703]) record(1, [3095], t, book);
        record(1, [3095, 3031], 1200, book);
        await settle();
        expect(store.writes).toHaveLength(2);
        expect(store.writes.at(-1)).toMatchObject({
            items: [{ id: 3095 }, { id: 3031 }],
        });
    });

    test("continues the stored order after a reopen, also after a failed read", async () => {
        const store = memoryStore({
            version: 1,
            gameId: 1,
            complete: true,
            items: [{ id: 3095, time: 700 }],
        });
        store.failNextRead();
        const error = console.error;
        console.error = () => {};
        const record = createItemOrderRecorder(store);
        for (let i = 0; i < 3; i++) {
            record(1, [3095, 3031], 1300 + i, book);
            await settle();
        }
        console.error = error;
        expect(store.writes).toHaveLength(1);
        expect(store.writes[0]).toMatchObject({
            complete: true,
            items: [
                { id: 3095, time: 700 },
                { id: 3031, time: 1302 },
            ],
        });
    });
});
