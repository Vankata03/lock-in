import {
    Component,
    For,
    Index,
    JSX,
    Show,
    createEffect,
    createMemo,
    createResource,
    createSignal,
    onCleanup,
    onMount,
} from "solid-js";
import { createStore, produce, unwrap } from "solid-js/store";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { targetsFromBenchmark } from "@lockin/core/src/overlay/benchmarks";
import {
    findSelf,
    itemGoldBoard,
    selfStats,
} from "@lockin/core/src/overlay/live-stats";
import {
    enemyFitFromItems,
    itemFitLabels,
    normalizeChampionName,
} from "@lockin/core/src/overlay/enemy-fit-items";
import {
    NextItemOption,
    nextItemOptions,
} from "@lockin/core/src/overlay/next-items";
import {
    ObjectiveKind,
    ObjectiveTimer,
    formatClock,
    objectiveTimers,
} from "@lockin/core/src/overlay/objectives";
import { FocusGoal, goalMet } from "@lockin/core/src/progress/progress";
import type { LiveAllGameData } from "@lockin/core/src/client/live-client";
import { getAllGameData } from "../api/live-client-api";
import { AugmentTiers } from "./AugmentTiers";
import {
    DEFAULT_LAYOUT,
    OverlayLayout,
    fetchGameData,
    fetchSoloTier,
    loadBenchmark,
    loadCurrentSnapshot,
    loadLayout,
    saveLayout,
} from "./overlay-data";
import {
    OVERLAY_RESET_LAYOUT_EVENT,
    readOverlaySettings,
} from "./overlay-settings";
import { formatWpa } from "../utils/wpa-format";

const POLL_MS = 1000;
/** CS/min history is sampled this often (game seconds) for the sparkline. */
const HISTORY_STEP_S = 30;

/** Panel palette, close to the in-game HUD. */
const C = {
    panel: "rgba(9, 13, 19, 0.86)",
    border: "rgba(200, 170, 110, 0.35)",
    gold: "#c8aa6e",
    ahead: "#2fd5c5",
    behind: "#ff6b6b",
    ally: "#4ea6ff",
    enemy: "#ff5a5a",
    muted: "#8b93a2",
};

const formatGold = (gold: number) => Math.round(gold).toLocaleString("en-US");

const clamp = (v: number, lo: number, hi: number) =>
    Math.min(hi, Math.max(lo, v));

type OverlayStatus = { visible: boolean; tab: boolean };

