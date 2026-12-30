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
import { createStore, unwrap } from "solid-js/store";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { targetsFromBenchmark } from "@lockin/core/src/overlay/benchmarks";
import {
    findSelf,
    itemGoldBoard,
    liveGoalValue,
    positionRole,
    selfStats,
} from "@lockin/core/src/overlay/live-stats";
import {
    enemyFitFromItems,
    itemFitLabels,
    normalizeChampionName,
} from "@lockin/core/src/overlay/enemy-fit-items";
import { inventoryIds } from "@lockin/core/src/overlay/items";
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
import {
    FocusGoal,
    describeGoal,
    formatGoalValue,
    goalAppliesTo,
    goalMet,
} from "@lockin/core/src/progress/progress";
import {
    type LiveAllGameData,
    hasGameStarted,
} from "@lockin/core/src/client/live-client";
import type { OverlayPanelMode } from "@lockin/core/src/models/user/Config";
import { getAllGameData } from "../api/live-client-api";
import { Lead } from "../components/common/Lead";
import { createItemOrderRecorder } from "./item-order-recorder";
import { AugmentTiers } from "./AugmentTiers";
import { LoadingBoardView, useLoadingBoard } from "./LoadingBoard";
import { createLoadingPhase } from "./loading-phase";
import {
    fetchGameData,
    fetchSoloTier,
    loadBenchmark,
    loadCurrentSnapshot,
    loadLayout,
    loadMinimapScale,
    saveLayout,
} from "./overlay-data";
import {
    OVERLAY_RESET_LAYOUT_EVENT,
    readOverlaySettings,
} from "./overlay-settings";
import {
    MAX_MINIMAP_SCALE,
    OverlayLayout,
    PanelName,
    PanelPlace,
    abovePortraits,
    defaultLayout,
    panelSize,
} from "./panel-layout";
import { C, surface } from "./overlay-style";
import { Scoreboard, useScoreboard } from "./scoreboard";
import { formatWpa } from "../utils/wpa-format";

const POLL_MS = 1000;
/** While the game loads, so the board goes away as soon as it starts. */
const LOADING_POLL_MS = 400;

const PILL = surface("0 3px 9px rgba(0, 0, 0, 0.45)");
const PANEL = surface("0 6px 18px rgba(0, 0, 0, 0.42)");

const formatGold = (gold: number) => Math.round(gold).toLocaleString("en-US");

/** 25,480 as "25.5k"; below 1,000 the exact number. */
const formatShortGold = (gold: number) =>
    Math.round(gold) >= 1000
        ? `${(gold / 1000).toFixed(1)}k`
        : String(Math.round(gold));

const clamp = (v: number, lo: number, hi: number) =>
    Math.min(hi, Math.max(lo, v));

type OverlayStatus = { visible: boolean; tab: boolean };

