import { Component } from "solid-js";
import type { Tier } from "@lockin/core/src/mayhem/stats";
import { cn } from "../../../utils/style";

export const TierLabel: Component<{ tier: Tier }> = (props) => (
    <span
        class={cn(
            "font-semibold text-neutral-400",
            props.tier === "S" && "text-amber-300",
            props.tier === "A" && "text-amber-200/80",
            props.tier === "B" && "text-neutral-200",
        )}
        title={`Tier ${props.tier}, by win rate among all champions`}
    >
        {props.tier}
    </span>
);
