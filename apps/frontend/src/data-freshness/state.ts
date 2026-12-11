import { createMemo, createRoot, createSignal } from "solid-js";
import type { PatchDiff } from "@draftgap/core/src/patch/diff";
import {
    patchChangedTooltip,
    patchTag,
} from "@draftgap/core/src/patch/confidence";
import { displayPatch } from "@draftgap/core/src/patch/version";
import type { Confidence } from "@draftgap/core/src/coachless/wpa";

/**
 * Data freshness, shared by the sync component and Build Advice: the live
 * patch, the patch the Coachless data comes from, and the Patch-Changed
 * diff between them. Empty until both patches are known and differ.
 */
function createFreshnessState() {
    /** Game patch of the running client, e.g. "16.24". */
    const [livePatch, setLivePatch] = createSignal<string | null>(null);
    /** Coachless data patch label, e.g. "26.23". */
    const [dataPatchLabel, setDataPatchLabel] = createSignal<string | null>(
        null,
    );
    const [diff, setDiff] = createSignal<PatchDiff | null>(null);

    const items = createMemo(() => new Set(diff()?.items ?? []));
    const runes = createMemo(() => new Set(diff()?.runes ?? []));
    const champions = createMemo(() => new Set(diff()?.champions ?? []));

    return {
        livePatch,
        setLivePatch,
        dataPatchLabel,
        setDataPatchLabel,
        diff,
        setDiff,
        items,
        runes,
        champions,
    };
}

export const freshness = createRoot(createFreshnessState);

/** Tooltip text for a Patch-Changed tag; undefined when there is no diff. */
export function patchChangedNote() {
    const live = freshness.livePatch();
    const data = freshness.dataPatchLabel();
    if (!freshness.diff() || !live || !data) return undefined;
    return patchChangedTooltip(displayPatch(live), data);
}

export const itemPatchChanged = (id: number) => freshness.items().has(id);
export const runePatchChanged = (id: number) => freshness.runes().has(id);
export const championPatchChanged = (key: string | undefined) =>
    key !== undefined && freshness.champions().has(key);

/** Tag for one item or rune recommendation. */
export function itemTag(stat: { id: number; confidence: Confidence }) {
    return patchTag(stat, freshness.items());
}
export function runeTag(stat: { id: number; confidence: Confidence }) {
    return patchTag(stat, freshness.runes());
}
