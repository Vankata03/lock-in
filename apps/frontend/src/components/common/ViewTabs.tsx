import { For } from "solid-js";
import { SEGMENTS, segment } from "./segments";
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
        <div role="tablist" class={cn(SEGMENTS, props.class)}>
            <For each={props.tabs}>
                {(tab) => (
                    <button
                        role="tab"
                        aria-selected={
                            props.equals
                                ? props.equals(tab.value, props.selected)
                                : tab.value === props.selected
                        }
                        class={segment(
                            props.equals
                                ? props.equals(tab.value, props.selected)
                                : tab.value === props.selected,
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
