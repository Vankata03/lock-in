import {
    Component,
    For,
    JSX,
    Show,
    createMemo,
    createResource,
    createSignal,
    onCleanup,
    onMount,
} from "solid-js";
import { createStore, produce, unwrap } from "solid-js/store";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
    OverlayTargets,
    targetsFromBenchmark,
} from "@lockin/core/src/overlay/benchmarks";
import {
    findSelf,
    itemGoldBoard,
    selfStats,
} from "@lockin/core/src/overlay/live-stats";
import type { LiveAllGameData } from "@lockin/core/src/client/live-client";
import { getAllGameData } from "../api/live-client-api";
import {
    DEFAULT_LAYOUT,
    OverlayLayout,
    fetchItemPrices,
    fetchSoloTier,
    loadBenchmark,
    loadLayout,
    saveLayout,
} from "./overlay-data";

const POLL_MS = 1000;

const formatGold = (gold: number) =>
    gold >= 10000
        ? `${(gold / 1000).toFixed(1)}k`
        : Math.round(gold).toLocaleString("en-US");

const formatDiff = (gold: number) =>
    `${gold > 0 ? "+" : gold < 0 ? "−" : ""}${formatGold(Math.abs(gold))}`;

const diffClass = (gold: number) =>
    gold > 0
        ? "text-emerald-300"
        : gold < 0
          ? "text-rose-300"
          : "text-neutral-300";

type OverlayStatus = { visible: boolean; tab: boolean; edit: boolean };

