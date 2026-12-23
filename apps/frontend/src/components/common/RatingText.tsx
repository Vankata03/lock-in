import { Component, Show } from "solid-js";
import { formatRating, getRatingClass } from "../../utils/rating";
import { Icon } from "solid-heroicons";
import { exclamationTriangle } from "solid-heroicons/solid-mini";
import { tooltip } from "../../directives/tooltip";
import { ratingHeat } from "../../shell/heat";
// eslint-disable-next-line
tooltip;

type Props = {
    rating: number;
    games?: number;
};

export const RatingText: Component<Props> = (props) => {
    return (
        // The warning sits in the flow, left of the number, so it can never
        // overlap the cell before it (it used to hang outside at -left-5).
        <span class="inline-flex items-center justify-end gap-1">
            <Show when={props.games !== undefined && props.games < 1000}>
                <span
                    class="shrink-0 grid place-items-center"
                    // @ts-ignore
                    use:tooltip={{
                        content:
                            "This winrate might not be accurate due to the small sample size of " +
                            Math.ceil(props.games!) +
                            " games",
                    }}
                >
                    <Icon
                        path={exclamationTriangle}
                        class="text-amber-300 w-[1.125rem] h-[1.125rem]"
                    />
                </span>
            </Show>
            <span
                class={`inline-block min-w-[4.25rem] px-2.5 py-0.5 rounded-full text-right font-semibold tnum ${getRatingClass(props.rating)}`}
                style={{
                    "background-color": ratingHeat(props.rating),
                }}
            >
                {formatRating(props.rating)}
            </span>
        </span>
    );
};
