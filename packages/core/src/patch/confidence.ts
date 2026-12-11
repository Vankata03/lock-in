import type { Confidence } from "../coachless/wpa";

/** One level lower: high → medium, medium → low, low stays low. */
export function lowerConfidence(confidence: Confidence): Confidence {
    if (confidence === "high") return "medium";
    return "low";
}

export type PatchTag = {
    patchChanged: boolean;
    /** The Confidence to show: one level lower when Patch-Changed. */
    displayConfidence: Confidence;
};

/**
 * The tag for one recommendation. Only the shown Confidence changes; WPA,
 * the stored Confidence and the order of options never do.
 */
export function patchTag(
    stat: { id: number; confidence: Confidence },
    changedIds: ReadonlySet<number>,
): PatchTag {
    const patchChanged = changedIds.has(stat.id);
    return {
        patchChanged,
        displayConfidence: patchChanged
            ? lowerConfidence(stat.confidence)
            : stat.confidence,
    };
}

/** Tags every entry in place order; entries are copied, never reordered or changed. */
export function tagPatchChanged<
    T extends { id: number; confidence: Confidence },
>(stats: readonly T[], changedIds: ReadonlySet<number>): (T & PatchTag)[] {
    return stats.map((s) => ({ ...s, ...patchTag(s, changedIds) }));
}

/** Tooltip for a Patch-Changed tag. Patches are display labels, e.g. "26.24". */
export function patchChangedTooltip(livePatch: string, dataPatch: string) {
    return `Stats changed in ${livePatch}; WPA is from ${dataPatch}`;
}