export const OverlayApp: Component = () => {
    const [status, setStatus] = createStore<OverlayStatus>({
        visible: false,
        tab: false,
    });
    const [game, setGame] = createSignal<LiveAllGameData | null>(null);
    const [layout, setLayout] = createStore<OverlayLayout>(
        structuredClone(DEFAULT_LAYOUT),
    );
    const [gameData] = createResource(fetchGameData);
    const prices = () => gameData()?.prices;
    const [tier] = createResource(fetchSoloTier);
    // Re-read every poll: the main window changes them in Settings.
    const [settings, setSettings] = createSignal(readOverlaySettings());
    const persistLayout = () =>
        void saveLayout(JSON.parse(JSON.stringify(unwrap(layout))));

    onMount(async () => {
        const unlisten = await Promise.all([
            listen<boolean>("overlay-visible", (e) =>
                setStatus("visible", e.payload),
            ),
            listen<boolean>("overlay-tab", (e) => {
                setStatus("tab", e.payload);
                // Releasing Tab keeps sizes changed with the wheel.
                if (!e.payload) persistLayout();
            }),
            listen(OVERLAY_RESET_LAYOUT_EVENT, () => {
                setLayout(structuredClone(DEFAULT_LAYOUT));
                persistLayout();
            }),
        ]);
        onCleanup(() => unlisten.forEach((u) => u()));
        setStatus(await invoke<OverlayStatus>("overlay_status"));
        setLayout(await loadLayout());
    });

    // Panel rectangles go to Rust, which lets the window take the mouse only
    // over a panel while Tab is held.
    const panels = new Set<HTMLElement>();
    let lastRects = "";
    const reportRects = () => {
        const w = window.innerWidth;
        const h = window.innerHeight;
        if (!w || !h) return;
        const rects = [...panels].map((el) => {
            const r = el.getBoundingClientRect();
            return [r.left / w, r.top / h, r.width / w, r.height / h];
        });
        const json = JSON.stringify(rects);
        if (json === lastRects) return;
        lastRects = json;
        void invoke("overlay_set_hit_rects", { rects }).catch(() => undefined);
    };
    const register = (el: HTMLElement) => {
        panels.add(el);
        onCleanup(() => panels.delete(el));
    };
    createEffect(() => {
        // Re-measure after anything that moves, resizes or mounts a panel.
        void status.tab;
        void settings();
        void JSON.stringify(layout);
        requestAnimationFrame(reportRects);
    });

    let timer: number | undefined;
    const poll = async () => {
        try {
            const data = await getAllGameData();
            setGame(
                data && (data.activePlayer || data.allPlayers.length)
                    ? data
                    : null,
            );
        } catch {
            setGame(null);
        }
        const next = readOverlaySettings();
        if (JSON.stringify(next) !== JSON.stringify(settings()))
            setSettings(next);
        reportRects();
        timer = window.setTimeout(poll, POLL_MS);
    };
    onMount(() => void poll());
    onCleanup(() => window.clearTimeout(timer));

    // Champion and position are fixed for the game; the benchmark is loaded once.
    const selfKey = createMemo(() => {
        const g = game();
        const self = g && findSelf(g);
        const t = tier();
        if (!self || !t) return undefined;
        return `${self.championName}|${self.position}|${t}`;
    });
    const [targets] = createResource(selfKey, async (key) => {
        const [champion, position, t] = key.split("|");
        const bench = await loadBenchmark(
            champion,
            position,
            t as Parameters<typeof loadBenchmark>[2],
        );
        return bench ? targetsFromBenchmark(bench) : null;
    });

    const stats = createMemo(() => {
        const g = game();
        const p = prices();
        return g && p ? selfStats(g, p) : undefined;
    });
    const board = createMemo(() => {
        const g = game();
        const p = prices();
        return g && p ? itemGoldBoard(g, p) : undefined;
    });

    const timers = createMemo(() => {
        const g = game();
        return g ? objectiveTimers(g) : [];
    });

    // The overlay window lives for one game, so its snapshot is loaded once.
    const [snapshot] = createResource(
        () => game() !== null || undefined,
        loadCurrentSnapshot,
    );
    const nextItems = createMemo(() => {
        const g = game();
        const self = g && findSelf(g);
        const data = gameData();
        const snap = snapshot();
        if (!self || !g.activePlayer || !data || !snap?.buildWpa) return [];
        const fit = enemyFitFromItems(
            g.allPlayers
                .filter((p) => p.team !== self.team)
                .map((p) => ({
                    championName: p.championName,
                    items: p.items.map((i) => i.itemID),
                })),
            data.items,
            data.champions,
        );
        return nextItemOptions({
            items: snap.buildWpa.items,
            itemPath: snap.recommended.itemPath,
            self,
            gold: g.activePlayer.currentGold,
            book: data.items,
            fit: (id) => itemFitLabels(id, data.items, fit),
        });
    });

    /** The Focus Goal, unless it is a CS goal and the Player is support. */
    const goal = createMemo(() => {
        const g = game();
        const self = g && findSelf(g);
        const value = settings().focusGoal;
        if (value?.metric === "csPerMin" && self?.position === "UTILITY")
            return null;
        return value;
    });

    // CS/min samples for the sparkline; cleared when a new game starts.
    const [csHistory, setCsHistory] = createSignal<{ t: number; v: number }[]>(
        [],
    );
    createEffect(() => {
        const t = game()?.gameData?.gameTime;
        const s = stats();
        if (t === undefined || !s) return;
        const history = csHistory();
        const last = history[history.length - 1];
        if (last && t < last.t) setCsHistory([{ t, v: s.csPerMin }]);
        else if (!last || t - last.t >= HISTORY_STEP_S)
            setCsHistory([...history, { t, v: s.csPerMin }]);
    });

    const championId = createMemo(() => {
        const g = game();
        const self = g && findSelf(g);
        return self
            ? gameData()?.champions?.[normalizeChampionName(self.championName)]
                  ?.key
            : undefined;
    });

    const show = () => status.visible && game() !== null;
    const step = (dy: number, by: number) => (dy > 0 ? -by : by);

    return (
        <div
            class="fixed inset-0 select-none font-body"
            classList={{ invisible: !show() }}
        >
            <Show when={game() !== null}>
                <AugmentTiers
                    active={status.visible && settings().overlayShowAugments}
                    championId={championId()}
                />
            </Show>

            <Show when={settings().overlayShowStats}>
                <Draggable
                    active={status.tab}
                    ref={register}
                    pos={layout.stats}
                    scale={layout.stats.scale}
                    onMove={(x, y) =>
                        setLayout(
                            "stats",
                            produce((p) => Object.assign(p, { x, y })),
                        )
                    }
                    onWheel={(dy) =>
                        setLayout("stats", "scale", (s) =>
                            clamp(s + step(dy, 0.05), 0.6, 2),
                        )
                    }
                    onDrop={persistLayout}
                >
                    <StatsPanel
                        stats={stats()}
                        targets={targets() ?? undefined}
                        csHistory={csHistory()}
                        goal={goal()}
                    />
                </Draggable>
            </Show>

            <Show when={settings().overlayShowTimers && timers().length > 0}>
                <Draggable
                    active={status.tab}
                    ref={register}
                    pos={layout.timers}
                    scale={layout.timers.scale}
                    onMove={(x, y) =>
                        setLayout(
                            "timers",
                            produce((p) => Object.assign(p, { x, y })),
                        )
                    }
                    onWheel={(dy) =>
                        setLayout("timers", "scale", (s) =>
                            clamp(s + step(dy, 0.05), 0.6, 2),
                        )
                    }
                    onDrop={persistLayout}
                >
                    <TimersPanel timers={timers()} />
                </Draggable>
            </Show>

            <Show
                when={
                    status.tab &&
                    settings().overlayShowItems &&
                    nextItems().length > 0
                }
            >
                <Draggable
                    active
                    ref={register}
                    pos={layout.items}
                    scale={layout.items.scale}
                    onMove={(x, y) =>
                        setLayout(
                            "items",
                            produce((p) => Object.assign(p, { x, y })),
                        )
                    }
                    onWheel={(dy) =>
                        setLayout("items", "scale", (s) =>
                            clamp(s + step(dy, 0.05), 0.6, 2),
                        )
                    }
                    onDrop={persistLayout}
                >
                    <NextItemsPanel
                        options={nextItems()}
                        version={gameData()?.version ?? ""}
                    />
                </Draggable>
            </Show>

            <Show when={status.tab && settings().overlayShowGold}>
                <Draggable
                    active
                    centered
                    ref={register}
                    pos={{ x: 0.5, y: layout.totals.y }}
                    scale={layout.totals.scale}
                    onMove={(_, y) => setLayout("totals", "y", y)}
                    onWheel={(dy) =>
                        setLayout("totals", "scale", (s) =>
                            clamp(s + step(dy, 0.05), 0.6, 2),
                        )
                    }
                    onDrop={persistLayout}
                >
                    <TeamTotals
                        ally={board()?.ally ?? 0}
                        enemy={board()?.enemy ?? 0}
                        allyOnLeft={board()?.allyOnLeft ?? true}
                    />
                </Draggable>
                <Draggable
                    active
                    centered
                    ref={register}
                    pos={{ x: 0.5, y: layout.rows.y }}
                    scale={layout.totals.scale}
                    onMove={(_, y) => setLayout("rows", "y", y)}
                    onWheel={(dy) =>
                        setLayout("rows", "rowGap", (g) =>
                            clamp(g - step(dy, 0.001), 0.01, 0.2),
                        )
                    }
                    onDrop={persistLayout}
                >
                    <div
                        class="relative w-12"
                        style={{
                            height: `calc(${(layout.rows.rowGap * 400) / layout.totals.scale}vh + 2.75rem)`,
                        }}
                    >
                        <For
                            each={
                                board()?.rows ??
                                Array.from({ length: 5 }, () => undefined)
                            }
                        >
                            {(row, i) => (
                                <div
                                    class="absolute left-0 w-12"
                                    style={{
                                        top: `${(layout.rows.rowGap * i() * 100) / layout.totals.scale}vh`,
                                    }}
                                >
                                    <GoldDiffBadge
                                        diff={row?.diff ?? 0}
                                        allyOnLeft={board()?.allyOnLeft ?? true}
                                    />
                                </div>
                            )}
                        </For>
                    </div>
                </Draggable>
            </Show>
        </div>
    );
};

