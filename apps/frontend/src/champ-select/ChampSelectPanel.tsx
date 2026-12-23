import { Component, Show, createEffect, createMemo, onCleanup } from "solid-js";
import { Role } from "@lockin/core/src/models/Role";
import { ClientState, useLolClient } from "../contexts/LolClientContext";
import { useDataset } from "../contexts/DatasetContext";
import { useDraftView } from "../contexts/DraftViewContext";
import { cn } from "../utils/style";
import { usePickTimer } from "./usePickTimer";
import { abyssMode } from "../aram/useAram";
import { useChampSelectQueue } from "./useChampSelectQueue";
import { adviceOffText } from "./AdviceGate";
import { champSelectStartedAt, itemSetSavedAt } from "./applied-state";
import { RunePreview } from "./RunePreview";
import { SwapHints } from "./SwapHints";
import { PickOrderStrip } from "../components/draft/PickOrderStrip";
import "./champ-select.css";

const POSITION_TO_ROLE: Record<string, Role> = {
    top: Role.Top,
    jungle: Role.Jungle,
    middle: Role.Middle,
    bottom: Role.Bottom,
    utility: Role.Support,
};

const PHASE_LABEL: Record<string, string> = {
    PLANNING: "Planning",
    BAN_PICK: "Bans and picks",
    FINALIZATION: "Finalization",
    GAME_STARTING: "Game starting",
};

/**
 * Champion select strip above the main view: the phase timer (highlighted on
 * the Player's own turn), the advice-off note, pending swap offers, the WPA
 * rune preview while the Player hovers, and in finalization a reminder when
 * the item set was not saved. Renders nothing outside champion select.
 */
