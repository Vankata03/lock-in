import { createUniqueId, JSX, Show } from "solid-js";
import { cn } from "../../utils/style";

/*
 * Settings layout primitives. One spacing scale (4 / 8 / 12 / 16 / 24 / 32 px)
 * and one type scale (12 / 13 / 14 / 24 px) for the whole settings surface:
 *
 * - pane title     24px Oswald, medium
 * - row label      14px Inter, medium
 * - description    13px Inter, regular, neutral-400
 * - group heading  13px Inter, semibold, neutral-300
 * - meta           12px (rail labels at narrow widths, version)
 */

type PaneProps = {
    id: string;
    title: string;
    intro: string;
    children: JSX.Element;
};

/** A category's content: a title, one intro line, then its groups. */
export function SettingsPane(props: PaneProps) {
    return (
        <section aria-labelledby={`${props.id}-title`}>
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
    return (
        <div
            class="@container"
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
    );
}

export type SettingsControlIds = {
    labelId: string;
    descriptionId: string;
};

type RowProps = {
    label: JSX.Element;
    description: JSX.Element;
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

/**
 * One setting: label and description on the left, control on the right.
 * Below ~28rem of group width the control drops under the text.
 */
export function SettingsRow(props: RowProps) {
    const ids: SettingsControlIds = {
        labelId: createUniqueId(),
        descriptionId: createUniqueId(),
    };

    return (
        <div
            class={cn(
                "flex flex-col gap-3 px-4 py-4",
                !props.stacked &&
                    "@md:flex-row @md:items-center @md:justify-between @md:gap-6",
                props.inline && "flex-row items-center justify-between gap-4",
            )}
        >
            <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1.5">
                    <span
                        id={ids.labelId}
                        class="text-sm font-medium leading-5 text-neutral-100"
                    >
                        {props.label}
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
                    {props.description}
                </p>
            </div>
            <Show when={props.children}>
                <div class="flex max-w-full shrink-0">
                    {props.children?.(ids)}
                </div>
            </Show>
        </div>
    );
}
