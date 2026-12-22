import { For, onCleanup, onMount } from "solid-js";
import { cn } from "../utils/style";

type Props<T extends string> = {
    tabs: readonly { value: T; label: string }[];
    selected: T;
    onChange: (tab: T) => void;
};

/**
 * Tab strip of the workspace pane. The number keys switch views; each tab
 * shows its key. Win chance lives in the team headers, not here.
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
        <div class="shrink-0 h-11 flex items-stretch justify-between gap-4 border-b border-line pl-1 pr-3">
            <div role="tablist" class="flex items-stretch">
                <For each={props.tabs}>
                    {(tab, i) => (
                        <button
                            role="tab"
                            data-view-tab={tab.value}
                            aria-selected={tab.value === props.selected}
                            aria-keyshortcuts={String(i() + 1)}
                            title={`${tab.label} (${i() + 1})`}
                            class={cn(
                                "group relative flex items-center gap-2 px-3 text-base font-medium text-neutral-400 transition-colors duration-150 hover:text-neutral-100",
                                "after:absolute after:inset-x-2 after:bottom-[-1px] after:h-0.5 after:bg-transparent after:transition-colors",
                                tab.value === props.selected &&
                                    "text-neutral-50 after:bg-amber-300",
                            )}
                            onClick={() => props.onChange(tab.value)}
                        >
                            {tab.label}
                            <kbd
                                class={cn(
                                    "hidden lg:grid place-items-center min-w-4 h-4 px-1 rounded-sm border border-line text-[0.6875rem] leading-none font-sans text-neutral-500 transition-colors group-hover:text-neutral-300",
                                    tab.value === props.selected &&
                                        "text-neutral-300 border-line-strong",
                                )}
                                aria-hidden="true"
                            >
                                {i() + 1}
                            </kbd>
                        </button>
                    )}
                </For>
            </div>
        </div>
    );
}