// ── Stats panel ───────────────────────────────────────────────────────────

const StatsPanel: Component<{
    stats: ReturnType<typeof selfStats>;
    targets: ReturnType<typeof targetsFromBenchmark> | undefined;
    csHistory: { t: number; v: number }[];
    goal: FocusGoal | null;
}> = (props) => {
    const csDiff = () =>
        props.stats && props.targets
            ? props.stats.csPerMin - props.targets.csPerMin
            : undefined;
    return (
        <div
            class="w-[204px] rounded-lg px-3 pt-2 pb-2.5 shadow-[0_6px_24px_rgba(0,0,0,0.5)]"
            style={{ background: C.panel, border: `1px solid ${C.border}` }}
        >
            <div
                class="text-[11px] font-black tracking-[0.28em] uppercase mb-1.5"
                style={{ color: C.gold }}
            >
                Lock-In
            </div>
            <div class="grid grid-cols-[44px_1fr] items-center gap-y-1">
                <Label>CSM</Label>
                <div class="flex items-center gap-2">
                    <Show
                        when={csDiff() !== undefined}
                        fallback={
                            <Value
                                value={props.stats?.csPerMin}
                                target={undefined}
                                digits={1}
                            />
                        }
                    >
                        <span
                            class="text-[19px] font-bold tabular-nums w-12"
                            style={{
                                color: csDiff()! >= 0 ? C.ahead : C.behind,
                            }}
                        >
                            {csDiff()! >= 0 ? "+" : "−"}
                            {Math.abs(csDiff()!).toFixed(1)}
                        </span>
                        <Sparkline
                            points={props.csHistory.map(
                                (p) => p.v - props.targets!.csPerMin,
                            )}
                        />
                    </Show>
                </div>
                <Label>GPM</Label>
                <Value
                    value={props.stats?.goldPerMin}
                    target={props.targets?.goldPerMin}
                    digits={0}
                />
                <Label>KP%</Label>
                <Value
                    value={props.stats?.killParticipation}
                    target={props.stats?.opponent?.killParticipation}
                    digits={0}
                />
                <Label>KDA</Label>
                <Value
                    value={props.stats?.kda}
                    target={props.targets?.kda}
                    digits={1}
                />
                <Label>LVL</Label>
                <Value
                    value={props.stats?.level}
                    target={props.stats?.opponent?.level}
                    digits={0}
                    neutralWhenEqual
                />
            </div>
            <Show when={props.goal}>
                {(goal) => <GoalRow goal={goal()} stats={props.stats} />}
            </Show>
        </div>
    );
};

