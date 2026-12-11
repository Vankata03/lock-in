import { Component, For, JSX, Match, Show, Switch, createMemo } from "solid-js";
import { useDataset } from "../../../contexts/DatasetContext";
import { RankedWpa } from "@draftgap/core/src/coachless/wpa";
import {
    KEYSTONE_STYLE,
    RUNE_MIN_GAMES,
    RUNE_STYLE,
    RuneOverrides,
    RunePageAdvice,
    RuneSlot,
    RuneTreeData,
    SHARD_LAYOUT,
    SHARD_NAMES,
    ShardRow,
    chooseKeystone,
    pickBest,
    pickSecondary,
    runePageFor,
    shardIconUrl,
} from "@draftgap/core/src/coachless/runes";
import { cn } from "../../../utils/style";
import {
    formatCount,
    formatWpa,
    wpaTextClass,
} from "../../../utils/wpa-format";
import { patchChangedNote, runeTag } from "../../../data-freshness/state";

const CDRAGON =
    "https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/";

/** Accent per tree, close to the League client's colours. */
const TREE_ACCENT: Record<number, string> = {
    [RUNE_STYLE.precision]: "#c8aa6e",
    [RUNE_STYLE.domination]: "#d44242",
    [RUNE_STYLE.sorcery]: "#9faafc",
    [RUNE_STYLE.inspiration]: "#49aab9",
    [RUNE_STYLE.resolve]: "#a1d586",
};
const SHARD_ACCENT = "#a3a3a3";

const TREES_IN_ORDER = Object.values(RUNE_STYLE) as number[];
const PRIMARY_SLOTS: RuneSlot[] = ["primary1", "primary2", "primary3"];
const SHARD_ROWS: { row: ShardRow; label: string }[] = [
    { row: "offense", label: "Offense" },
    { row: "flex", label: "Flex" },
    { row: "defense", label: "Defense" },
];

type Props = {
    /** Every rune's WPA for the current keystone. Undefined while loading. */
    data: RuneTreeData | undefined;
    /** The page as it would be applied: recommended picks plus the player's changes. */
    page: RunePageAdvice | undefined;
    keystones: RankedWpa[] | undefined;
    overrides: RuneOverrides;
    onOverrides: (next: RuneOverrides) => void;
    onKeystone: (id: number) => void;
    onKeystoneHover: (id: number) => void;
    keystoneChosen: boolean;
    /** Drops the player's keystone so the best one is used again. */
    onResetKeystone: () => void;
    stale?: boolean;
    error: unknown;
};

/**
 * The full rune page, laid out like the League client: every rune of the
 * primary and secondary tree and every shard, each with its WPA and games.
 * The page that "Apply runes" writes is highlighted, the WPA pick of each
 * row is starred, and clicking any rune changes the page.
 */
