import { Tabs } from "@kobalte/core";
import { Icon } from "solid-heroicons";
import {
    chartBar,
    informationCircle,
    link,
    queueList,
    tv,
} from "solid-heroicons/outline";
import { createSignal, For, JSX } from "solid-js";
import { Dynamic } from "solid-js/web";
import { createMediaQuery } from "../../hooks/createMediaQuery";
import { useMedia } from "../../hooks/useMedia";
import { DialogContent, DialogTitle } from "../common/Dialog";
import {
    AboutPane,
    AnalysisPane,
    ConnectionsPane,
    OverlayPane,
    SuggestionsPane,
} from "./SettingsPanes";

type Category = {
    id: string;
    label: string;
    /** Label in the narrow tab strip, where space is tight. */
    shortLabel?: string;
    icon: typeof chartBar;
    pane: () => JSX.Element;
    desktopOnly?: boolean;
};

const CATEGORIES: Category[] = [
    {
        id: "analysis",
        label: "Analysis",
        icon: chartBar,
        pane: AnalysisPane,
    },
    {
        id: "suggestions",
        label: "Suggestions",
        shortLabel: "Picks",
        icon: queueList,
        pane: SuggestionsPane,
    },
    {
        id: "connections",
        label: "Connections",
        shortLabel: "Client",
        icon: link,
        pane: ConnectionsPane,
        desktopOnly: true,
    },
    {
        id: "overlay",
        label: "Overlay",
        icon: tv,
        pane: OverlayPane,
        desktopOnly: true,
    },
];

const ABOUT: Category = {
    id: "about",
    label: "About",
    icon: informationCircle,
    pane: AboutPane,
};

// Kept outside the component so reopening settings returns to the last pane.
const [activeCategory, setActiveCategory] = createSignal(CATEGORIES[0].id);

const triggerClass = [
    // Narrow: equal-width tabs, icon over label, gold bar underneath.
    "group relative flex min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-xs font-medium text-neutral-400 outline-offset-[-2px] transition-colors duration-150",
    "hover:bg-white/[0.04] hover:text-neutral-100",
    "data-[selected]:text-neutral-50",
    "before:absolute before:inset-x-3 before:bottom-0 before:h-0.5 before:rounded-full before:bg-secondary before:opacity-0 before:transition-opacity data-[selected]:before:opacity-100",
    // Wide: a vertical rail row, gold bar on the rail's left edge.
    "sm:h-9 sm:w-full sm:flex-row sm:justify-start sm:gap-3 sm:px-3 sm:py-0 sm:text-sm",
    "sm:data-[selected]:bg-white/[0.06]",
    "sm:before:inset-x-auto sm:before:-left-3 sm:before:top-2 sm:before:bottom-2 sm:before:h-auto sm:before:w-[3px] sm:before:rounded-l-none",
].join(" ");

function RailTrigger(props: { category: Category; meta?: string }) {
    return (
        <Tabs.Trigger value={props.category.id} class={triggerClass}>
            <Icon
                path={props.category.icon}
                class="h-5 w-5 shrink-0 text-neutral-500 transition-colors group-hover:text-neutral-300 group-data-[selected]:text-secondary"
            />
            <span class="max-w-full truncate sm:hidden">
                {props.category.shortLabel ?? props.category.label}
            </span>
            <span class="hidden max-w-full truncate sm:inline">
                {props.category.label}
            </span>
            {props.meta && (
                <span class="ml-auto hidden text-xs text-neutral-500 tnum sm:inline">
                    {props.meta}
                </span>
            )}
        </Tabs.Trigger>
    );
}

/** The settings window: a category rail on the left, a scrolling pane. */
export function SettingsWindow() {
    const { isDesktop } = useMedia();
    const isWide = createMediaQuery("(min-width: 640px)");

    const categories = () =>
        CATEGORIES.filter((c) => isDesktop || !c.desktopOnly);
    const all = () => [...categories(), ABOUT];
    const selected = () =>
        all().some((c) => c.id === activeCategory())
            ? activeCategory()
            : all()[0].id;

    return (
        <DialogContent class="flex h-[min(40rem,calc(100%-1.5rem))] w-[calc(100%-1.5rem)] max-w-3xl flex-col gap-0 overflow-hidden p-0 mt-3 sm:mt-0 sm:h-[min(40rem,calc(100%-4rem))]">
            <Tabs.Root
                value={selected()}
                onChange={setActiveCategory}
                orientation={isWide() ? "vertical" : "horizontal"}
                class="flex min-h-0 flex-1 flex-col sm:flex-row"
            >
                <aside class="flex shrink-0 flex-col border-b border-white/[0.06] bg-canvas/50 px-3 pt-4 sm:w-56 sm:border-b-0 sm:border-r sm:pb-3 sm:pt-6">
                    <DialogTitle class="px-3 pb-3 font-display text-lg font-medium leading-6 tracking-[0.01em] text-neutral-100 sm:pb-5">
                        Settings
                    </DialogTitle>
                    <Tabs.List
                        aria-label="Settings categories"
                        class="grid auto-cols-fr grid-flow-col gap-1 sm:flex sm:flex-1 sm:flex-col"
                    >
                        <For each={categories()}>
                            {(category) => <RailTrigger category={category} />}
                        </For>
                        <div class="hidden sm:block sm:flex-1" />
                        <div class="contents sm:block sm:border-t sm:border-white/[0.06] sm:pt-3">
                            <RailTrigger
                                category={ABOUT}
                                meta={`v${APP_VERSION}`}
                            />
                        </div>
                    </Tabs.List>
                </aside>
                <For each={all()}>
                    {(category) => (
                        <Tabs.Content
                            value={category.id}
                            class="min-h-0 flex-1 overflow-y-auto px-4 py-5 outline-offset-[-2px] sm:px-8 sm:py-7"
                        >
                            <Dynamic component={category.pane} />
                        </Tabs.Content>
                    )}
                </For>
            </Tabs.Root>
        </DialogContent>
    );
}
