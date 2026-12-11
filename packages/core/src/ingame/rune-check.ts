// Compares the Player's rune page in game (Live Client `activePlayer.fullRunes`)
// with the page saved in the lock-in snapshot.
import type { LiveFullRunes } from "../client/live-client";
import type { RunePageAdvice, RuneSlot } from "../coachless/runes";

export type RuneCheckSlot = RuneSlot | "primaryStyle" | "subStyle";

export type RuneDiff = {
    slot: RuneCheckSlot;
    /** Rune (or tree) id the snapshot has. */
    expected: number;
    /** What the game shows in that position; null when not exposed. */
    actual: number | null;
};

const PRIMARY_SLOTS: RuneSlot[] = ["primary1", "primary2", "primary3"];
const SECONDARY_SLOTS: RuneSlot[] = ["secondaryA", "secondaryB"];
const SHARD_SLOTS: RuneSlot[] = ["offense", "flex", "defense"];

/**
 * Differences between the live page and the saved page; empty when they
 * match. Null when either side is unknown.
 *
 * `generalRunes` is assumed to list keystone, three primary runes, then two
 * secondary runes (needs live check). Primary and secondary runes are
 * compared as sets within their group so the order inside a group does not
 * matter; shards are compared by position. Slots missing from the saved page
 * are skipped.
 */
export function compareRunes(
    live: LiveFullRunes | null | undefined,
    page: RunePageAdvice | null | undefined,
): RuneDiff[] | null {
    if (!live || !page) return null;
    const expected = new Map(page.picks.map((p) => [p.slot, p.stat.id]));
    const diffs: RuneDiff[] = [];

    const keystone = expected.get("keystone");
    const liveKeystone = live.keystone?.id ?? live.generalRunes[0]?.id ?? null;
    if (keystone !== undefined && keystone !== liveKeystone)
        diffs.push({
            slot: "keystone",
            expected: keystone,
            actual: liveKeystone,
        });

    const primaryTree = live.primaryRuneTree?.id ?? null;
    if (primaryTree !== null && primaryTree !== page.primaryStyleId)
        diffs.push({
            slot: "primaryStyle",
            expected: page.primaryStyleId,
            actual: primaryTree,
        });
    const subTree = live.secondaryRuneTree?.id ?? null;
    if (subTree !== null && subTree !== page.subStyleId)
        diffs.push({
            slot: "subStyle",
            expected: page.subStyleId,
            actual: subTree,
        });

    const general = live.generalRunes.map((r) => r.id);
    const compareGroup = (slots: RuneSlot[], offset: number) => {
        const actualGroup = general.slice(offset, offset + slots.length);
        if (actualGroup.length === 0) return;
        const actualSet = new Set(actualGroup);
        const expectedSet = new Set(
            slots.map((s) => expected.get(s)).filter((id) => id !== undefined),
        );
        // Live runes in this group that the page does not have, in order.
        const extra = actualGroup.filter((id) => !expectedSet.has(id));
        for (const slot of slots) {
            const id = expected.get(slot);
            if (id === undefined || actualSet.has(id)) continue;
            diffs.push({ slot, expected: id, actual: extra.shift() ?? null });
        }
    };
    compareGroup(PRIMARY_SLOTS, 1);
    compareGroup(SECONDARY_SLOTS, 4);

    SHARD_SLOTS.forEach((slot, i) => {
        const id = expected.get(slot);
        const actual = live.statRunes[i]?.id;
        if (id === undefined || actual === undefined || actual === id) return;
        diffs.push({ slot, expected: id, actual });
    });

    return diffs;
}
