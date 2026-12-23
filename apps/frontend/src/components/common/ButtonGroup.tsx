import { For, JSX, mergeProps, splitProps } from "solid-js";
import { SEGMENTS, segment } from "./segments";
import { cn } from "../../utils/style";

export type ButtonGroupOption<T> = {
    label: JSX.Element;
    value: T;
};

interface Props<T> {
    options: readonly ButtonGroupOption<T>[];
    selected: T;
    onChange: (value: T) => void;
    size?: "sm" | "md";
}

export function ButtonGroup<T>(
    _props: Props<T> & Omit<JSX.HTMLAttributes<HTMLDivElement>, "onChange">,
) {
    const mergedProps = mergeProps({ size: "md" }, _props);
    const [props, externalProps] = splitProps(mergedProps, [
        "options",
        "selected",
        "onChange",
        "size",
    ]);
    return (
        <div
            role="group"
            {...externalProps}
            class={cn(SEGMENTS, externalProps.class)}
        >
            <For each={props.options}>
                {(option) => (
                    <button
                        type="button"
                        aria-pressed={props.selected === option.value}
                        class={segment(
                            props.selected === option.value,
                            props.size === "sm" ? "h-6 px-2.5 text-xs" : "",
                        )}
                        onClick={() => props.onChange(option.value)}
                    >
                        {option.label}
                    </button>
                )}
            </For>
        </div>
    );
}