export const OverlayApp: Component = () => {
    const [status, setStatus] = createStore<OverlayStatus>({
        visible: false,
        tab: false,
    });
    const [game, setGame] = createSignal<LiveAllGameData | null>(null);
    const [layout, setLayout] = createStore<OverlayLayout>(defaultLayout());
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
                setLayout(defaultLayout());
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

    const loadingBoard = useLoadingBoard();
    const [loading, setLoading] = createSignal(false);
    const loadingPhase = createLoadingPhase();

    let timer: number | undefined;
    const poll = async () => {
        const data = await getAllGameData().catch(() => null);
        setLoading(loadingPhase.update(data, Date.now()));
        setGame(
            data &&
                hasGameStarted(data) &&
                (data.activePlayer || data.allPlayers.length)
                ? data
                : null,
        );
        const next = readOverlaySettings();
        if (JSON.stringify(next) !== JSON.stringify(settings()))
            setSettings(next);
        reportRects();
        timer = window.setTimeout(
            poll,
            loadingPhase.over() ? POLL_MS : LOADING_POLL_MS,
        );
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

    const showGold = () =>
        status.visible && status.tab && settings().overlayShowGold;
    const scoreboard = useScoreboard(() => showGold() && game() !== null);

    const timers = createMemo(() => {
        const g = game();
        return g ? objectiveTimers(g) : [];
    });

    // The overlay window lives for one game, so its snapshot is loaded once.
    const [snapshot] = createResource(
        () => game() !== null || undefined,
        loadCurrentSnapshot,
    );
    // Own finished items, for the decision log. Only games with a snapshot,
    // because without a recommended build there is nothing to compare.
    const recordItemOrder = createItemOrderRecorder();
    createEffect(() => {
        const g = game();
        const self = g && findSelf(g);
        const book = gameData()?.items;
        const gameId = snapshot()?.gameId;
        if (!self || !g.gameData || !book || !gameId) return;
        recordItemOrder(
            gameId,
            inventoryIds(self.items),
            Math.round(g.gameData.gameTime),
            book,
        );
    });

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

    /** The Focus Goal, unless it says nothing about the Player's position. */
    const goal = createMemo(() => {
        const g = game();
        const self = g && findSelf(g);
        const value = settings().focusGoal;
        const role = positionRole(self?.position);
        return value && goalAppliesTo(value, role) ? value : null;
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
    /** Tab uncovers the game's own loading screen. */
    const showBoard = () =>
        status.visible && !status.tab && loading() && !!loadingBoard();
    const shows = (mode: OverlayPanelMode) =>
        show() && (mode === "always" || (mode === "tab" && status.tab));

    /** Where the panels sit until the Player moves them. */
    const [minimapScale] = createResource(loadMinimapScale);
    const homes: Record<PanelName, () => JSX.CSSProperties> = {
        // Below the game's frame rate and ping.
        stats: () => ({ right: "14px", top: "6.2%" }),
        timers: () => ({
            right: "14px",
            bottom: `${abovePortraits(minimapScale() ?? MAX_MINIMAP_SCALE) * 100}%`,
        }),
        items: () => ({ left: "14px", top: "7%" }),
    };

    const MovablePanel: Component<{
        name: PanelName;
        children: JSX.Element;
    }> = (props) => (
        <Draggable
            active={status.tab}
            ref={register}
            place={layout[props.name]}
            home={homes[props.name]()}
            onMove={(x, y) => setLayout(props.name, { x, y })}
            onWheel={(dy) =>
                setLayout(props.name, "scale", (s) =>
                    clamp(s + (dy > 0 ? -0.05 : 0.05), 0.6, 2),
                )
            }
            onDrop={persistLayout}
        >
            {props.children}
        </Draggable>
    );

    return (
        <div
            class="fixed inset-0 select-none font-medium tabular-nums"
            classList={{ invisible: !show() && !showBoard() }}
            style={{ "font-family": '"Figtree Variable", sans-serif' }}
        >
            <Show when={loading() && loadingBoard()}>
                {(board) => (
                    <LoadingBoardView board={board()} hidden={!showBoard()} />
                )}
            </Show>

            <Show when={game() !== null}>
                <AugmentTiers
                    active={status.visible && settings().overlayShowAugments}
                    championId={championId()}
                />
            </Show>

            <Show when={shows(settings().overlayStats)}>
                <MovablePanel name="stats">
                    <StatsPanel
                        stats={stats()}
                        targets={targets() ?? undefined}
                        goal={goal()}
                    />
                </MovablePanel>
            </Show>

            <Show when={shows(settings().overlayTimers) && timers().length > 0}>
                <MovablePanel name="timers">
                    <TimersPanel timers={timers()} />
                </MovablePanel>
            </Show>

            <Show
                when={shows(settings().overlayItems) && nextItems().length > 0}
            >
                <MovablePanel name="items">
                    <NextItemsPanel
                        options={nextItems()}
                        version={gameData()?.version ?? ""}
                    />
                </MovablePanel>
            </Show>

            <Show when={showGold() && scoreboard()}>
                {(place) => <ScoreboardGold place={place()} board={board()} />}
            </Show>
        </div>
    );
};

// ── Stats panel ───────────────────────────────────────────────────────────

const StatsPanel: Component<{
    stats: ReturnType<typeof selfStats>;
    targets: ReturnType<typeof targetsFromBenchmark> | undefined;
    goal: FocusGoal | null;
}> = (props) => (
    <div class="w-[232px] rounded-[18px] px-4 py-3" style={PANEL}>
        <StatRow
            label="CS / min"
            value={props.stats?.csPerMin}
            target={props.targets?.csPerMin}
            digits={1}
        />
        <StatRow
            label="Gold / min"
            value={props.stats?.goldPerMin}
            target={props.targets?.goldPerMin}
        />
        <StatRow
            label="Kill part."
            value={props.stats?.killParticipation}
            target={props.stats?.opponent?.killParticipation}
            unit="%"
        />
        <StatRow
            label="KDA"
            value={props.stats?.kda}
            target={props.targets?.kda}
            digits={1}
        />
        <StatRow
            label="Level"
            value={props.stats?.level}
            target={props.stats?.opponent?.level}
        />
        <Show when={props.goal}>
            {(goal) => <GoalRow goal={goal()} stats={props.stats} />}
        </Show>
    </div>
);

/** A number and how far it is above or below its target. */
const StatRow: Component<{
    label: string;
    value: number | undefined;
    target: number | undefined;
    digits?: number;
    unit?: string;
}> = (props) => {
    const digits = () => props.digits ?? 0;
    // Both are rounded first, so the difference matches the shown number.
    const diff = () =>
        props.value === undefined || props.target === undefined
            ? undefined
            : Number(props.value.toFixed(digits())) -
              Number(props.target.toFixed(digits()));
    const diffText = () => {
        const size = Math.abs(diff()!).toFixed(digits());
        if (Number(size) === 0) return "0";
        return `${diff()! > 0 ? "+" : "−"}${size}`;
    };
    const color = () => {
        if (diffText() === "0") return C.muted;
        return diff()! > 0 ? C.ahead : C.behind;
    };
    return (
        <div class="grid grid-cols-[1fr_54px_46px] items-baseline py-[3px] text-right text-[15px] leading-tight">
            <span class="text-left" style={{ color: C.label }}>
                {props.label}
            </span>
            <span class="text-[17px] font-bold" style={{ color: C.text }}>
                {props.value === undefined
                    ? "–"
                    : `${props.value.toFixed(digits())}${props.unit ?? ""}`}
            </span>
            <Show when={diff() !== undefined}>
                <span class="text-[14px]" style={{ color: color() }}>
                    {diffText()}
                </span>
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
        props.stats && liveGoalValue(props.goal.metric, props.stats);
    const color = () => {
        const v = value();
        if (v === undefined) return C.text;
        return goalMet(props.goal, v) ? C.ahead : C.behind;
    };
    return (
        <div
            class="mt-1.5 flex items-baseline justify-between gap-3 pt-1.5 text-[14px]"
            style={{
                "border-top": "1px solid rgba(255, 255, 255, 0.12)",
                color: C.muted,
            }}
        >
            <span class="text-[15px]" style={{ color: C.label }}>
                Goal
            </span>
            <span>
                <Show when={value() !== undefined}>
                    <span
                        class="text-[16px] font-bold"
                        style={{ color: color() }}
                    >
                        {formatGoalValue(props.goal.metric, value()!)}
                    </span>
                    {" / "}
                </Show>
                {describeGoal(props.goal)}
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

/** A countdown turns yellow this many seconds before the spawn. */
const SOON_S = 60;

const TimersPanel: Component<{ timers: ObjectiveTimer[] }> = (props) => (
    <div class="w-[204px] rounded-[18px] px-4 py-2" style={PANEL}>
        <Index each={props.timers}>
            {(t) => (
                <div class="flex items-center gap-2">
                    <img
                        class="-my-0.5 -ml-1 h-8 w-8 shrink-0"
                        src={`${MINIMAP_ICONS}${objectiveIcon(t())}.png`}
                        alt={t().element ?? ""}
                    />
                    <span class="flex-1 text-[15px]" style={{ color: C.label }}>
                        {OBJECTIVE_LABEL[t().kind]}
                    </span>
                    <span
                        class="text-[17px] font-bold"
                        style={{
                            color: t().up
                                ? C.ahead
                                : t().seconds <= SOON_S
                                  ? C.soon
                                  : C.text,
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
    <div class="w-[264px] rounded-[18px] px-4 py-2" style={PANEL}>
        <Index each={props.options}>
            {(option) => (
                <div class="flex items-center gap-2.5 py-1">
                    <img
                        class="h-[34px] w-[34px] shrink-0 rounded-[9px]"
                        src={`https://ddragon.leagueoflegends.com/cdn/${props.version}/img/item/${option().itemId}.png`}
                        alt=""
                    />
                    <div class="min-w-0 flex-1 leading-tight">
                        <div
                            class="truncate text-[15px]"
                            style={{ color: C.label }}
                        >
                            {option().name}
                        </div>
                        <div
                            class="truncate text-[14px]"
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
                            <Show when={option().inBuild}>, in build</Show>
                            <For each={option().fit}>
                                {(label) => (
                                    <span style={{ color: C.soon }}>
                                        , {label}
                                    </span>
                                )}
                            </For>
                        </div>
                    </div>
                    <span
                        class="text-[17px] font-bold"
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

// ── Tab panel ─────────────────────────────────────────────────────────────

/** The overlay window's height, which follows the game's resolution. */
function useWindowHeight() {
    const [height, setHeight] = createSignal(window.innerHeight);
    const onResize = () => setHeight(window.innerHeight);
    window.addEventListener("resize", onResize);
    onCleanup(() => window.removeEventListener("resize", onResize));
    return height;
}

/** The row height, in CSS pixels, at which the gold numbers have scale 1. */
const FULL_SIZE_ROW = 111;
/** Middle of the team totals, above the dragon emblem, in row heights. */
const TOTALS_ROW = -2.15;
/** The game draws the emblem this far right of the board's middle, in row heights. */
const EMBLEM_OFFSET = 0.017;
/**
 * Middle of the first difference, below the scoreboard's line, in row
 * heights: the free strip at the top of a row, clear of items and spells.
 */
const FIRST_ROW = 0.1;

/**
 * Gold on the game's scoreboard: team totals above the board and a
 * difference on each row. Place and size come from the scoreboard; the
 * mouse passes through to the game.
 */
const ScoreboardGold: Component<{
    place: Scoreboard;
    board: ReturnType<typeof itemGoldBoard> | undefined;
}> = (props) => {
    const allyOnLeft = () => props.board?.allyOnLeft ?? true;
    const height = useWindowHeight();
    /** Style for a box centered `rows` row heights below the line. */
    const at = (rows: number, right = 0) => ({
        left: `calc(${props.place.x * 100}% + ${right * props.place.row * height()}px)`,
        top: `${(props.place.y + rows * props.place.row) * 100}%`,
        transform: `translate(-50%, -50%) scale(${(props.place.row * height()) / FULL_SIZE_ROW})`,
    });
    return (
        <>
            <div class="absolute" style={at(TOTALS_ROW, EMBLEM_OFFSET)}>
                <TeamTotals
                    ally={props.board?.ally ?? 0}
                    enemy={props.board?.enemy ?? 0}
                    allyOnLeft={allyOnLeft()}
                />
            </div>
            <Index
                each={
                    props.board?.rows ??
                    Array.from({ length: 5 }, () => undefined)
                }
            >
                {(row, i) => (
                    <div class="absolute" style={at(FIRST_ROW + i)}>
                        <LeadPill
                            diff={row()?.diff ?? 0}
                            allyOnLeft={allyOnLeft()}
                        />
                    </div>
                )}
            </Index>
        </>
    );
};

/**
 * Team totals laid out like the scoreboard: blue side on the left, red side
 * on the right, whichever one the Player is on. Colours stay ally blue,
 * enemy red. Both sides are as wide as the longer number, so the lead stays
 * on the scoreboard's center line.
 */
const TeamTotals: Component<{
    ally: number;
    enemy: number;
    allyOnLeft: boolean;
}> = (props) => {
    const side = (left: boolean) =>
        left === props.allyOnLeft
            ? { gold: props.ally, color: C.ally }
            : { gold: props.enemy, color: C.enemy };
    return (
        <div
            class="grid h-12 grid-cols-[1fr_auto_1fr] items-center gap-4 rounded-full px-6 text-[25px] font-bold"
            style={PANEL}
        >
            <span class="text-right" style={{ color: side(true).color }}>
                {formatShortGold(side(true).gold)}
            </span>
            <div class="h-[26px] w-[90px] rounded-full bg-white/15 text-[15px] leading-[26px]">
                <GoldLead
                    diff={props.ally - props.enemy}
                    allyOnLeft={props.allyOnLeft}
                />
            </div>
            <span style={{ color: side(false).color }}>
                {formatShortGold(side(false).gold)}
            </span>
        </div>
    );
};

/** A smaller difference counts as even and gets no arrow. */
const EVEN_GOLD = 100;

/** A gold difference; `diff` is ally − enemy. */
const GoldLead: Component<{ diff: number; allyOnLeft: boolean }> = (props) => {
    const even = () => Math.abs(props.diff) < EVEN_GOLD;
    const side = () => (props.diff > 0 === props.allyOnLeft ? "left" : "right");
    return (
        <Lead
            side={even() ? undefined : side()}
            color={props.diff > 0 ? C.ally : C.enemy}
        >
            <span style={{ color: even() ? C.muted : C.text }}>
                {formatShortGold(Math.abs(props.diff))}
            </span>
        </Lead>
    );
};

const LeadPill: Component<{ diff: number; allyOnLeft: boolean }> = (props) => (
    <div
        class="h-[25px] rounded-full text-[16px] font-bold leading-[25px]"
        style={PILL}
    >
        <GoldLead diff={props.diff} allyOnLeft={props.allyOnLeft} />
    </div>
);

// ── Placement ─────────────────────────────────────────────────────────────

/**
 * A panel at `place`, or at `home` until it was moved. While `active` (Tab held), it
 * can be dragged, and the wheel over it calls `onWheel`.
 */
const Draggable: Component<{
    active: boolean;
    ref: (el: HTMLElement) => void;
    place: PanelPlace;
    /** Style that puts the panel in its default place. */
    home: JSX.CSSProperties;
    onMove: (x: number, y: number) => void;
    onWheel: (deltaY: number) => void;
    onDrop: () => void;
    children: JSX.Element;
}> = (props) => {
    const [dragging, setDragging] = createSignal(false);
    const height = useWindowHeight();
    let element!: HTMLDivElement;
    const position = (): JSX.CSSProperties => {
        const { x, y } = props.place;
        if (x !== undefined && y !== undefined)
            return {
                left: `${x * 100}%`,
                top: `${y * 100}%`,
                "transform-origin": "top left",
            };
        // Grows away from the edges it is attached to.
        const { right, bottom } = props.home;
        return {
            ...props.home,
            "transform-origin": `${bottom ? "bottom" : "top"} ${right ? "right" : "left"}`,
        };
    };
    const onPointerDown = (e: PointerEvent) => {
        if (!props.active || e.button !== 0) return;
        e.preventDefault();
        const startX = e.clientX;
        const startY = e.clientY;
        const rect = element.getBoundingClientRect();
        const x = rect.left / window.innerWidth;
        const y = rect.top / window.innerHeight;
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
            ref={(el) => {
                element = el;
                props.ref(el);
            }}
            class="absolute rounded-[18px] outline-offset-4 transition-[outline-color] duration-150"
            classList={{
                "cursor-grab outline-1 outline-dashed outline-transparent hover:outline-amber-300/70":
                    props.active && !dragging(),
                "cursor-grabbing outline-1 outline-dashed outline-amber-300/90":
                    dragging(),
            }}
            style={{
                ...position(),
                transform: `scale(${props.place.scale * panelSize(height())})`,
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
