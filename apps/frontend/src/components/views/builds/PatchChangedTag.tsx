import { Component, Show } from "solid-js";
import type { Confidence } from "@lockin/core/src/coachless/wpa";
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
                    "font-body rounded-full bg-amber-300/20 text-amber-200 px-1.5 text-[11px] leading-4 whitespace-nowrap",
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