export const RunePageBoard: Component<Props> = (props) => {
    const { dataset } = useDataset();

    const runeName = (id: number) =>
        SHARD_NAMES[id] ?? dataset()?.runeData[id]?.name ?? `Rune ${id}`;
    const runeIcon = (id: number) => {
        const shard = shardIconUrl(id);
        if (shard) return shard;
        const r = dataset()?.runeData[id];
        return r ? CDRAGON + r.icon.toLowerCase() : "";
    };
    const treeName = (styleId: number) =>
        dataset()?.runePathData[styleId]?.name ?? `Tree ${styleId}`;
    const treeIcon = (styleId: number) => {
        const p = dataset()?.runePathData[styleId];
        return p ? CDRAGON + p.icon.toLowerCase() : "";
    };

    /** Rune ids of one tree row (0 = keystones) in the client's order. */
    const layoutRow = (styleId: number, slot: number) =>
        Object.values(dataset()?.runeData ?? {})
            .filter((r) => r.pathId === styleId && r.slot === slot)
            .sort((a, b) => a.index - b.index)
            .map((r) => r.id);
    /** Layout ids first, then any id Coachless knows that the dataset does not. */
    const withExtras = (layout: number[], stats: RankedWpa[]) => [
        ...layout,
        ...stats.map((s) => s.id).filter((id) => !layout.includes(id)),
    ];

    const pick = (slot: RuneSlot) =>
        props.page?.picks.find((p) => p.slot === slot);
    const changes = () => props.page?.picks.filter((p) => p.chosen).length ?? 0;

    const set = (patch: Partial<RuneOverrides>) => {
        const next: RuneOverrides = { ...props.overrides, ...patch };
        for (const key of Object.keys(next) as (keyof RuneOverrides)[]) {
            if (next[key] === undefined) delete next[key];
        }
        props.onOverrides(next);
    };

    // ---- primary
    const primaryStyle = () => props.data?.primaryStyleId;
    const bestKeystone = () =>
        props.keystones ? chooseKeystone(props.keystones)?.id : undefined;
    const keystoneStat = (id: number) =>
        props.keystones?.find((k) => k.id === id);
    const keystonesOf = (styleId: number) =>
        (props.keystones ?? []).filter((k) => KEYSTONE_STYLE[k.id] === styleId);
    const switchPrimary = (styleId: number) => {
        if (styleId === primaryStyle()) return;
        const best = pickBest(keystonesOf(styleId));
        if (best) props.onKeystone(best.stat.id);
    };

    // ---- secondary
    const subStyle = () => props.page?.subStyleId;
    const subTree = () =>
        props.data?.secondaryTrees.find((t) => t.styleId === subStyle());
    /** Recommended secondary runes for the tree on screen. */
    const recommendedSecondary = createMemo(() => {
        const data = props.data;
        const style = subStyle();
        if (!data || style === undefined) return [];
        try {
            return runePageFor(data, { subStyleId: style })
                .picks.filter((p) => p.slot.startsWith("secondary"))
                .map((p) => p.stat.id);
        } catch {
            return [];
        }
    });
    const secondaryIds = () =>
        (props.page?.picks ?? [])
            .filter((p) => p.slot.startsWith("secondary"))
            .map((p) => p.stat.id);
    const switchSecondary = (styleId: number) => {
        if (styleId === subStyle()) return;
        const recommended = props.data?.secondaryTrees[0]?.styleId;
        set({
            subStyleId: styleId === recommended ? undefined : styleId,
            secondary: undefined,
        });
    };
    const chooseSecondary = (row: number, id: number) => {
        const style = subStyle();
        if (style === undefined) return;
        const current = (props.page?.picks ?? [])
            .filter((p) => p.slot.startsWith("secondary") && p.row)
            .map((p) => ({ row: p.row!, id: p.stat.id }));
        const next = pickSecondary(current, { row, id });
        const isRecommended =
            style === props.data?.secondaryTrees[0]?.styleId &&
            next.every((c) => recommendedSecondary().includes(c.id));
        set(
            isRecommended
                ? { subStyleId: undefined, secondary: undefined }
                : { subStyleId: style, secondary: next },
        );
    };

    /** Rows of the primary tree below the keystones. */
    const primaryRow = (i: number) => props.data?.primaryRows[i] ?? [];
    const bestIn = (stats: RankedWpa[]) => pickBest(stats)?.stat.id;

    return (
        <div
            class={cn(
                "flex flex-col gap-2 transition-opacity",
                props.stale && "opacity-50",
            )}
            aria-busy={props.stale}
        >
            <div class="flex items-center gap-2 h-6">
                <Show
                    when={changes() > 0}
                    fallback={
                        <span
                            class="font-body text-[11px] rounded-full bg-amber-400/10 text-amber-300 px-2 py-0.5"
                            title={`★ marks the best WPA in each row among runes with ${RUNE_MIN_GAMES.toLocaleString()}+ games. Click any rune to swap it.`}
                        >
                            ★ Best WPA page
                        </span>
                    }
                >
                    <span class="font-body text-[11px] rounded-full bg-sky-500/15 text-sky-200 px-2 py-0.5">
                        Custom · {changes()} change{changes() === 1 ? "" : "s"}
                    </span>
                    <button
                        class="font-body text-[11px] text-neutral-400 hover:text-neutral-100 hover:underline underline-offset-2"
                        onClick={() => props.onOverrides({})}
                    >
                        Reset
                    </button>
                </Show>
            </div>
            <Show
                when={props.data && props.page && props.page.missing.length > 0}
            >
                <p class="font-body text-[11px] text-amber-200 rounded-md border border-amber-700/50 bg-amber-500/10 px-2.5 py-1.5 w-[46rem] max-w-full">
                    No data for {missingText(props.page!.missing)}. Pick one
                    yourself (runes marked – have no games), choose another
                    tree, or{" "}
                    <button
                        class="underline underline-offset-2 hover:text-amber-50"
                        onClick={() => props.onOverrides({})}
                    >
                        reset to the WPA page
                    </button>
                    . Apply runes is off until the page is complete.
                </p>
            </Show>
            <Switch>
                <Match when={props.error && !props.data}>
                    <div class="font-body text-xs text-rose-300 rounded-lg border border-rose-900/60 bg-rose-500/10 px-3 py-3 w-[46rem] max-w-full flex flex-col gap-2 items-start">
                        <span>Rune data failed: {String(props.error)}</span>
                        <Show when={props.keystoneChosen}>
                            <button
                                class="rounded-md border border-neutral-600 bg-neutral-800 px-2.5 py-1 text-neutral-100 hover:bg-neutral-700"
                                onClick={() => props.onResetKeystone()}
                            >
                                Back to the best keystone
                            </button>
                        </Show>
                    </div>
                </Match>
                <Match when={!props.data || !props.page}>
                    <div class="flex flex-wrap gap-3">
                        <For each={[0, 1, 2]}>
                            {() => (
                                <div class="w-[15rem] h-[27rem] rounded-lg bg-neutral-800/40 animate-pulse" />
                            )}
                        </For>
                    </div>
                </Match>
                <Match when={props.data && props.page}>
                    <div class="flex flex-wrap gap-3 items-stretch">
                        <TreeCard
                            role="Primary"
                            name={treeName(primaryStyle()!)}
                            icon={treeIcon(primaryStyle()!)}
                            accent={TREE_ACCENT[primaryStyle()!]}
                            tabs={
                                <For each={TREES_IN_ORDER}>
                                    {(styleId) => (
                                        <TreeTab
                                            icon={treeIcon(styleId)}
                                            name={`Switch to ${treeName(styleId)} (its best keystone)`}
                                            active={styleId === primaryStyle()}
                                            disabled={
                                                keystonesOf(styleId).length ===
                                                0
                                            }
                                            onClick={() =>
                                                switchPrimary(styleId)
                                            }
                                        />
                                    )}
                                </For>
                            }
                        >
                            <Row
                                accent={TREE_ACCENT[primaryStyle()!]}
                                filled
                                line={17}
                            >
                                <For
                                    each={withExtras(
                                        layoutRow(primaryStyle()!, 0),
                                        keystonesOf(primaryStyle()!),
                                    )}
                                >
                                    {(id) => (
                                        <RuneCell
                                            name={runeName(id)}
                                            icon={runeIcon(id)}
                                            stat={keystoneStat(id)}
                                            size="lg"
                                            accent={
                                                TREE_ACCENT[primaryStyle()!]
                                            }
                                            selected={
                                                id === props.data!.keystone.id
                                            }
                                            recommended={id === bestKeystone()}
                                            onClick={() => {
                                                if (
                                                    id !==
                                                    props.data!.keystone.id
                                                ) {
                                                    props.onKeystone(id);
                                                }
                                            }}
                                            onHover={() =>
                                                props.onKeystoneHover(id)
                                            }
                                        />
                                    )}
                                </For>
                            </Row>
                            <div class="h-px bg-neutral-800 ml-1 shrink-0" />
                            <For each={PRIMARY_SLOTS}>
                                {(slot, i) => (
                                    <Row
                                        accent={TREE_ACCENT[primaryStyle()!]}
                                        filled
                                        line={i() < 2 ? 8 : undefined}
                                    >
                                        <For
                                            each={withExtras(
                                                layoutRow(
                                                    primaryStyle()!,
                                                    i() + 1,
                                                ),
                                                primaryRow(i()),
                                            )}
                                        >
                                            {(id) => (
                                                <RuneCell
                                                    name={runeName(id)}
                                                    icon={runeIcon(id)}
                                                    stat={primaryRow(i()).find(
                                                        (s) => s.id === id,
                                                    )}
                                                    accent={
                                                        TREE_ACCENT[
                                                            primaryStyle()!
                                                        ]
                                                    }
                                                    selected={
                                                        pick(slot)?.stat.id ===
                                                        id
                                                    }
                                                    recommended={
                                                        id ===
                                                        bestIn(primaryRow(i()))
                                                    }
                                                    onClick={() =>
                                                        set({
                                                            [slot]:
                                                                id ===
                                                                bestIn(
                                                                    primaryRow(
                                                                        i(),
                                                                    ),
                                                                )
                                                                    ? undefined
                                                                    : id,
                                                        })
                                                    }
                                                />
                                            )}
                                        </For>
                                    </Row>
                                )}
                            </For>
                        </TreeCard>

                        <TreeCard
                            role="Secondary"
                            name={treeName(subStyle()!)}
                            icon={treeIcon(subStyle()!)}
                            accent={TREE_ACCENT[subStyle()!]}
                            tabs={
                                <For each={props.data!.secondaryTrees}>
                                    {(tree) => (
                                        <TreeTab
                                            icon={treeIcon(tree.styleId)}
                                            name={`${treeName(tree.styleId)}: secondary in ${tree.share.toFixed(0)}% of games`}
                                            active={tree.styleId === subStyle()}
                                            caption={`${tree.share.toFixed(0)}%`}
                                            onClick={() =>
                                                switchSecondary(tree.styleId)
                                            }
                                        />
                                    )}
                                </For>
                            }
                        >
                            <For each={[1, 2, 3]}>
                                {(row) => {
                                    const stats = () =>
                                        subTree()?.rows[row - 1] ?? [];
                                    const ids = () =>
                                        withExtras(
                                            layoutRow(subStyle()!, row),
                                            stats(),
                                        );
                                    return (
                                        <Row
                                            accent={TREE_ACCENT[subStyle()!]}
                                            line={row < 3 ? 8 : undefined}
                                            filled={ids().some((id) =>
                                                secondaryIds().includes(id),
                                            )}
                                        >
                                            <For each={ids()}>
                                                {(id) => (
                                                    <RuneCell
                                                        name={runeName(id)}
                                                        icon={runeIcon(id)}
                                                        stat={stats().find(
                                                            (s) => s.id === id,
                                                        )}
                                                        accent={
                                                            TREE_ACCENT[
                                                                subStyle()!
                                                            ]
                                                        }
                                                        selected={secondaryIds().includes(
                                                            id,
                                                        )}
                                                        recommended={recommendedSecondary().includes(
                                                            id,
                                                        )}
                                                        onClick={() =>
                                                            chooseSecondary(
                                                                row,
                                                                id,
                                                            )
                                                        }
                                                    />
                                                )}
                                            </For>
                                        </Row>
                                    );
                                }}
                            </For>
                        </TreeCard>

                        <TreeCard
                            name="Shards"
                            accent={SHARD_ACCENT}
                            icon={shardIconUrl(5008) ?? ""}
                        >
                            <For each={SHARD_ROWS}>
                                {({ row, label }, i) => {
                                    const stats = () => props.data!.shards[row];
                                    return (
                                        <Row
                                            accent={SHARD_ACCENT}
                                            filled
                                            line={i() < 2 ? 8 : undefined}
                                            title={label}
                                        >
                                            <For
                                                each={withExtras(
                                                    SHARD_LAYOUT[row],
                                                    stats(),
                                                )}
                                            >
                                                {(id) => (
                                                    <RuneCell
                                                        name={`${label}: ${runeName(id)}`}
                                                        icon={runeIcon(id)}
                                                        stat={stats().find(
                                                            (s) => s.id === id,
                                                        )}
                                                        size="sm"
                                                        shard
                                                        accent="#e5e5e5"
                                                        selected={
                                                            pick(row)?.stat
                                                                .id === id
                                                        }
                                                        recommended={
                                                            id ===
                                                            bestIn(stats())
                                                        }
                                                        onClick={() =>
                                                            set({
                                                                [row]:
                                                                    id ===
                                                                    bestIn(
                                                                        stats(),
                                                                    )
                                                                        ? undefined
                                                                        : id,
                                                            })
                                                        }
                                                    />
                                                )}
                                            </For>
                                        </Row>
                                    );
                                }}
                            </For>
                        </TreeCard>
                    </div>
                </Match>
            </Switch>
        </div>
    );
};

