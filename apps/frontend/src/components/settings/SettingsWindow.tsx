import { Tabs } from "@kobalte/core";
import { useDialogContext } from "@kobalte/core/dialog";
import { Icon } from "solid-heroicons";
import {
    chartBar,
    informationCircle,
    link,
    queueList,
    tv,
    viewColumns,
} from "solid-heroicons/outline";
import { createMemo, createSignal, For, JSX, Show } from "solid-js";
import { Dynamic } from "solid-js/web";
import { createMediaQuery } from "../../hooks/createMediaQuery";
import { useMedia } from "../../hooks/useMedia";
import { cn } from "../../utils/style";
import { Button } from "../common/Button";
import { DialogContent, DialogTitle } from "../common/Dialog";
import {
    AboutPane,
    AnalysisPane,
    AppearancePane,
    ConnectionsPane,
    OverlayPane,
    SuggestionsPane,
} from "./SettingsPanes";
import { SettingsSearchField } from "./SettingsSearchField";
import {
    createMatchScope,
    MatchScope,
    SettingsCategoryContext,
    SettingsSearchContext,
} from "./settings-search";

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
        id: "appearance",
        label: "Appearance",
        shortLabel: "Layout",
        icon: viewColumns,
        pane: AppearancePane,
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
    "group relative flex min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-xs font-medium text-neutral-400 outline-offset-[-2px] transition-[color,background-color,opacity] duration-150",
    "hover:bg-white/[0.04] hover:text-neutral-100",
    "data-[selected]:text-neutral-50",
    // Categories without search matches fade back.
    "data-[dim]:opacity-40",
    "before:absolute before:inset-x-3 before:bottom-0 before:h-0.5 before:rounded-full before:bg-secondary before:opacity-0 before:transition-opacity data-[selected]:before:opacity-100",
    // Wide: a vertical rail row, gold bar on the rail's left edge.
    "sm:h-9 sm:w-full sm:flex-row sm:justify-start sm:gap-3 sm:px-3 sm:py-0 sm:text-sm",
    "sm:data-[selected]:bg-white/[0.06]",
    "sm:before:inset-x-auto sm:before:-left-3 sm:before:top-2 sm:before:bottom-2 sm:before:h-auto sm:before:w-[3px] sm:before:rounded-l-none",
].join(" ");

type RailTriggerProps = {
    category: Category;
    /** Match count while searching, otherwise undefined. */
    count?: number;
    meta?: string;
    onClick: () => void;
};

function RailTrigger(props: RailTriggerProps) {
    const searching = () => props.count !== undefined;
    return (
        <Tabs.Trigger
            value={props.category.id}
            class={cn(
                triggerClass,
                // While searching the rail shows counts, not a selection.
                searching() &&
                    "data-[selected]:text-neutral-400 data-[selected]:before:opacity-0 sm:data-[selected]:bg-transparent",
            )}
            data-dim={props.count === 0 ? "" : undefined}
            onClick={() => props.onClick()}
        >
            <Icon
                path={props.category.icon}
                class={cn(
                    "h-5 w-5 shrink-0 text-neutral-500 transition-colors group-hover:text-neutral-300",
                    !searching() && "group-data-[selected]:text-secondary",
                )}
            />
            <span class="max-w-full truncate sm:hidden">
                {props.category.shortLabel ?? props.category.label}
            </span>
            <span class="hidden max-w-full truncate sm:inline">
                {props.category.label}
            </span>
            <Show
                when={searching()}
                fallback={
                    props.meta && (
                        <span class="ml-auto hidden text-xs text-neutral-500 tnum sm:inline">
                            {props.meta}
                        </span>
                    )
                }
            >
                <Show when={props.count}>
                    <span
                        aria-hidden="true"
                        class="absolute right-1.5 top-1 min-w-4 rounded-full bg-white/[0.08] px-1 text-center text-[11px] font-medium leading-4 text-neutral-200 tnum sm:static sm:ml-auto sm:min-w-5 sm:px-1.5 sm:text-xs sm:leading-5"
                    >
                        {props.count}
                    </span>
                </Show>
                <span class="sr-only">
                    , {props.count === 1 ? "1 match" : `${props.count} matches`}
                </span>
            </Show>
        </Tabs.Trigger>
    );
}

