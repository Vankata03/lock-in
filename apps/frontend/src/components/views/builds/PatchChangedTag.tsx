import { Component, Show } from "solid-js";
import type { Confidence } from "@draftgap/core/src/coachless/wpa";
import { patchChangedNote } from "../../../data-freshness/state";
import { cn } from "../../../utils/style";

const LABEL: Record<Confidence, string> = {
    high: "High",
    medium: "Medium",
    low: "Low",
};

/**
 * "Patch-Changed" tag for an item or rune whose stats changed since the
 * patch the WPA comes from, with the lowered Confidence next to it.
 */
export const PatchChangedTag: Component<{
    confidence: Confidence;
    displayConfidence: Confidence;
    /** Tag only, without the Confidence label (tight spots). */
    compact?: boolean;
    class?: string;
}> = (props) => {
    const title = () =>
        `${patchChangedNote() ?? "Stats changed since the data patch"}. Confidence lowered from ${props.confidence} to ${props.displayConfidence}.`;
    // Two separate pieces so a narrow row can wrap the label to a new line.
    return (
        <>
            <span
                class={cn(
                    "font-body rounded bg-amber-500/15 text-amber-300 ring-1 ring-inset ring-amber-400/30 px-1 text-[10px] leading-4 whitespace-nowrap",
                    props.class,
                )}
                title={title()}
            >
                Patch-Changed
            </span>
            <Show when={!props.compact}>
                <span
                    class="font-body text-[10px] leading-4 text-neutral-400 whitespace-nowrap"
                    title={title()}
                >
                    {LABEL[props.displayConfidence]} confidence
                </span>
            </Show>
        </>
    );
};