/** A tree card: tinted header, then rows strung on a vertical line like the client. */
const TreeCard: Component<{
    role?: string;
    name: string;
    icon: string;
    accent: string;
    tabs?: JSX.Element;
    children: JSX.Element;
}> = (props) => (
    <div class="w-[15rem] rounded-lg border border-neutral-800 bg-surface overflow-hidden flex flex-col">
        <div
            class="flex flex-col gap-2 px-3 pt-2.5 pb-2 shrink-0 border-b"
            style={{
                background: `linear-gradient(90deg, ${props.accent}40 0%, ${props.accent}10 60%, transparent 100%)`,
                "border-color": `${props.accent}40`,
            }}
        >
            <div class="flex items-center gap-2">
                <div
                    class="w-7 h-7 shrink-0 rounded-full flex items-center justify-center bg-black/50 border"
                    style={{ "border-color": `${props.accent}99` }}
                >
                    <img src={props.icon} alt="" class="w-4 h-4" />
                </div>
                <div class="min-w-0 leading-tight">
                    <div class="font-body text-[14px] font-semibold text-neutral-100 truncate">
                        {props.name}
                    </div>
                    <Show when={props.role}>
                        <div
                            class="font-body text-[9px] uppercase tracking-wider font-bold"
                            style={{ color: props.accent }}
                        >
                            {props.role}
                        </div>
                    </Show>
                </div>
            </div>
            <Show
                when={props.tabs}
                fallback={
                    <div class="h-7 flex items-center font-body text-[11px] text-neutral-500">
                        Small stat bonuses
                    </div>
                }
            >
                <div class="flex gap-1 h-7">{props.tabs}</div>
            </Show>
        </div>
        <div class="flex-1 flex flex-col gap-2 py-3 pl-6 pr-2">
            {props.children}
        </div>
    </div>
);

