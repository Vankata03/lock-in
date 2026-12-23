import { For, onCleanup, onMount } from "solid-js";
import { SEGMENTS, segment } from "../components/common/segments";
import { cn } from "../utils/style";

type Props<T extends string> = {
    tabs: readonly { value: T; label: string }[];
    selected: T;
    onChange: (tab: T) => void;
};

/**
 * The view tabs in the header. The number keys switch views; each tab names
 * its key in its tooltip.
 */
export function WorkspaceBar<T extends string>(props: Props<T>) {
    // Number keys switch views, unless the player is typing or a dialog is open.
    onMount(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
            const target = e.target as HTMLElement | null;
            if (
                target?.closest(
                    "input, textarea, select, [contenteditable=''], [contenteditable='true']",
                ) ||
                document.querySelector("[role='dialog']")
            )
                return;
            const tab = props.tabs[Number(e.key) - 1];
            if (!tab) return;
            e.preventDefault();
            props.onChange(tab.value);
        };
        window.addEventListener("keydown", onKey);
        onCleanup(() => window.removeEventListener("keydown", onKey));
    });

    return (
        <div role="tablist" class={cn(SEGMENTS, "p-1")}>
            <For each={props.tabs}>
                {(tab, i) => (
                    <button
                        role="tab"
                        data-view-tab={tab.value}
                        aria-selected={tab.value === props.selected}
                        aria-keyshortcuts={String(i() + 1)}
                        title={`${tab.label} (${i() + 1})`}
                        class={segment(
                            tab.value === props.selected,
                            "h-8 px-3.5 text-base xl:px-4",
                        )}
                        onClick={() => props.onChange(tab.value)}
                    >
                        {tab.label}
                    </button>
                )}
            </For>
        </div>
    );
}
