import { Component, Show } from "solid-js";
import { formatRating, getRatingClass } from "../../utils/rating";
import { Icon } from "solid-heroicons";
import { exclamationTriangle } from "solid-heroicons/solid-mini";
import { tooltip } from "../../directives/tooltip";
import { ratingHeat } from "../../analyst/heat";
// eslint-disable-next-line
tooltip;

type Props = {
    rating: number;
    games?: number;
};

export const RatingText: Component<Props> = (props) => {
    return (
        <span
            class={`relative inline-block min-w-[3.75rem] px-1.5 py-px rounded-sm text-right font-medium tnum ${getRatingClass(props.rating)}`}
            style={{
                "background-color": ratingHeat(props.rating),
            }}
        >
            {formatRating(props.rating)}
            <Show when={props.games !== undefined && props.games < 1000}>
                <div
                    class="absolute top-1/2 -translate-y-1/2 -left-5"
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
                        class="text-amber-300 w-4 h-4"
                    />
                </div>
            </Show>
        </span>
    );
};