/** One row of runes with its dot on the card's line; the dot is filled when a rune in it is on the page. */
const Row: Component<{
    accent: string;
    filled: boolean;
    /**
     * Draws the line from this row's dot down to the next row's dot. The
     * value is the space in px between the two rows; omit on the last row.
     */
    line?: number;
    title?: string;
    children: JSX.Element;
}> = (props) => (
    <div
        class="relative flex-1 grid grid-flow-col auto-cols-fr items-start"
        title={props.title}
    >
        <Show when={props.line !== undefined}>
            <span
                class="absolute -left-[11px] top-5 w-px"
                style={{
                    height: `calc(100% + ${props.line}px)`,
                    background: `${props.accent}66`,
                }}
            />
        </Show>
        <span
            class="absolute -left-[15px] top-4 w-[9px] h-[9px] rounded-full border-2"
            style={{
                "border-color": props.accent,
                background: props.filled ? props.accent : "#151515",
            }}
        />
        {props.children}
    </div>
);

const TreeTab: Component<{
    icon: string;
    name: string;
    active: boolean;
    disabled?: boolean;
    caption?: string;
    onClick: () => void;
}> = (props) => (
    <button
        class={cn(
            "flex-1 flex items-center justify-center gap-1 rounded border border-transparent transition",
            props.active
                ? "bg-white/10 border-white/15"
                : "opacity-45 grayscale hover:opacity-100 hover:grayscale-0",
            props.disabled &&
                "cursor-not-allowed hover:opacity-40 hover:grayscale",
        )}
        title={props.name}
        aria-pressed={props.active}
        disabled={props.disabled}
        onClick={() => props.onClick()}
    >
        <img src={props.icon} alt={props.name} class="w-4 h-4" />
        <Show when={props.caption}>
            <span class="font-body text-[10px] tabular-nums text-neutral-300 leading-none">
                {props.caption}
            </span>
        </Show>
    </button>
);

