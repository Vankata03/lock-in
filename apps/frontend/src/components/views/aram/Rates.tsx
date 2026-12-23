import { Component, Show } from "solid-js";
import type { MayhemRate } from "@lockin/core/src/mayhem/stats";

const percent = (v: number) => `${(v * 100).toFixed(1)}%`;

/** Pick rate first: it orders the lists. */
export const Rates: Component<{ rate: MayhemRate }> = (props) => (
    <span
        class="tnum text-left text-xs leading-tight text-neutral-400"
        title={`${props.rate.games.toLocaleString()} games, ${props.rate.confidence} confidence`}
    >
        <span class="block text-neutral-200">
            {percent(props.rate.pickRate)} pick
        </span>
        <span class="block">{percent(props.rate.winRate)} win</span>
        <Show when={props.rate.confidence !== "high"}>
            <span class="block text-amber-200/80">
                {props.rate.confidence} confidence
            </span>
        </Show>
    </span>
);