export const OverlayApp: Component = () => {
    const [status, setStatus] = createStore<OverlayStatus>({
        visible: false,
        tab: false,
        edit: false,
    });
    const [game, setGame] = createSignal<LiveAllGameData | null>(null);
    const [layout, setLayout] = createStore<OverlayLayout>(
        structuredClone(DEFAULT_LAYOUT),
    );
    const [prices] = createResource(fetchItemPrices);
    const [tier] = createResource(fetchSoloTier);

    onMount(async () => {
        const unlisten = await Promise.all([
            listen<boolean>("overlay-visible", (e) =>
                setStatus("visible", e.payload),
            ),
            listen<boolean>("overlay-tab", (e) => setStatus("tab", e.payload)),
            listen<boolean>("overlay-edit", (e) => {
                setStatus("edit", e.payload);
                // Leaving edit mode keeps the new positions.
                if (!e.payload)
                    void saveLayout(JSON.parse(JSON.stringify(unwrap(layout))));
            }),
        ]);
        onCleanup(() => unlisten.forEach((u) => u()));
        setStatus(await invoke<OverlayStatus>("overlay_status"));
        setLayout(await loadLayout());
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

    const show = () => status.visible && game() !== null;

    return (
        <div
            class="fixed inset-0 select-none text-neutral-100"
            classList={{
                invisible: !show() && !status.edit,
                "bg-black/20": status.edit,
            }}
        >
            <Show when={status.edit}>
                <div class="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-lg bg-neutral-950/90 px-4 py-3 text-sm text-center shadow-lg">
                    <div class="font-semibold text-amber-300">
                        Overlay edit mode
                    </div>
                    <div class="text-neutral-300">
                        Drag the panels. Scroll over the rows to change their
                        spacing.
                        <br />
                        Hold Tab in game to line the rows up with the
                        scoreboard.
                        <br />
                        Ctrl+Shift+L saves and returns to the game.
                    </div>
                </div>
            </Show>

            <Draggable
                edit={status.edit}
                pos={layout.stats}
                onMove={(x, y) => setLayout("stats", { x, y })}
            >
                <StatsStrip stats={stats()} targets={targets() ?? undefined} />
            </Draggable>

            <Show when={status.tab || status.edit}>
                <Draggable
                    edit={status.edit}
                    pos={layout.totals}
                    onMove={(x, y) => setLayout("totals", { x, y })}
                >
                    <div class="rounded bg-neutral-950/75 px-2 py-0.5 text-xs font-semibold tabular-nums flex gap-2 items-baseline">
                        <span class="text-ally">
                            {formatGold(board()?.ally ?? 0)}
                        </span>
                        <span class={diffClass(board()?.diff ?? 0)}>
                            {formatDiff(board()?.diff ?? 0)}
                        </span>
                        <span class="text-opponent">
                            {formatGold(board()?.enemy ?? 0)}
                        </span>
                    </div>
                </Draggable>
                <Draggable
                    edit={status.edit}
                    pos={layout.rows}
                    onMove={(x, y) =>
                        setLayout(
                            "rows",
                            produce((r) => {
                                r.x = x;
                                r.y = y;
                            }),
                        )
                    }
                    onWheel={(e) => {
                        if (!status.edit) return;
                        const step = e.deltaY > 0 ? 0.001 : -0.001;
                        setLayout("rows", "rowGap", (g) =>
                            Math.min(0.2, Math.max(0.01, g + step)),
                        );
                    }}
                >
                    <div
                        class="relative"
                        style={{
                            height: `calc(${layout.rows.rowGap * 400}vh + 1.25rem)`,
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
                                    class={`absolute left-0 whitespace-nowrap rounded bg-neutral-950/75 px-1.5 text-xs font-semibold tabular-nums ${diffClass(row?.diff ?? 0)}`}
                                    style={{
                                        top: `${layout.rows.rowGap * i() * 100}vh`,
                                    }}
                                >
                                    {formatDiff(row?.diff ?? 0)}
                                </div>
                            )}
                        </For>
                    </div>
                </Draggable>
            </Show>
        </div>
    );
};

const StatsStrip: Component<{
    stats: ReturnType<typeof selfStats>;
    targets: OverlayTargets | undefined;
}> = (props) => (
    <div class="flex gap-3 rounded-md bg-neutral-950/75 px-2.5 py-1 text-xs tabular-nums shadow">
        <Stat
            label="CS/min"
            value={props.stats?.csPerMin}
            target={props.targets?.csPerMin}
            digits={1}
        />
        <Stat
            label="KDA"
            value={props.stats?.kda}
            target={props.targets?.kda}
            digits={2}
        />
        <Stat
            label="Gold/min"
            value={props.stats?.goldPerMin}
            target={props.targets?.goldPerMin}
            digits={0}
        />
    </div>
);

const Stat: Component<{
    label: string;
    value: number | undefined;
    target: number | undefined;
    digits: number;
}> = (props) => {
    const ahead = () =>
        props.value !== undefined &&
        props.target !== undefined &&
        props.value >= props.target;
    return (
        <div class="flex items-baseline gap-1">
            <span class="text-neutral-400">{props.label}</span>
            <span
                class="font-semibold"
                classList={{
                    "text-emerald-300": props.target !== undefined && ahead(),
                    "text-rose-300":
                        props.value !== undefined &&
                        props.target !== undefined &&
                        !ahead(),
                }}
            >
                {props.value !== undefined
                    ? props.value.toFixed(props.digits)
                    : "–"}
            </span>
            <Show when={props.target !== undefined}>
                <span class="text-neutral-500">
                    / {props.target!.toFixed(props.digits)}
                </span>
            </Show>
        </div>
    );
};

/** A panel placed at fractions of the window; draggable in edit mode. */
const Draggable: Component<{
    edit: boolean;
    pos: { x: number; y: number };
    onMove: (x: number, y: number) => void;
    onWheel?: (e: WheelEvent) => void;
    children: JSX.Element;
}> = (props) => {
    const onPointerDown = (e: PointerEvent) => {
        if (!props.edit) return;
        e.preventDefault();
        const startX = e.clientX;
        const startY = e.clientY;
        const { x, y } = props.pos;
        const move = (m: PointerEvent) => {
            const clamp = (v: number) => Math.min(0.98, Math.max(0, v));
            props.onMove(
                clamp(x + (m.clientX - startX) / window.innerWidth),
                clamp(y + (m.clientY - startY) / window.innerHeight),
            );
        };
        const up = () => {
            window.removeEventListener("pointermove", move);
            window.removeEventListener("pointerup", up);
        };
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up);
    };
    return (
        <div
            class="absolute"
            classList={{
                "cursor-move outline-1 outline-dashed outline-amber-300/80 outline-offset-2":
                    props.edit,
            }}
            style={{
                left: `${props.pos.x * 100}%`,
                top: `${props.pos.y * 100}%`,
            }}
            onPointerDown={onPointerDown}
            onWheel={(e) => props.onWheel?.(e)}
        >
            {props.children}
        </div>
    );
};