/** The Focus Goal from My games against this game so far. */
const GoalRow: Component<{
    goal: FocusGoal;
    stats: ReturnType<typeof selfStats>;
}> = (props) => {
    const value = () =>
        props.goal.metric === "deaths"
            ? props.stats?.deaths
            : props.stats?.csPerMin;
    const digits = () => (props.goal.metric === "deaths" ? 0 : 1);
    const color = () => {
        const v = value();
        if (v === undefined) return "#eceef2";
        return goalMet(props.goal, v) ? C.ahead : C.behind;
    };
    return (
        <div
            class="mt-2 flex items-baseline justify-between pt-1.5 text-[14px] font-semibold tabular-nums"
            style={{ "border-top": `1px solid ${C.border}`, color: C.muted }}
        >
            <span style={{ color: C.gold }}>Goal</span>
            <span>
                <span class="text-[16px] font-bold" style={{ color: color() }}>
                    {value()?.toFixed(digits()) ?? "–"}
                </span>{" "}
                {props.goal.metric === "deaths" ? "/ max" : "/ min"}{" "}
                {props.goal.target.toFixed(digits())}{" "}
                {props.goal.metric === "deaths" ? "deaths" : "CSM"}
            </span>
        </div>
    );
};

// ── Objective timers ──────────────────────────────────────────────────────

const OBJECTIVE_LABEL: Record<ObjectiveKind, string> = {
    dragon: "Dragon",
    elder: "Elder",
    grubs: "Voidgrubs",
    herald: "Herald",
    baron: "Baron",
};

/** The game's own minimap icons. */
const MINIMAP_ICONS =
    "https://raw.communitydragon.org/latest/game/assets/ux/minimap/icons/";

