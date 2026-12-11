import { Component, For, JSX, Show } from "solid-js";
import { ItemStage, RankedWpa } from "@draftgap/core/src/coachless/wpa";
import {
    PathPick,
    PathStage,
    chooseSummonerSpells,
} from "@draftgap/core/src/coachless/apply";
import { Role, displayNameByRole } from "@draftgap/core/src/models/Role";
import { Team } from "@draftgap/core/src/models/Team";
import { ChampionIcon } from "../../icons/ChampionIcon";
import { cn } from "../../../utils/style";
import { formatWpa, wpaTextClass } from "../../../utils/wpa-format";
import { keepFlash } from "./ApplyBuildBar";
import type { PatchTag } from "@draftgap/core/src/patch/confidence";
import {
    championPatchChanged,
    freshness,
    patchChangedNote,
} from "../../../data-freshness/state";
import { displayPatch } from "@draftgap/core/src/patch/version";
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
        });
        return ids?.map((id) => stats.find((s) => s.id === id)!);
    };

    return (
        <section class="rounded-xl border border-amber-200/15 bg-[radial-gradient(120%_140%_at_0%_0%,rgba(251,191,36,0.09),transparent_55%),#181818] shadow-[0_12px_40px_-20px_rgba(0,0,0,0.9)]">
            <div class="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 pt-5">
                <div class="flex items-center gap-3.5 min-w-0">
                    <ChampionIcon
                        championKey={props.championKey}
                        size={52}
                        class="rounded-lg ring-2 ring-amber-300/50 shrink-0"
                    />
                    <div class="min-w-0">
                        <div class="font-body text-[11px] uppercase tracking-wider text-neutral-400">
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
                    stats changed in{" "}
                    {displayPatch(freshness.livePatch() ?? "")}, but the WPA
                    is from {freshness.dataPatchLabel()}.
                </p>
            </Show>

            <div class="flex flex-wrap items-stretch gap-2 px-5 py-4">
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

            <div class="border-t border-neutral-800 px-5 py-3.5">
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
            "rounded-lg border border-neutral-800 bg-black/20 px-2 pt-2 pb-2",
            props.grow && "flex-1",
        )}
    >
        <div class="font-body text-[10px] tracking-[0.14em] text-neutral-500 mb-1.5 px-1 text-sm">
            {props.label}
        </div>
        <div class="flex items-start gap-2">{props.children}</div>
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
            <span class="font-body text-[10px] text-neutral-500 mb-1 leading-none">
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
        <span class="font-body text-[11px] leading-tight text-neutral-200 mt-1.5 w-full text-center line-clamp-2 min-h-[2lh]">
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
