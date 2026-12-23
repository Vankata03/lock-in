import { Component, JSX, Show } from "solid-js";

/**
 * A difference with an arrow at the side that is ahead. Both sides keep room
 * for the arrow, so the number is always in the middle.
 */
export const Lead: Component<{
    /** Undefined when the two sides are even: no arrow. */
    side: "left" | "right" | undefined;
    /** Colour of the side that is ahead. */
    color: string;
    children: JSX.Element;
}> = (props) => (
    <div class="relative px-[19px] text-center">
        {props.children}
        <Show when={props.side}>
            <svg
                class="absolute top-1/2 h-2.5 w-[7px] -translate-y-1/2"
                classList={{
                    "left-[7px]": props.side === "left",
                    "right-[7px] -scale-x-100": props.side === "right",
                }}
                viewBox="0 0 7 10"
                aria-hidden="true"
            >
                <path d="M7 0 L0 5 L7 10 Z" fill={props.color} />
            </svg>
        </Show>
    </div>
);