function objectiveIcon(t: ObjectiveTimer) {
    switch (t.kind) {
        case "dragon":
            return t.element ? `dragon_${t.element}` : "dragon";
        case "elder":
            return "dragon_elder";
        case "grubs":
            return "grub";
        case "herald":
            return "riftherald";
        case "baron":
            return "baron";
    }
}

/** A countdown turns gold this many seconds before the spawn. */
const SOON_S = 60;

const TimersPanel: Component<{ timers: ObjectiveTimer[] }> = (props) => (
    <div
        class="w-[204px] rounded-lg px-3 py-1.5 shadow-[0_6px_24px_rgba(0,0,0,0.5)]"
        style={{ background: C.panel, border: `1px solid ${C.border}` }}
    >
        <Index each={props.timers}>
            {(t) => (
                <div class="flex items-center gap-2">
                    <img
                        class="-my-0.5 -ml-1 h-8 w-8 shrink-0"
                        src={`${MINIMAP_ICONS}${objectiveIcon(t())}.png`}
                        alt={t().element ?? ""}
                    />
                    <span class="flex-1 text-[14px] font-bold text-neutral-100">
                        {OBJECTIVE_LABEL[t().kind]}
                    </span>
                    <span
                        class="text-[17px] font-bold tabular-nums"
                        style={{
                            color: t().up
                                ? C.ahead
                                : t().seconds <= SOON_S
                                  ? C.gold
                                  : "#eceef2",
                        }}
                    >
                        {t().up ? "Up" : formatClock(t().seconds)}
                    </span>
                </div>
            )}
        </Index>
    </div>
);

// ── Next items ────────────────────────────────────────────────────────────

const NextItemsPanel: Component<{
    options: NextItemOption[];
    version: string;
}> = (props) => (
    <div
        class="w-[270px] rounded-lg px-3 pt-2 pb-1.5 shadow-[0_6px_24px_rgba(0,0,0,0.5)]"
        style={{ background: C.panel, border: `1px solid ${C.border}` }}
    >
        <div
            class="mb-1 flex items-baseline justify-between text-[13px] font-bold"
            style={{ color: C.gold }}
        >
            <span>Next item options</span>
            <span class="font-semibold" style={{ color: C.muted }}>
                WPA
            </span>
        </div>
        <Index each={props.options}>
            {(option) => (
                <div class="flex items-center gap-2.5 py-1">
                    <img
                        class="h-9 w-9 shrink-0 rounded"
                        style={{ border: `1px solid ${C.border}` }}
                        src={`https://ddragon.leagueoflegends.com/cdn/${props.version}/img/item/${option().itemId}.png`}
                        alt=""
                    />
                    <div class="min-w-0 flex-1 leading-tight">
                        <div class="truncate text-[14px] font-bold text-neutral-100">
                            {option().name}
                        </div>
                        <div
                            class="truncate text-[12.5px] font-semibold tabular-nums"
                            style={{ color: C.muted }}
                        >
                            <span
                                style={{
                                    color: option().affordable
                                        ? C.ahead
                                        : C.muted,
                                }}
                            >
                                {formatGold(option().remaining)} g
                            </span>
                            <Show when={option().inBuild}> · your build</Show>
                            <For each={option().fit}>
                                {(label) => (
                                    <span style={{ color: C.gold }}>
                                        {" "}
                                        · {label}
                                    </span>
                                )}
                            </For>
                        </div>
                    </div>
                    <span
                        class="text-[17px] font-bold tabular-nums"
                        style={{
                            color:
                                option().wpa > 0
                                    ? C.ahead
                                    : option().wpa < 0
                                      ? C.behind
                                      : C.muted,
                        }}
                    >
                        {formatWpa(option().wpa)}
                    </span>
                </div>
            )}
        </Index>
    </div>
);

const Label: Component<{ children: JSX.Element }> = (props) => (
    <span class="text-[14px] font-extrabold tracking-wide text-neutral-100">
        {props.children}
    </span>
);