const RuneCell: Component<{
    name: string;
    icon: string;
    /** Undefined when Coachless has no games for this rune. */
    stat: RankedWpa | undefined;
    accent: string;
    selected: boolean;
    recommended: boolean;
    size?: "lg" | "md" | "sm";
    shard?: boolean;
    onClick: () => void;
    onHover?: () => void;
}> = (props) => {
    const tag = () => (props.stat ? runeTag(props.stat) : undefined);
    const title = () => {
        const s = props.stat;
        const t = tag();
        const base = s
            ? `${props.name}: ${formatWpa(s.wpa)} percentage points, ${s.occurrence.toLocaleString()} games (${t?.displayConfidence ?? s.confidence} confidence)${t?.patchChanged ? `. Patch-Changed: ${patchChangedNote() ?? ""}, Confidence lowered from ${s.confidence}` : ""}`
            : `${props.name}: no games in this data`;
        return `${base}${props.recommended ? ". Best WPA in this row." : ""}${props.selected ? "" : ". Click to use it."}`;
    };
    const iconSize = () =>
        props.size === "lg"
            ? "w-10 h-10"
            : props.size === "sm"
              ? "w-7 h-7"
              : "w-8 h-8";
    return (
        <button
            class="group flex flex-col items-center min-w-0 pt-0.5 pb-1 outline-none"
            title={title()}
            aria-pressed={props.selected}
            onClick={() => props.onClick()}
            onMouseEnter={() => props.onHover?.()}
        >
            <div class="relative mb-1">
                <div
                    class={cn(
                        "rounded-full flex items-center justify-center transition",
                        iconSize(),
                        props.shard &&
                            "bg-neutral-900 border border-neutral-700",
                    )}
                    style={
                        props.selected
                            ? {
                                  "box-shadow": `0 0 0 2px ${props.accent}, 0 0 12px ${props.accent}66`,
                                  background: props.shard
                                      ? "#262626"
                                      : undefined,
                              }
                            : undefined
                    }
                >
                    <img
                        src={props.icon}
                        alt={props.name}
                        class={cn(
                            "transition",
                            props.shard ? "w-4 h-4" : "w-full h-full",
                            !props.selected &&
                                "grayscale opacity-40 group-hover:opacity-90 group-hover:grayscale-0",
                        )}
                    />
                </div>
                <Show when={tag()?.patchChanged}>
                    <span
                        class="absolute -bottom-1 left-1/2 -translate-x-1/2 font-body rounded bg-neutral-950/90 text-amber-300 ring-1 ring-amber-400/40 px-0.5 text-[8px] leading-3 whitespace-nowrap"
                        aria-label="Patch-Changed"
                    >
                        Patch-Changed
                    </span>
                </Show>
                <Show when={props.recommended}>
                    <span
                        class="absolute -top-1 -right-1.5 text-[10px] leading-none text-amber-300"
                        style={{ "text-shadow": "0 0 3px #000" }}
                        aria-label="Best WPA"
                    >
                        ★
                    </span>
                </Show>
            </div>
            <Show
                when={props.stat}
                fallback={
                    <span class="font-body text-[11px] text-neutral-600 leading-4">
                        –
                    </span>
                }
            >
                {(s) => (
                    <>
                        <span
                            class={cn(
                                "font-body text-[11px] tabular-nums font-semibold leading-4",
                                wpaTextClass(s().wpa),
                                !props.selected && "opacity-75",
                                s().confidence === "low" && "opacity-45",
                            )}
                        >
                            {formatWpa(s().wpa)}
                        </span>
                        <Pips
                            confidence={
                                tag()?.displayConfidence ?? s().confidence
                            }
                        />
                        <span
                            class={cn(
                                "font-body text-[10px] tabular-nums leading-3 mt-0.5",
                                props.selected
                                    ? "text-neutral-100 font-semibold"
                                    : "text-neutral-500",
                            )}
                        >
                            {formatCount(s().occurrence)}
                        </span>
                    </>
                )}
            </Show>
        </button>
    );
};

