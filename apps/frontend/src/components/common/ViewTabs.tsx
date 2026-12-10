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
            class={cn(
                "bg-primary w-full border-b border-neutral-800",
                props.class,
            )}
        >
            <For each={props.tabs}>
                {(tab) => (
                    <button
                        class={cn(
                            "relative px-4 py-3 text-neutral-500 uppercase font-semibold tracking-wide transition-colors hover:text-neutral-300 after:absolute after:inset-x-3 after:-bottom-px after:h-0.5 after:rounded-full after:bg-transparent after:transition-colors",
                            {
                                "text-neutral-50 hover:text-neutral-50 after:bg-amber-300":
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