/** Hands the enclosing dialog's `close` to the settings window. */
function CaptureDialogClose(props: { onReady: (close: () => void) => void }) {
    const dialog = useDialogContext();
    // Called once on mount; the callback never changes.
    // eslint-disable-next-line solid/reactivity
    props.onReady(() => dialog.close());
    return null;
}

function plural(count: number, word: string) {
    return `${count} ${word}${count === 1 ? "" : "s"}`;
}

/**
 * The settings window: a search field and category rail on the left, a
 * scrolling pane on the right. While a query is active the pane lists the
 * matching rows of every category instead of the selected one.
 */
export function SettingsWindow() {
    const { isDesktop } = useMedia();
    const isWide = createMediaQuery("(min-width: 640px)");
    const [query, setQuery] = createSignal("");
    const searching = () => query().trim() !== "";
    let searchInput: HTMLInputElement | undefined;
    let root: HTMLDivElement | undefined;
    let closeDialog: (() => void) | undefined;

    const categories = () =>
        CATEGORIES.filter((c) => isDesktop || !c.desktopOnly);
    const all = () => [...categories(), ABOUT];
    const selected = () =>
        all().some((c) => c.id === activeCategory())
            ? activeCategory()
            : all()[0].id;

    const scopes: Record<string, MatchScope> = Object.fromEntries(
        [...CATEGORIES, ABOUT].map((c) => [c.id, createMatchScope()]),
    );
    const total = createMemo(() =>
        all().reduce((sum, c) => sum + scopes[c.id].count(), 0),
    );

    /** Leave search and show a category, keeping focus on its rail tab. */
    const openCategory = (id: string) => {
        setActiveCategory(id);
        setQuery("");
        requestAnimationFrame(() =>
            root
                ?.querySelector<HTMLElement>(
                    '[role="tab"][aria-selected="true"]',
                )
                ?.focus(),
        );
    };

    const clearSearch = () => {
        setQuery("");
        searchInput?.focus();
    };

    const onKeyDown = (e: KeyboardEvent) => {
        const target = e.target as HTMLElement;
        const typing =
            target instanceof HTMLInputElement ||
            target instanceof HTMLTextAreaElement;
        const findShortcut =
            (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f";
        if (findShortcut || (e.key === "/" && !typing)) {
            e.preventDefault();
            searchInput?.focus();
            searchInput?.select();
        }
    };

    const categoryContext = (id: string) => ({
        scope: scopes[id],
        open: () => openCategory(id),
    });

    return (
        <DialogContent
            class="flex h-[min(40rem,calc(100%-1.5rem))] w-[calc(100%-1.5rem)] max-w-3xl flex-col gap-0 overflow-hidden p-0 mt-3 sm:mt-0 sm:h-[min(40rem,calc(100%-4rem))]"
            onKeyDown={onKeyDown}
            onEscapeKeyDown={(e) => {
                // The first Esc clears the search, the next closes settings.
                if (query() !== "") {
                    e.preventDefault();
                    clearSearch();
                }
            }}
        >
            <CaptureDialogClose onReady={(close) => (closeDialog = close)} />
            <SettingsSearchContext.Provider value={{ query, searching }}>
                <Tabs.Root
                    ref={root}
                    value={selected()}
                    onChange={setActiveCategory}
                    orientation={isWide() ? "vertical" : "horizontal"}
                    class="flex min-h-0 flex-1 flex-col sm:flex-row"
                >
                    <aside class="flex shrink-0 flex-col border-b border-white/[0.06] bg-canvas/50 px-3 pt-4 sm:w-56 sm:border-b-0 sm:border-r sm:pb-3 sm:pt-6">
                        <DialogTitle class="px-3 pb-3 font-display text-lg font-medium leading-6 tracking-[0.01em] text-neutral-100 sm:pb-4">
                            Settings
                        </DialogTitle>
                        <div class="pb-3 sm:pb-4">
                            <SettingsSearchField
                                value={query()}
                                onInput={setQuery}
                                ref={(el) => (searchInput = el)}
                            />
                        </div>
                        <Tabs.List
                            aria-label="Settings categories"
                            onKeyDown={(e: KeyboardEvent) => {
                                // Kobalte's tab list swallows Esc, so apply
                                // the dialog's Esc rule here as well.
                                if (e.key !== "Escape") return;
                                e.preventDefault();
                                if (query() !== "") clearSearch();
                                else closeDialog?.();
                            }}
                            class="grid auto-cols-fr grid-flow-col gap-1 sm:flex sm:flex-1 sm:flex-col"
                        >
                            <For each={categories()}>
                                {(category) => (
                                    <RailTrigger
                                        category={category}
                                        count={
                                            searching()
                                                ? scopes[category.id].count()
                                                : undefined
                                        }
                                        onClick={() =>
                                            searching() &&
                                            openCategory(category.id)
                                        }
                                    />
                                )}
                            </For>
                            <div class="hidden sm:block sm:flex-1" />
                            <div class="contents sm:block sm:border-t sm:border-white/[0.06] sm:pt-3">
                                <RailTrigger
                                    category={ABOUT}
                                    meta={`v${APP_VERSION}`}
                                    count={
                                        searching()
                                            ? scopes[ABOUT.id].count()
                                            : undefined
                                    }
                                    onClick={() =>
                                        searching() && openCategory(ABOUT.id)
                                    }
                                />
                            </div>
                        </Tabs.List>
                    </aside>

                    <p role="status" aria-live="polite" class="sr-only">
                        {searching()
                            ? total() > 0
                                ? `${plural(total(), "setting")} found`
                                : "No settings found"
                            : ""}
                    </p>

                    <Show
                        when={searching()}
                        fallback={
                            <For each={all()}>
                                {(category) => (
                                    <Tabs.Content
                                        value={category.id}
                                        class="min-h-0 flex-1 overflow-y-auto px-4 py-5 outline-offset-[-2px] sm:px-8 sm:py-7"
                                    >
                                        <SettingsCategoryContext.Provider
                                            value={categoryContext(category.id)}
                                        >
                                            <Dynamic
                                                component={category.pane}
                                            />
                                        </SettingsCategoryContext.Provider>
                                    </Tabs.Content>
                                )}
                            </For>
                        }
                    >
                        <div
                            role="region"
                            aria-label="Search results"
                            class="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-8 sm:py-7"
                        >
                            <div class="flex flex-col gap-8">
                                <For each={all()}>
                                    {(category) => (
                                        <SettingsCategoryContext.Provider
                                            value={categoryContext(category.id)}
                                        >
                                            <Dynamic
                                                component={category.pane}
                                            />
                                        </SettingsCategoryContext.Provider>
                                    )}
                                </For>
                            </div>
                            <Show when={total() === 0}>
                                <div class="flex flex-col items-start gap-4 pr-10 pt-2">
                                    <div>
                                        <h2 class="font-display text-2xl font-medium leading-8 tracking-[0.01em] text-neutral-50">
                                            No settings found
                                        </h2>
                                        <p class="mt-1 max-w-sm break-words text-[13px] leading-5 text-neutral-400">
                                            Nothing matches “{query().trim()}”.
                                            Try a shorter word, such as gold,
                                            risk or bans.
                                        </p>
                                    </div>
                                    <Button
                                        variant="secondary"
                                        onClick={clearSearch}
                                    >
                                        Clear search
                                    </Button>
                                </div>
                            </Show>
                        </div>
                    </Show>
                </Tabs.Root>
            </SettingsSearchContext.Provider>
        </DialogContent>
    );
}