export const ChampSelectPanel: Component = () => {
    const { clientState, champSelectSession } = useLolClient();
    const { dataset } = useDataset();
    const { setCurrentDraftView } = useDraftView();
    const timer = usePickTimer();
    const queue = useChampSelectQueue();
    const adviceOn = () => queue()?.adviceEnabled ?? true;

    // Lets the Builds apply bar glow in the last seconds of the own pick.
    createEffect(() => {
        const urgent = (timer()?.urgent ?? false) && adviceOn();
        document.documentElement.toggleAttribute("data-pick-urgent", urgent);
    });
    onCleanup(() =>
        document.documentElement.removeAttribute("data-pick-urgent"),
    );

    const me = createMemo(() => {
        const s = champSelectSession;
        const sel = s.myTeam.find((p) => p.cellId === s.localPlayerCellId);
        if (!sel) return undefined;
        const pick = s.actions
            .flat()
            .find(
                (a) =>
                    a.type === "pick" && a.actorCellId === s.localPlayerCellId,
            );
        const locked =
            pick?.completed && pick.championId > 0
                ? pick.championId
                : sel.championId > 0 && !pick
                  ? sel.championId
                  : undefined;
        const hovered = locked
            ? undefined
            : sel.championPickIntent || pick?.championId || undefined;
        return {
            role: POSITION_TO_ROLE[sel.assignedPosition],
            locked,
            hovered,
        };
    });

    const hoverPreview = createMemo(
        () => {
            const m = me();
            if (!adviceOn() || !m?.hovered || m.role === undefined)
                return undefined;
            if (!dataset()?.championData[String(m.hovered)]) return undefined;
            return { championKey: String(m.hovered), role: m.role };
        },
        undefined,
        {
            equals: (a, b) =>
                a?.championKey === b?.championKey && a?.role === b?.role,
        },
    );

    const itemSetMissing = () => {
        const t = timer();
        const locked = me()?.locked;
        if (!adviceOn() || t?.phase !== "FINALIZATION" || !locked) return false;
        const saved = itemSetSavedAt(locked);
        return (
            saved === undefined ||
            saved < champSelectStartedAt(champSelectSession.gameId)
        );
    };
    const lockedName = () =>
        dataset()?.championData[String(me()?.locked)]?.name ?? "your champion";

    const formatTime = (s: number) =>
        s >= 60
            ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`
            : `${s}`;

    const turnLabel = () => {
        const t = timer();
        if (t?.ownTurn === "pick") return "Your pick";
        if (t?.ownTurn === "ban") return "Your ban";
        return PHASE_LABEL[t?.phase ?? ""] ?? "Champion select";
    };

    return (
        <Show when={clientState() === ClientState.InChampSelect && timer()}>
            {(t) => (
                <div class="shrink-0 w-full px-2 lg:px-3 pt-2 flex flex-col gap-2">
                    <div
                        class={cn(
                            "flex items-center gap-3 h-10 pl-3 pr-1.5 rounded-lg border bg-white/[0.015] overflow-hidden",
                            t().ownTurn
                                ? "border-amber-300/50 bg-amber-300/[0.05]"
                                : "border-line",
                            t().urgent && "wpa-pick-urgent",
                        )}
                    >
                        <div
                            class="shrink-0 flex items-baseline gap-2"
                            data-testid="pick-timer"
                            data-own-turn={t().ownTurn}
                            data-urgent={t().urgent ? "" : undefined}
                        >
                            <span
                                class={cn(
                                    "text-sm font-medium whitespace-nowrap",
                                    t().ownTurn
                                        ? "text-amber-200"
                                        : "text-neutral-400",
                                )}
                            >
                                {turnLabel()}
                            </span>
                            <Show when={t().secondsLeft !== undefined}>
                                <span
                                    class={cn(
                                        "display tnum text-xl leading-none min-w-[2ch]",
                                        t().urgent
                                            ? "text-amber-300"
                                            : t().ownTurn
                                              ? "text-neutral-50"
                                              : "text-neutral-200",
                                    )}
                                    aria-label={`${t().secondsLeft} seconds left`}
                                >
                                    {formatTime(t().secondsLeft!)}
                                </span>
                            </Show>
                        </div>
                        <span
                            class={cn(
                                "shrink-0 w-px h-5",
                                t().ownTurn ? "bg-amber-300/30" : "bg-line",
                            )}
                            aria-hidden="true"
                        />
                        <PickOrderStrip />
                    </div>
                    <div class="flex flex-wrap items-center gap-2 empty:hidden">
                        <Show when={t().urgent && adviceOn()}>
                            <span class="text-xs text-amber-200">
                                Last seconds: lock in, then apply runes, spells
                                and the item set in{" "}
                                <button
                                    class="font-medium underline underline-offset-2 hover:text-amber-100"
                                    onClick={() =>
                                        setCurrentDraftView({ type: "builds" })
                                    }
                                >
                                    Builds
                                </button>
                                .
                            </span>
                        </Show>
                        <Show
                            when={
                                queue()?.adviceEnabled === false &&
                                !abyssMode(queue()?.kind)
                            }
                        >
                            <span
                                class="inline-flex items-center h-7 rounded-sm px-2.5 text-sm border border-line-strong text-neutral-300"
                                data-testid="advice-off"
                            >
                                {adviceOffText(queue()!.label)}
                            </span>
                        </Show>
                        <Show when={itemSetMissing()}>
                            <span
                                class="inline-flex items-center gap-1 h-7 rounded-sm px-2.5 text-sm bg-opponent/10 border border-opponent/40 text-neutral-100"
                                data-testid="item-set-reminder"
                            >
                                Item set for {lockedName()} not saved yet.
                                <button
                                    class="font-medium underline underline-offset-2 hover:text-white"
                                    onClick={() =>
                                        setCurrentDraftView({ type: "builds" })
                                    }
                                >
                                    Open Builds
                                </button>
                            </span>
                        </Show>
                    </div>
                    <SwapHints />
                    <Show when={hoverPreview()} keyed>
                        {(p) => (
                            <RunePreview
                                championKey={p.championKey}
                                role={p.role}
                            />
                        )}
                    </Show>
                </div>
            )}
        </Show>
    );
};
