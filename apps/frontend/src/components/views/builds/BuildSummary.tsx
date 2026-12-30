import { Component, For, JSX, Show } from "solid-js";
import { ItemStage, RankedWpa } from "@lockin/core/src/coachless/wpa";
import {
    PathPick,
    PathStage,
    chooseSummonerSpells,
} from "@lockin/core/src/coachless/apply";
import {
    type SpellFit,
    skippedSpells,
} from "@lockin/core/src/coachless/spell-fit";
import { Role, displayNameByRole } from "@lockin/core/src/models/Role";
import { Team } from "@lockin/core/src/models/Team";
import { ChampionIcon } from "../../icons/ChampionIcon";
import { cn } from "../../../utils/style";
import { formatWpa, wpaTextClass } from "../../../utils/wpa-format";
import { keepFlash } from "./ApplyBuildBar";
import type { PatchTag } from "@lockin/core/src/patch/confidence";
import {
    championPatchChanged,
    freshness,
    patchChangedNote,
} from "../../../data-freshness/state";
import { displayPatch } from "@lockin/core/src/patch/version";
import { PatchChangedTag } from "./PatchChangedTag";

export type SummaryLookup = {
    name: (id: number) => string;
    icon: (id: number) => string;
    /** Patch-Changed tag and the Confidence to show. */
    tag?: (stat: RankedWpa) => PatchTag;
};

export const SUMMARY_ITEM_STAGES: { stage: PathStage; label: string }[] = [
    { stage: "starter", label: "Start" },
    { stage: "first", label: "1st item" },
    { stage: "boots", label: "Boots" },
    { stage: "second", label: "2nd item" },
    { stage: "third", label: "3rd item" },
];

/**
 * The whole recommended build on one line: keystone, spells and the item
 * order, each with its WPA. Clicking a slot scrolls to its detailed card.
 */