const PIPS = { low: 1, medium: 2, high: 3 } as const;
const PIP_COLOR = {
    low: "bg-rose-400/80",
    medium: "bg-amber-300/80",
    high: "bg-emerald-400/80",
} as const;

/** Sample size at a glance: one to three pips, low to high confidence. */
const Pips: Component<{ confidence: RankedWpa["confidence"] }> = (props) => (
    <div
        class="flex gap-[2px] mt-0.5"
        aria-label={`${props.confidence} confidence`}
    >
        <For each={[1, 2, 3]}>
            {(n) => (
                <span
                    class={cn(
                        "h-[3px] w-[7px] rounded-full",
                        n <= PIPS[props.confidence]
                            ? PIP_COLOR[props.confidence]
                            : "bg-neutral-700/80",
                    )}
                />
            )}
        </For>
    </div>
);

const SLOT_LABELS: Record<RuneSlot, string> = {
    keystone: "the keystone",
    primary1: "primary row 1",
    primary2: "primary row 2",
    primary3: "primary row 3",
    secondaryA: "a secondary rune",
    secondaryB: "a secondary rune",
    offense: "the offense shard",
    flex: "the flex shard",
    defense: "the defense shard",
};

function missingText(missing: RuneSlot[]) {
    const secondary = missing.filter((m) => m.startsWith("secondary")).length;
    const parts = [
        ...missing
            .filter((m) => !m.startsWith("secondary"))
            .map((m) => SLOT_LABELS[m]),
        ...(secondary === 2
            ? ["two secondary runes"]
            : secondary === 1
              ? ["the second secondary rune"]
              : []),
    ];
    return parts.join(", ");
}
