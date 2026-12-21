import { For, JSX, mergeProps, splitProps } from "solid-js";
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
            class={cn(
                "isolate inline-flex items-center rounded-sm border border-line-strong divide-x divide-line-strong overflow-hidden",
                externalProps.class,
            )}
        >
            <For each={props.options}>
                {(option, i) => (
                    <button
                        type="button"
                        aria-pressed={props.selected === option.value}
                        class={cn(
                            "relative inline-flex items-center justify-center rounded-lg px-3 h-8 text-sm font-medium text-neutral-400 transition duration-150 ease-out hover:text-neutral-100 hover:bg-white/[0.04] focus:z-10",
                            {
                                "bg-white/[0.1] text-neutral-50 hover:bg-white/[0.1] shadow-[0_1px_0_rgba(255,255,255,0.06)_inset,0_2px_8px_-2px_rgba(0,0,0,0.6)]":
                                    props.selected === option.value,
                                "h-7 px-2.5 text-xs": props.size === "sm",
                                "ml-0": i() === 0,
                            },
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
