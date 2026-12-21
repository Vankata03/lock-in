import { Icon } from "solid-heroicons";
import { chevronRight } from "solid-heroicons/solid-mini";
import { createUniqueId, For, JSX, Show, useContext } from "solid-js";
import { cn } from "../../utils/style";
import { highlightSegments, matchesQuery } from "./match";
import {
    createMatchScope,
    SettingsCategoryContext,
    SettingsGroupContext,
    useSettingsSearch,
} from "./settings-search";

/*
 * Settings layout primitives. One spacing scale (4 / 8 / 12 / 16 / 24 / 32 px)
 * and one type scale (12 / 13 / 14 / 24 px) for the whole settings surface:
 *
 * - pane title     24px Oswald, medium (18px as a search result heading)
 * - row label      14px Inter, medium
 * - description    13px Inter, regular, neutral-400
 * - group heading  13px Inter, semibold, neutral-300
 * - meta           12px (rail labels at narrow widths, version, counts)
 */

type PaneProps = {
    id: string;
    title: string;
    intro: string;
    children: JSX.Element;
};

/**
 * A category's content: a title, one intro line, then its groups. While a
 * search is active it renders as a result block: the title becomes a button
 * that opens the category, the intro is dropped, and the whole block hides
 * when none of its rows match.
 */
export function SettingsPane(props: PaneProps) {
    const search = useSettingsSearch();
    const category = useContext(SettingsCategoryContext);
    const hasMatches = () => !search.searching() || !!category?.scope.any();

    return (
        <section
            aria-labelledby={`${props.id}-title`}
            classList={{ hidden: !hasMatches() }}
        >
            <Show
                when={search.searching() && category}
                fallback={
                    <header class="mb-6 pr-10">
                        <h2
                            id={`${props.id}-title`}
                            class="font-display text-2xl font-medium leading-8 tracking-[0.01em] text-neutral-50"
                        >
                            {props.title}
                        </h2>
                        <p class="mt-1 text-[13px] leading-5 text-neutral-400">
                            {props.intro}
                        </p>
                    </header>
                }
            >
                {(category) => (
                    <h2 id={`${props.id}-title`} class="mb-3">
                        <button
                            type="button"
                            onClick={() => category().open()}
                            class="group -mx-2 inline-flex items-center gap-1 rounded-md px-2 py-1 font-display text-lg font-medium leading-6 tracking-[0.01em] text-neutral-100 transition-colors hover:text-secondary"
                        >
                            {props.title}
                            <Icon
                                path={chevronRight}
                                aria-hidden="true"
                                class="h-4 w-4 text-neutral-500 transition-colors group-hover:text-secondary"
                            />
                            <span class="sr-only">, open category</span>
                        </button>
                    </h2>
                )}
            </Show>
            <div class="flex flex-col gap-6">{props.children}</div>
        </section>
    );
}

type GroupProps = {
    title?: string;
    children: JSX.Element;
};

/** A titled set of rows sharing one outlined container. */
export function SettingsGroup(props: GroupProps) {
    const headingId = createUniqueId();
    const search = useSettingsSearch();
    const scope = createMatchScope();

    return (
        <SettingsGroupContext.Provider value={scope}>
            <div
                class="@container"
                classList={{ hidden: search.searching() && !scope.any() }}
                role="group"
                aria-labelledby={props.title ? headingId : undefined}
            >
                <Show when={props.title}>
                    <h3
                        id={headingId}
                        class="mb-2 px-1 text-[13px] font-semibold leading-5 text-neutral-300"
                    >
                        {props.title}
                    </h3>
                </Show>
                <div class="divide-y divide-white/[0.05] rounded-xl border border-white/[0.06] bg-white/[0.02]">
                    {props.children}
                </div>
            </div>
        </SettingsGroupContext.Provider>
    );
}

export type SettingsControlIds = {
    labelId: string;
    descriptionId: string;
};

/** Label and description text of a row, used for search. */
export type SettingsRowText = {
    label: string;
    description: string;
    keywords?: string;
};

type RowProps = {
    label: string;
    description: JSX.Element;
    /** Extra words the search should find this row by. */
    keywords?: string;
    /**
     * Text of rows nested under this one (and hidden until it is on). The row
     * also shows in search results when one of them matches.
     */
    childRows?: SettingsRowText[];
    /** Sits right after the label, e.g. a help button. */
    labelAddon?: JSX.Element;
    /** Put the control under the text at every width (wide controls). */
    stacked?: boolean;
    /** Keep the control beside the text at every width (switches). */
    inline?: boolean;
    /** Description colour for error states. */
    tone?: "default" | "danger";
    /** Receives ids to wire `aria-labelledby` and `aria-describedby`. */
    children?: (ids: SettingsControlIds) => JSX.Element;
};

/** Text with the words of the active search marked. */
function Highlighted(props: { text: string }) {
    const search = useSettingsSearch();
    return (
        <Show when={search.searching()} fallback={props.text}>
            <For each={highlightSegments(search.query(), props.text)}>
                {(segment) =>
                    segment.match ? (
                        <mark class="rounded-[3px] bg-amber-300/15 text-amber-100">
                            {segment.text}
                        </mark>
                    ) : (
                        segment.text
                    )
                }
            </For>
        </Show>
    );
}

/**
 * One setting: label and description on the left, control on the right.
 * Below ~28rem of group width the control drops under the text. While a
 * search is active the row hides unless its label, description, keywords or
 * one of its `childRows` match.
 */
export function SettingsRow(props: RowProps) {
    const ids: SettingsControlIds = {
        labelId: createUniqueId(),
        descriptionId: createUniqueId(),
    };
    const search = useSettingsSearch();

    const visible = () => {
        if (!search.searching()) return true;
        const query = search.query();
        const description =
            typeof props.description === "string" ? props.description : "";
        return (
            matchesQuery(query, props.label, description, props.keywords) ||
            (props.childRows ?? []).some((row) =>
                matchesQuery(query, row.label, row.description, row.keywords),
            )
        );
    };
    // Scopes store the accessor and read it inside their own memo.
    // eslint-disable-next-line solid/reactivity
    useContext(SettingsGroupContext)?.register(visible);
    // eslint-disable-next-line solid/reactivity
    useContext(SettingsCategoryContext)?.scope.register(visible);

    return (
        <Show when={visible()}>
            <div
                class={cn(
                    "flex flex-col gap-3 px-4 py-4",
                    !props.stacked &&
                        "@md:flex-row @md:items-center @md:justify-between @md:gap-6",
                    props.inline &&
                        "flex-row items-center justify-between gap-4",
                )}
            >
                <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-1.5">
                        <span
                            id={ids.labelId}
                            class="text-sm font-medium leading-5 text-neutral-100"
                        >
                            <Highlighted text={props.label} />
                        </span>
                        {props.labelAddon}
                    </div>
                    <p
                        id={ids.descriptionId}
                        class={cn(
                            "mt-1 text-[13px] leading-5 text-neutral-400",
                            props.tone === "danger" && "text-red-400",
                        )}
                    >
                        {typeof props.description === "string" ? (
                            <Highlighted text={props.description} />
                        ) : (
                            props.description
                        )}
                    </p>
                </div>
                <Show when={props.children}>
                    <div class="flex max-w-full shrink-0">
                        {props.children?.(ids)}
                    </div>
                </Show>
            </div>
        </Show>
    );
}
