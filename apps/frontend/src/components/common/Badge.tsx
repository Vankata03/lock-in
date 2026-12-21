import { Component, ComponentProps } from "solid-js";
import { JSX } from "solid-js/jsx-runtime";
import { Dynamic } from "solid-js/web";
import { cn } from "../../utils/style";

type BadgeElement = "a" | "button" | "div" | "span";
type Props<T extends BadgeElement = BadgeElement> = {
    children: JSX.Element;
    theme: "primary" | "secondary";
    as?: T;
} & ComponentProps<T>;

export const Badge: Component<Props> = (props) => {
    const themeClass = () =>
        ({
            secondary:
                "bg-white/[0.06] text-neutral-200 ring-1 ring-inset ring-white/[0.08]",
            primary:
                "bg-amber-300/15 text-amber-200 ring-1 ring-inset ring-amber-300/30 font-semibold",
        })[props.theme];

    return (
        <Dynamic
            {...props}
            component={props.as ?? "span"}
            class={cn(
                "inline-flex justify-center items-center gap-1 rounded-sm px-2 py-0.5 text-xs font-medium",
                themeClass(),
                props.class,
            )}
        >
            {props.children}
        </Dynamic>
    );
};