const Value: Component<{
    value: number | undefined;
    target: number | undefined;
    digits: number;
    neutralWhenEqual?: boolean;
}> = (props) => {
    const color = () => {
        if (props.value === undefined || props.target === undefined)
            return "#eceef2";
        const v = Number(props.value.toFixed(props.digits));
        const t = Number(props.target.toFixed(props.digits));
        if (props.neutralWhenEqual && v === t) return C.muted;
        return v >= t ? C.ahead : C.behind;
    };
    return (
        <div class="flex items-baseline gap-1.5 tabular-nums">
            <span class="text-[19px] font-bold" style={{ color: color() }}>
                {props.value !== undefined
                    ? props.value.toFixed(props.digits)
                    : "–"}
            </span>
            <Show when={props.target !== undefined}>
                <span
                    class="text-[14px] font-semibold"
                    style={{ color: C.muted }}
                >
                    / {props.target!.toFixed(props.digits)}
                </span>
            </Show>
        </div>
    );
};

/** Difference from the target over time, with a dotted zero line. */
const Sparkline: Component<{ points: number[] }> = (props) => {
    const W = 64;
    const H = 20;
    const path = () => {
        const pts = props.points.slice(-24);
        if (pts.length < 2) return undefined;
        const max = Math.max(1, ...pts.map(Math.abs));
        return pts
            .map((v, i) => {
                const x = (i / (pts.length - 1)) * (W - 4) + 2;
                const y = H / 2 - (v / max) * (H / 2 - 2);
                return `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`;
            })
            .join(" ");
    };
    const lastY = () => {
        const p = path();
        return p ? Number(p.split(",").pop()) : H / 2;
    };
    const lastColor = () =>
        (props.points[props.points.length - 1] ?? 0) >= 0 ? C.ahead : C.behind;
    return (
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
            <line
                x1="0"
                x2={W}
                y1={H / 2}
                y2={H / 2}
                stroke={C.muted}
                stroke-width="1"
                stroke-dasharray="2 3"
                opacity="0.6"
            />
            <Show when={path()}>
                <path
                    d={path()}
                    fill="none"
                    stroke={lastColor()}
                    stroke-width="1.6"
                    stroke-linejoin="round"
                    stroke-linecap="round"
                />
                <circle cx={W - 2} cy={lastY()} r="2.2" fill={lastColor()} />
            </Show>
        </svg>
    );
};

// ── Tab panel ─────────────────────────────────────────────────────────────

const CoinIcon: Component<{ color: string }> = (props) => (
    <svg width="18" height="14" viewBox="0 0 18 14" aria-hidden="true">
        <ellipse
            cx="9"
            cy="10"
            rx="7"
            ry="3"
            fill={props.color}
            opacity="0.55"
        />
        <ellipse cx="9" cy="7" rx="7" ry="3" fill={props.color} opacity="0.8" />
        <ellipse cx="9" cy="4" rx="7" ry="3" fill={props.color} />
    </svg>
);

/**
 * Team totals laid out like the scoreboard: blue side on the left, red side
 * on the right, whichever one the Player is on. Colours stay ally blue,
 * enemy red.
 */
const TeamTotals: Component<{
    ally: number;
    enemy: number;
    allyOnLeft: boolean;
}> = (props) => {
    const diff = () => props.ally - props.enemy;
    const side = (left: boolean) =>
        left === props.allyOnLeft
            ? { gold: props.ally, color: C.ally }
            : { gold: props.enemy, color: C.enemy };
    return (
        <div
            class="flex items-center gap-3 rounded-md px-3 py-1 shadow-[0_4px_16px_rgba(0,0,0,0.5)]"
            style={{ background: C.panel, border: `1px solid ${C.border}` }}
        >
            <div class="flex items-center gap-1.5">
                <CoinIcon color={C.gold} />
                <span
                    class="text-[19px] font-bold tabular-nums"
                    style={{ color: side(true).color }}
                >
                    {formatGold(side(true).gold)}
                </span>
            </div>
            <div class="flex flex-col items-center -my-0.5">
                <Diamond
                    diff={diff()}
                    allyOnLeft={props.allyOnLeft}
                    size={20}
                />
                <span
                    class="text-[14px] font-bold tabular-nums leading-tight"
                    style={{ color: diffColor(diff()) }}
                >
                    {formatGold(Math.abs(diff()))}
                </span>
            </div>
            <div class="flex items-center gap-1.5">
                <CoinIcon color={C.gold} />
                <span
                    class="text-[19px] font-bold tabular-nums"
                    style={{ color: side(false).color }}
                >
                    {formatGold(side(false).gold)}
                </span>
            </div>
        </div>
    );
};

