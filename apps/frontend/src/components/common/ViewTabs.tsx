import { For } from "solid-js";
import { cn } from "../../utils/style";

type Props<T> = {
    tabs: readonly {
        value: T;
        label: string;
    }[];
    selected: T;
    onChange: (tab: T) => void;
    class?: string;
    equals?: (a: T, b: T) => boolean;
};

export const ViewTabs = <T,>(props: Props<T>) => {
    return (
        <div
            role="tablist"
            class={cn(
                "inline-flex items-center rounded-sm border border-line-strong divide-x divide-line-strong overflow-hidden",
                props.class,
            )}
        >
            <For each={props.tabs}>
                {(tab) => (
                    <button
                        role="tab"
                        aria-selected={
                            props.equals
                                ? props.equals(tab.value, props.selected)
                                : tab.value === props.selected
                        }
                        class={cn(
                            "relative px-3 h-7 text-sm font-medium text-neutral-400 transition-colors duration-150 ease-out hover:text-neutral-100 hover:bg-white/[0.04]",
                            {
                                "bg-amber-300/[0.12] text-amber-200 hover:text-amber-100 hover:bg-amber-300/[0.16]":
                                    props.equals
                                        ? props.equals(
                                              tab.value,
                                              props.selected,
                                          )
                                        : tab.value === props.selected,
                            },
                        )}
                        onClick={() => props.onChange(tab.value)}
                    >
                        {tab.label}
                    </button>
                )}
            </For>
        </div>
    );
};