export const BuildSummary: Component<{
    championKey: string;
    championName: string;
    role: Role | undefined;
    team: Team | undefined;
    keystone: RankedWpa | undefined;
    keystoneChosen: boolean;
    /** Icon of the secondary rune tree, when the page is known. */
    secondaryTreeIcon?: string;
    secondaryTreeName?: string;
    spells: RankedWpa[] | undefined;
    /** How Cleanse and Exhaust suit the enemy team. */
    spellFits: SpellFit[];
    /** Undefined entries are still loading. */
    items: Partial<Record<ItemStage, RankedWpa[] | undefined>>;
    itemPath: Partial<Record<PathStage, PathPick>>;
    item: SummaryLookup;
    rune: SummaryLookup;
    spell: SummaryLookup;
    onJump: (target: string) => void;
    controls: JSX.Element;
    actions: JSX.Element;
}> = (props) => {
    const spellPair = () => {
        const stats = props.spells;
        if (!stats || props.role === undefined) return undefined;
        const ids = chooseSummonerSpells(stats, {
            role: props.role,
            keepFlash: keepFlash(),
            current: [0, 0],
            skip: skippedSpells(props.spellFits),
        });
        return ids?.map((id) => stats.find((s) => s.id === id)!);
    };

    /** "Cleanse skipped (+0.49)": the WPA stays visible when it is passed over. */
    const spellFitTitle = (fit: SpellFit) => {
        const name = props.spell.name(fit.spellId);
        if (fit.verdict === "good") return `${name} fits`;
        if (fit.verdict === "info") return name;
        const stat = props.spells?.find((s) => s.id === fit.spellId);
        return `${name} skipped${stat ? ` (${formatWpa(stat.wpa)})` : ""}`;
    };

    /** Items passed over because they do not suit the draft, by stage. */
    const itemSkips = () =>
        SUMMARY_ITEM_STAGES.flatMap(({ stage, label }) => {
            const pick = props.itemPath[stage];
            return (pick?.skipped ?? []).map((s) => ({ ...s, label, pick }));
        });

    return (
        <section class="card">
            <div class="flex flex-wrap items-center gap-x-6 gap-y-3 px-3 pt-4 sm:px-5 sm:pt-5">
                <div class="flex items-center gap-3.5 min-w-0">
                    <ChampionIcon
                        championKey={props.championKey}
                        size={52}
                        class="rounded-lg ring-2 ring-amber-300/50 shrink-0"
                    />
                    <div class="min-w-0">
                        <div class="eyebrow">
                            {props.team === "opponent"
                                ? "Enemy build"
                                : "Recommended build"}
                            <Show when={props.role !== undefined}>
                                {" · "}
                                {displayNameByRole[props.role!]}
                            </Show>
                        </div>
                        <h2 class="text-lg font-semibold tracking-tight leading-tight truncate">
                            {props.championName}
                        </h2>
                    </div>
                </div>
                <div class="ml-auto flex flex-wrap items-center gap-2 font-body text-sm">
                    {props.controls}
                </div>
            </div>
            <Show when={championPatchChanged(props.championKey)}>
                <p
                    class="font-body text-xs text-amber-300/90 px-5 pt-3"
                    title={patchChangedNote()}
                >
                    {props.championName} is Patch-Changed: abilities or base
                    stats changed in {displayPatch(freshness.livePatch() ?? "")}
                    , but the WPA is from {freshness.dataPatchLabel()}.
                </p>
            </Show>

            <div class="flex flex-wrap items-stretch gap-2 px-3 py-4 sm:px-5">
                <SlotGroup label="Runes and spells">
                    <Slot
                        label="Keystone"
                        icon={
                            props.keystone && props.rune.icon(props.keystone.id)
                        }
                        name={
                            props.keystone && props.rune.name(props.keystone.id)
                        }
                        stat={props.keystone}
                        tag={props.keystone && props.rune.tag?.(props.keystone)}
                        chosen={props.keystoneChosen}
                        round
                        onClick={() => props.onJump("wpa-runes")}
                        extra={
                            <Show when={props.secondaryTreeIcon}>
                                <img
                                    src={props.secondaryTreeIcon}
                                    alt={props.secondaryTreeName}
                                    title={`Secondary: ${props.secondaryTreeName}`}
                                    class="absolute -bottom-1 -right-1 w-5 h-5 p-0.5 rounded-full bg-neutral-900 border border-neutral-700"
                                />
                            </Show>
                        }
                    />
                    <For each={spellPair() ?? [undefined, undefined]}>
                        {(s, i) => (
                            <Slot
                                label={i() === 0 ? "Spell 1" : "Spell 2"}
                                icon={s && props.spell.icon(s.id)}
                                name={s && props.spell.name(s.id)}
                                stat={s}
                                onClick={() => props.onJump("wpa-spells")}
                            />
                        )}
                    </For>
                </SlotGroup>
                <SlotGroup label="Items" grow>
                    <For each={SUMMARY_ITEM_STAGES}>
                        {(st, i) => {
                            const best = () => props.itemPath[st.stage];
                            return (
                                <>
                                    <Show when={i() > 0}>
                                        <span
                                            class="self-center text-neutral-600 text-base -mx-1 pb-8"
                                            aria-hidden="true"
                                        >
                                            ›
                                        </span>
                                    </Show>
                                    <Slot
                                        label={st.label}
                                        icon={
                                            best() &&
                                            props.item.icon(best()!.stat.id)
                                        }
                                        name={
                                            best() &&
                                            props.item.name(best()!.stat.id)
                                        }
                                        stat={best()?.stat}
                                        tag={
                                            best() &&
                                            props.item.tag?.(best()!.stat)
                                        }
                                        chosen={best()?.chosen}
                                        loading={
                                            props.items[st.stage] === undefined
                                        }
                                        onClick={() =>
                                            props.onJump(`wpa-card-${st.stage}`)
                                        }
                                    />
                                </>
                            );
                        }}
                    </For>
                </SlotGroup>
            </div>

            <Show when={props.spells && props.spellFits.length > 0}>
                <ul
                    class="flex flex-col gap-1 px-5 pb-4 font-body text-xs text-neutral-400"
                    data-spell-fits
                >
                    <For each={props.spellFits}>
                        {(fit) => (
                            <li>
                                <span
                                    class={cn(
                                        "font-semibold",
                                        fit.verdict === "skip"
                                            ? "text-amber-300"
                                            : fit.verdict === "good"
                                              ? "text-emerald-400"
                                              : "text-neutral-200",
                                    )}
                                >
                                    {spellFitTitle(fit)}
                                </span>
                                : {fit.reason}.
                            </li>
                        )}
                    </For>
                </ul>
            </Show>

            <Show when={itemSkips().length > 0}>
                <ul
                    class="flex flex-col gap-1 px-5 pb-4 font-body text-xs text-neutral-400"
                    data-item-fits
                >
                    <For each={itemSkips()}>
                        {(s) => (
                            <li>
                                <span class="font-semibold text-amber-300">
                                    {s.label}: {props.item.name(s.stat.id)}{" "}
                                    skipped ({formatWpa(s.stat.wpa)})
                                </span>
                                : {s.reason}. {props.item.name(s.pick!.stat.id)}{" "}
                                ({formatWpa(s.pick!.stat.wpa)}) takes its place.
                            </li>
                        )}
                    </For>
                </ul>
            </Show>

            <div class="border-t border-line px-3 py-3.5 sm:px-5">
                {props.actions}
            </div>
        </section>
    );
};