const diffColor = (diff: number) =>
    diff > 0 ? C.ally : diff < 0 ? C.enemy : C.muted;

/**
 * A gold-rimmed diamond with an arrow pointing at the side of the scoreboard
 * that is ahead. `diff` is ally − enemy.
 */
const Diamond: Component<{
    diff: number;
    allyOnLeft: boolean;
    size: number;
}> = (props) => (
    <div
        class="relative flex items-center justify-center"
        style={{ width: `${props.size}px`, height: `${props.size}px` }}
    >
        <div
            class="absolute inset-[3px] rotate-45 rounded-[2px]"
            style={{
                background: "rgba(6, 18, 28, 0.95)",
                border: `1.5px solid ${C.gold}`,
            }}
        />
        <svg
            class="relative"
            width={props.size * 0.42}
            height={props.size * 0.42}
            viewBox="0 0 10 10"
        >
            <Show
                when={props.diff !== 0}
                fallback={<circle cx="5" cy="5" r="1.6" fill={C.muted} />}
            >
                <path
                    d={
                        props.diff > 0 === props.allyOnLeft
                            ? "M7.5 1 L2 5 L7.5 9 Z"
                            : "M2.5 1 L8 5 L2.5 9 Z"
                    }
                    fill={diffColor(props.diff)}
                />
            </Show>
        </svg>
    </div>
);

const GoldDiffBadge: Component<{ diff: number; allyOnLeft: boolean }> = (
    props,
) => (
    <div class="flex flex-col items-center">
        <Diamond diff={props.diff} allyOnLeft={props.allyOnLeft} size={24} />
        <span
            class="mt-px rounded px-1 text-[14px] font-bold tabular-nums leading-tight"
            style={{
                color: diffColor(props.diff),
                background: "rgba(6, 10, 16, 0.75)",
            }}
        >
            {formatGold(Math.abs(props.diff))}
        </span>
    </div>
);

// ── Placement ─────────────────────────────────────────────────────────────

/**
 * A panel placed at fractions of the window. While `active` (Tab held), it
 * can be dragged, and the wheel over it calls `onWheel`. A `centered` panel
 * stays on the window's vertical center line and moves up and down only.
 */
const Draggable: Component<{
    active: boolean;
    centered?: boolean;
    ref: (el: HTMLElement) => void;
    pos: { x: number; y: number };
    scale: number;
    onMove: (x: number, y: number) => void;
    onWheel: (deltaY: number) => void;
    onDrop: () => void;
    children: JSX.Element;
}> = (props) => {
    const [dragging, setDragging] = createSignal(false);
    const onPointerDown = (e: PointerEvent) => {
        if (!props.active || e.button !== 0) return;
        e.preventDefault();
        const startX = e.clientX;
        const startY = e.clientY;
        const { x, y } = props.pos;
        setDragging(true);
        void invoke("overlay_set_dragging", { dragging: true });
        const move = (m: PointerEvent) => {
            props.onMove(
                clamp(x + (m.clientX - startX) / window.innerWidth, 0, 0.98),
                clamp(y + (m.clientY - startY) / window.innerHeight, 0, 0.98),
            );
        };
        const up = () => {
            window.removeEventListener("pointermove", move);
            window.removeEventListener("pointerup", up);
            setDragging(false);
            void invoke("overlay_set_dragging", { dragging: false });
            props.onDrop();
        };
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up);
    };
    return (
        <div
            ref={props.ref}
            class="absolute rounded-lg outline-offset-4 transition-[outline-color] duration-150"
            classList={{
                "cursor-grab outline-1 outline-dashed outline-transparent hover:outline-amber-300/70":
                    props.active && !dragging(),
                "cursor-grabbing outline-1 outline-dashed outline-amber-300/90":
                    dragging(),
            }}
            style={{
                left: `${props.pos.x * 100}%`,
                top: `${props.pos.y * 100}%`,
                transform: `${props.centered ? "translateX(-50%) " : ""}scale(${props.scale})`,
                "transform-origin": props.centered ? "top center" : "top left",
            }}
            onPointerDown={onPointerDown}
            onWheel={(e) => {
                if (!props.active) return;
                e.preventDefault();
                props.onWheel(e.deltaY);
            }}
        >
            {props.children}
        </div>
    );
};
