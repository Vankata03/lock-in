import { isTauri } from "@tauri-apps/api/core";
import { emitTo, listen } from "@tauri-apps/api/event";
import { createQuery } from "@tanstack/solid-query";
import { createEffect, createMemo, onCleanup } from "solid-js";
import { classifyQueue } from "@lockin/core/src/champ-select/queue";
import { laneTips } from "@lockin/core/src/matchup/lane-tips";
import { Role } from "@lockin/core/src/models/Role";
import { OVERLAY_WINDOW_LABEL } from "@lockin/core/src/overlay/window-lifecycle";
import {
    BoardLane,
    buildLoadingBoard,
} from "@lockin/core/src/players/loading-board";
import { loadOpggMatchup } from "../api/matchup-api";
import { useWinChanceShown } from "../champ-select/useChampSelectQueue";
import { useDataset } from "../contexts/DatasetContext";
import { useExtraDraftAnalysis } from "../contexts/ExtraDraftAnalysisContext";
import { useLolClient } from "../contexts/LolClientContext";
import { useUser } from "../contexts/UserContext";
import {
    LOADING_BOARD_EVENT,
    LOADING_BOARD_REQUEST_EVENT,
} from "./loading-board-events";
import { shownStats } from "./player-stats";
import { useSeenPlayers } from "./useSeenPlayers";

/**
 * Sends the board of the loading screen to the overlay window. The stats stay
 * in memory on both sides (ADR 0002). Renders nothing.
 */
export function LoadingBoardSync() {
    if (!isTauri()) return null;
    const seen = useSeenPlayers();
    const { dataset } = useDataset();
    const { config } = useUser();
    const { gameflowSession } = useLolClient();
    const { gamePlan } = useExtraDraftAnalysis();
    const winChanceShown = useWinChanceShown();

    const wanted = () => config.overlayEnabled && config.overlayShowLoading;
    const nameOf = (championId: number) =>
        dataset()?.championData[String(championId)]?.name;

    /** The Player and the enemy in the same role, when both are known. */
    const laners = createMemo(() => {
        const s = seen();
        if (!wanted() || s?.stage !== "game") return undefined;
        const me = s.ally.find((p) => p.isMe);
        if (!me?.championId || me.role === null) return undefined;
        const enemy = s.opponent.find((p) => p.role === me.role);
        if (!enemy?.championId) return undefined;
        const champion = nameOf(me.championId);
        const opponent = nameOf(enemy.championId);
        return champion && opponent
            ? { champion, opponent, role: me.role }
            : undefined;
    });
    // The same cached answer as the lane matchup in Analysis.
    const opgg = createQuery(() => ({
        queryKey: [
            "opgg-matchup",
            laners()?.champion,
            laners()?.opponent,
            laners()?.role,
        ],
        queryFn: () => {
            const { champion, opponent, role } = laners()!;
            return loadOpggMatchup(champion, opponent, role);
        },
        enabled:
            laners() !== undefined && laners()!.champion !== laners()!.opponent,
        staleTime: Infinity,
        retry: 1,
    }));
    const lane = createMemo((): BoardLane | undefined => {
        const l = laners();
        if (!l) return undefined;
        const { champion, opponent, role } = l;
        const own =
            role === Role.Bottom || role === Role.Support
                ? laneTips(
                      opponent,
                      role === Role.Support ? "support" : "carry",
                  )
                : null;
        const matchup = opgg.data;
        return {
            champion,
            opponent,
            advantage: matchup?.laneAdvantage ?? null,
            playStyle: matchup?.playStyle ?? null,
            tip: own?.tips[0] ?? matchup?.tip ?? null,
        };
    });

    const board = createMemo(() => {
        if (!wanted()) return null;
        const g = gameflowSession();
        const queue = g?.gameData?.queue;
        const plan = winChanceShown() ? gamePlan() : undefined;
        const flex = classifyQueue(queue?.id, undefined, false).kind;
        return buildLoadingBoard({
            seen: seen(),
            gameId: g?.gameData?.gameId,
            mapId: g?.map?.id || queue?.mapId || 11,
            queue: flex === "flex" ? "flex" : "solo",
            facts: shownStats,
            championName: nameOf,
            plan: plan && {
                winrate: plan.winrate,
                early: plan.early,
                late: plan.late,
                timing: plan.timing,
            },
            lane: lane(),
        });
    });

    const send = () =>
        void emitTo(OVERLAY_WINDOW_LABEL, LOADING_BOARD_EVENT, board()).catch(
            (e) => console.error("loading board", e),
        );
    createEffect((before: string | undefined) => {
        const json = JSON.stringify(board());
        if (before !== undefined && json !== before) send();
        return json;
    });
    // An event handler: it reads the board as it is when the request comes.
    // eslint-disable-next-line solid/reactivity
    const unlisten = listen(LOADING_BOARD_REQUEST_EVENT, () => send());
    unlisten.catch((e) => console.error("loading board", e));
    onCleanup(() => void unlisten.then((u) => u()).catch(() => undefined));
    return null;
}