const SlotGroup: Component<{
    label: string;
    grow?: boolean;
    children: JSX.Element;
}> = (props) => (
    <div
        class={cn(
            "min-w-0 basis-full sm:basis-auto rounded-lg bg-black/15 px-3 pt-2 pb-2",
            props.grow && "flex-1",
        )}
    >
        <div class="eyebrow mb-1.5 px-1">{props.label}</div>
        <div class="flex flex-wrap items-start gap-x-2 gap-y-3">
            {props.children}
        </div>
    </div>
);

const Slot: Component<{
    label?: string;
    icon: string | undefined;
    name: string | undefined;
    stat: RankedWpa | undefined;
    tag?: PatchTag;
    chosen?: boolean;
    loading?: boolean;
    round?: boolean;
    extra?: JSX.Element;
    onClick: () => void;
}> = (props) => (
    <button
        class="group flex flex-col items-center w-[4.6rem] rounded-md pt-1 pb-1 hover:bg-white/5 transition-colors"
        onClick={() => props.onClick()}
        title={
            props.stat
                ? `${props.name}: ${formatWpa(props.stat.wpa)} win chance, ${props.stat.occurrence.toLocaleString()} games, ${props.tag?.displayConfidence ?? props.stat.confidence} confidence${props.tag?.patchChanged ? ` (Patch-Changed: ${patchChangedNote() ?? ""})` : ""}${props.chosen ? " (your pick)" : ""}. Click for all options.`
                : undefined
        }
    >
        <Show when={props.label}>
            <span class="font-body text-xs text-neutral-400 mb-1 leading-none">
                {props.label}
            </span>
        </Show>
        <div class="relative">
            <Show
                when={props.icon}
                fallback={
                    <div
                        class={cn(
                            "w-11 h-11 bg-neutral-800",
                            props.round ? "rounded-full" : "rounded-md",
                            "animate-pulse",
                        )}
                    />
                }
            >
                <img
                    src={props.icon}
                    alt=""
                    class={cn(
                        "w-11 h-11 bg-neutral-900 border transition-transform group-hover:scale-105",
                        props.round
                            ? "rounded-full p-0.5 border-amber-300/50"
                            : "rounded-md border-neutral-700",
                        props.chosen && "border-sky-400 ring-2 ring-sky-400/40",
                        (props.tag?.displayConfidence ??
                            props.stat?.confidence) === "low" && "opacity-60",
                    )}
                />
            </Show>
            {props.extra}
        </div>
        <span class="font-body text-xs leading-tight text-neutral-200 mt-1.5 w-full text-center line-clamp-2 min-h-[2lh]">
            {props.name ?? (props.loading ? "…" : "No data")}
        </span>
        <Show when={props.stat}>
            <span
                class={cn(
                    "font-body text-xs font-semibold tabular-nums leading-tight",
                    wpaTextClass(props.stat!.wpa),
                )}
            >
                {formatWpa(props.stat!.wpa)}
            </span>
        </Show>
        <Show when={props.tag?.patchChanged}>
            <PatchChangedTag
                compact
                class="mt-0.5"
                confidence={props.stat!.confidence}
                displayConfidence={props.tag!.displayConfidence}
            />
        </Show>
    </button>
);
