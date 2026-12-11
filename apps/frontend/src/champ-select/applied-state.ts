import { createRoot, createSignal } from "solid-js";

/**
 * What the Player has sent to the League client in this app session, so
 * champion select can remind them of what is still missing. Kept in memory
 * only; the client itself is not read back.
 */
const state = createRoot(() => {
    const [itemSetSaved, setItemSetSaved] = createSignal<
        Record<number, number>
    >({});
    return { itemSetSaved, setItemSetSaved };
});

/** Called by `applyItemSet` after the item set was written. */
export function recordItemSetSaved(championIds: number[], at = Date.now()) {
    state.setItemSetSaved((prev) => {
        const next = { ...prev };
        for (const id of championIds) next[id] = at;
        return next;
    });
}

/** When the item set for this champion was last saved (epoch ms); reactive. */
export function itemSetSavedAt(championId: number): number | undefined {
    return state.itemSetSaved()[championId];
}

const firstSeen = new Map<number, number>();

/** When this app first saw the champion select of `gameId` (epoch ms). */
export function champSelectStartedAt(gameId: number) {
    let at = firstSeen.get(gameId);
    if (at === undefined) {
        at = Date.now();
        firstSeen.set(gameId, at);
    }
    return at;
}
