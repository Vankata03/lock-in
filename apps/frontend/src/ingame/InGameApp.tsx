import {
    Component,
    For,
    Show,
    createSignal,
    onCleanup,
    onMount,
} from "solid-js";
import {
    INITIAL_INGAME_STATE,
    InGameContext,
    InGameState,
    stepInGame,
} from "@draftgap/core/src/ingame/advice";
import type { BuyMoment } from "@draftgap/core/src/ingame/buy-moments";
import type { RuneDiff } from "@draftgap/core/src/ingame/rune-check";
import { gameIdFromSearch } from "@draftgap/core/src/ingame/window-lifecycle";
import {
    LOCKIN_SNAPSHOT_VERSION,
    LockInSnapshot,
    lockInSnapshotStoreName,
} from "@draftgap/core/src/snapshot/lockin-snapshot";
import { getAllGameData } from "../api/live-client-api";
import { listStore, readStore } from "../api/local-store";
import { InGameStatic, fetchInGameStatic, itemIconUrl } from "./ddragon";

/** Poll interval while a game answers, and while it does not. */
const POLL_MS = 1000;
const IDLE_POLL_MS = 4000;

const formatTime = (seconds: number) => {
    const s = Math.max(0, Math.floor(seconds));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

const formatWpa = (wpa: number) => `${wpa >= 0 ? "+" : ""}${wpa.toFixed(2)}`;

/** A snapshot found without a gameId counts only if it is this recent. */
const RECENT_SNAPSHOT_MS = 2 * 60 * 60 * 1000;

/**
 * The newest snapshot, for when the window opened before the client reported
 * the gameId. Game ids grow over time, so the highest id is the newest game.
 */
async function loadRecentSnapshot() {
    try {
        const ids = (await listStore("snapshots/"))
            .map((name) => Number(name.split("/")[1]))
            .filter((id) => Number.isFinite(id));
        if (!ids.length) return null;
        const snapshot = await loadSnapshot(Math.max(...ids));
        return snapshot && Date.now() - snapshot.createdAt < RECENT_SNAPSHOT_MS
            ? snapshot
            : null;
    } catch {
        return null;
    }
}

async function loadSnapshot(
    gameId: number | undefined,
): Promise<LockInSnapshot | null> {
    if (gameId === undefined) return loadRecentSnapshot();
    try {
        const snapshot = await readStore<LockInSnapshot>(
            lockInSnapshotStoreName(gameId),
        );
        return snapshot?.version === LOCKIN_SNAPSHOT_VERSION ? snapshot : null;
    } catch {
        return null;
    }
}

const RUNE_SLOT_NAMES: Record<RuneDiff["slot"], string> = {
    keystone: "Keystone",
    primaryStyle: "Primary tree",
    subStyle: "Secondary tree",
    primary1: "Primary row 1",
    primary2: "Primary row 2",
    primary3: "Primary row 3",
    secondaryA: "Secondary",
    secondaryB: "Secondary",
    offense: "Offense shard",
    flex: "Flex shard",
    defense: "Defense shard",
};

export const InGameApp: Component = () => {
    const gameId = gameIdFromSearch(window.location.search);
    const [ctx, setCtx] = createSignal<InGameContext>();
    const [staticData, setStaticData] = createSignal<InGameStatic | null>(null);
    const [state, setState] = createSignal<InGameState>(INITIAL_INGAME_STATE);
    const [connected, setConnected] = createSignal(false);

    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;

    const poll = async () => {
        let delay = IDLE_POLL_MS;
        try {
            const data = await getAllGameData();
            setConnected(data !== null && data.activePlayer !== null);
            const context = ctx();
            if (data && data.activePlayer && context) {
                setState((s) => stepInGame(s, data, context));
                delay = POLL_MS;
            }
        } catch {
            setConnected(false);
        }
        if (!stopped) timer = setTimeout(poll, delay);
    };

    onMount(async () => {
        const [snapshot, ddragon] = await Promise.all([
            loadSnapshot(gameId),
            fetchInGameStatic(),
        ]);
        setStaticData(ddragon);
        setCtx({
            snapshot,
            book: ddragon?.items ?? {},
            champions: ddragon?.champions ?? null,
        });
        if (!stopped) void poll();
    });
    onCleanup(() => {
        stopped = true;
        clearTimeout(timer);
    });

    const live = () => state().last;
    const advice = () => state().advice;
    const book = () => ctx()?.book ?? {};
    const itemName = (id: number) => book()[id]?.name ?? `Item ${id}`;
    const runeName = (id: number | null) =>
        id === null ? "none" : (staticData()?.runeNames[id] ?? `Rune ${id}`);
    const icon = (id: number) => {
        const version = staticData()?.version;
        return version ? itemIconUrl(version, id) : undefined;
    };
    const gold = () => Math.floor(live()?.activePlayer?.currentGold ?? 0);
    // Affordability follows the live gold; the price itself only changes at Buy Moments.
    const nextAffordable = () => {
        const next = advice()?.next;
        return next ? gold() >= next.remainingCost : false;
    };

    const momentText = (m: BuyMoment) => {
        switch (m.reason) {
            case "death":
                return "Dead";
            case "purchase":
                return `Bought ${itemName(m.itemId!)}`;
            case "gold":
                return `Gold ≥ ${m.gold}`;
            case "enemyItem":
                return `${m.championName}: ${itemName(m.itemId!)}`;
        }
    };

    const ItemIcon = (props: { id: number; size?: string }) => (
        <Show
            when={icon(props.id)}
            fallback={
                <span
                    class={`${props.size ?? "w-7 h-7"} rounded bg-white/[0.06] shrink-0`}
                />
            }
        >
            {(src) => (
                <img
                    src={src()}
                    alt={itemName(props.id)}
                    class={`${props.size ?? "w-7 h-7"} rounded ring-1 ring-white/10 shrink-0`}
                />
            )}
        </Show>
    );

    const Label = (props: { text: string }) => (
        <span class="text-[10px] leading-none rounded px-1.5 py-1 bg-amber-300/10 text-amber-200 ring-1 ring-inset ring-amber-300/20 whitespace-nowrap">
            {props.text}
        </span>
    );

    return (
        <div class="min-h-screen bg-canvas text-neutral-100 text-[13px] p-3 flex flex-col gap-3">
            <header class="flex items-center justify-between gap-2">
                <span class="font-semibold text-neutral-50">In game</span>
                <div class="flex items-center gap-3 tnum">
                    <span data-testid="game-time">
                        <span class="text-neutral-500">Time </span>
                        {formatTime(live()?.gameData?.gameTime ?? 0)}
                    </span>
                    <span data-testid="gold">
                        <span class="text-neutral-500">Gold </span>
                        <span class="text-amber-300">{gold()}</span>
                    </span>
                </div>
            </header>

            <Show when={!connected()}>
                <p class="text-neutral-400">Waiting for the game…</p>
            </Show>

            <Show when={ctx() && !ctx()!.snapshot}>
                <p
                    data-testid="no-snapshot"
                    class="rounded-lg bg-white/[0.03] ring-1 ring-inset ring-white/[0.06] px-3 py-2 text-neutral-400"
                >
                    No Build Advice saved for this game
                </p>
            </Show>

            <Show when={advice()?.runeDiffs?.length}>
                <div
                    data-testid="rune-warning"
                    class="rounded-lg bg-red-500/10 ring-1 ring-inset ring-red-400/30 px-3 py-2 text-red-200"
                >
                    <span class="font-medium">
                        Runes differ from Build Advice:{" "}
                    </span>
                    <For each={advice()!.runeDiffs!}>
                        {(d, i) => (
                            <span>
                                {i() > 0 ? "; " : ""}
                                {RUNE_SLOT_NAMES[d.slot]} {runeName(d.actual)}{" "}
                                (saved: {runeName(d.expected)})
                            </span>
                        )}
                    </For>
                </div>
            </Show>

            <Show when={advice()?.next}>
                {(next) => (
                    <section
                        data-testid="next-purchase"
                        class="rounded-lg bg-primary ring-1 ring-inset ring-white/[0.06] p-3 flex flex-col gap-2"
                    >
                        <span class="text-[11px] uppercase tracking-wide text-neutral-500">
                            Next purchase
                        </span>
                        <div class="flex items-center gap-2.5">
                            <ItemIcon id={next().itemId} size="w-10 h-10" />
                            <div class="flex flex-col min-w-0">
                                <span class="font-medium truncate">
                                    {itemName(next().itemId)}
                                </span>
                                <span class="tnum text-neutral-400">
                                    {next().remainingCost}
                                    <Show
                                        when={
                                            next().remainingCost !==
                                            next().totalCost
                                        }
                                    >
                                        {" "}
                                        / {next().totalCost}
                                    </Show>{" "}
                                    gold
                                </span>
                            </div>
                            <span
                                data-testid="affordable"
                                class="ml-auto text-xs font-medium rounded px-2 py-1"
                                classList={{
                                    "bg-emerald-500/15 text-emerald-300":
                                        nextAffordable(),
                                    "bg-white/[0.05] text-neutral-400":
                                        !nextAffordable(),
                                }}
                            >
                                Affordable: {nextAffordable() ? "yes" : "no"}
                            </span>
                        </div>
                        <Show when={!nextAffordable() && next().component}>
                            {(c) => (
                                <div class="flex items-center gap-2 text-neutral-300">
                                    <span class="text-neutral-500">
                                        Affordable component:
                                    </span>
                                    <ItemIcon id={c().itemId} size="w-5 h-5" />
                                    <span>{itemName(c().itemId)}</span>
                                    <span class="tnum text-neutral-400">
                                        {c().remainingCost}
                                    </span>
                                </div>
                            )}
                        </Show>
                    </section>
                )}
            </Show>

            <Show when={advice()?.path.length}>
                <section class="flex flex-col gap-1">
                    <div class="flex items-center text-[11px] uppercase tracking-wide text-neutral-500 px-1">
                        <span>Build path</span>
                        <span class="ml-auto">WPA · Confidence</span>
                    </div>
                    <For each={advice()!.path}>
                        {(row) => (
                            <div
                                data-testid="path-row"
                                class="flex items-center gap-2 rounded-md px-1.5 py-1"
                                classList={{
                                    "opacity-50": row.status !== "todo",
                                    "bg-white/[0.04]":
                                        advice()!.next?.itemId === row.itemId,
                                }}
                            >
                                <ItemIcon id={row.itemId} />
                                <div class="flex flex-col min-w-0 gap-1">
                                    <span class="truncate">
                                        {itemName(row.itemId)}
                                        <Show when={row.status === "owned"}>
                                            <span class="text-emerald-400">
                                                {" "}
                                                ✓ owned
                                            </span>
                                        </Show>
                                        <Show when={row.status === "passed"}>
                                            <span class="text-neutral-500">
                                                {" "}
                                                (start)
                                            </span>
                                        </Show>
                                    </span>
                                    <Show when={row.labels.length}>
                                        <span class="flex flex-wrap gap-1">
                                            <For each={row.labels}>
                                                {(l) => <Label text={l} />}
                                            </For>
                                        </span>
                                    </Show>
                                </div>
                                <span class="ml-auto tnum text-right whitespace-nowrap">
                                    <Show
                                        when={row.wpa !== null}
                                        fallback={
                                            <span class="text-neutral-600">
                                                —
                                            </span>
                                        }
                                    >
                                        {formatWpa(row.wpa!)}
                                        <span class="text-neutral-500">
                                            {" "}
                                            · {row.confidence}
                                        </span>
                                    </Show>
                                </span>
                            </div>
                        )}
                    </For>
                </section>
            </Show>

            <Show when={advice()}>
                <section
                    data-testid="enemy-fit"
                    class="flex flex-wrap items-center gap-1.5"
                >
                    <span class="text-neutral-500">Enemy Fit:</span>
                    <Show
                        when={advice()!.teamLabels.length}
                        fallback={<span class="text-neutral-500">none</span>}
                    >
                        <For each={advice()!.teamLabels}>
                            {(l) => <Label text={l} />}
                        </For>
                    </Show>
                </section>
            </Show>

            <Show when={state().lastMoments.length}>
                <section
                    data-testid="buy-moment"
                    class="text-neutral-300 border-t border-white/[0.06] pt-2"
                >
                    <span class="text-neutral-500">
                        Buy Moment{" "}
                        {formatTime(state().lastMoments[0]!.gameTime)}:{" "}
                    </span>
                    <For each={state().lastMoments}>
                        {(m, i) => (
                            <span>
                                {i() > 0 ? " · " : ""}
                                {momentText(m)}
                            </span>
                        )}
                    </For>
                </section>
            </Show>
        </div>
    );
};
