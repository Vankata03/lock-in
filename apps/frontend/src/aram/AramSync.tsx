import { Component, createEffect, createMemo, on } from "solid-js";
import { ownChampionId } from "@lockin/core/src/mayhem/bench";
import { classifyQueue } from "@lockin/core/src/champ-select/queue";
import { useDraftView } from "../contexts/DraftViewContext";
import { useLolClient } from "../contexts/LolClientContext";
import {
    abyssMode,
    setShownMode,
    useAbyssSelect,
    useAramStats,
    useMayhemStats,
} from "./useAram";

/**
 * Loads the data of ARAM or ARAM: Mayhem once a lobby or champion select of
 * that mode is open, and shows the ARAM view when champion select starts and
 * each time the Player's champion changes. Renders nothing.
 */
export const AramSync: Component = () => {
    const { champSelectSession, lobby } = useLolClient();
    const { setCurrentDraftView } = useDraftView();
    const selectMode = useAbyssSelect();
    const mode = () => {
        const config = lobby()?.gameConfig;
        return (
            selectMode() ??
            abyssMode(
                classifyQueue(config?.queueId, undefined, !!config?.isCustom)
                    .kind,
            )
        );
    };
    useMayhemStats(() => mode() === "mayhem");
    useAramStats(() => mode() === "aram");

    // A memo, so that session updates without a new champion leave the view
    // the Player opened alone.
    const championKey = createMemo(() =>
        selectMode()
            ? `${selectMode()}:${champSelectSession.gameId}:${ownChampionId(champSelectSession) ?? 0}`
            : undefined,
    );
    createEffect(
        on(championKey, (key) => {
            const current = selectMode();
            if (!key || !current) return;
            setShownMode(current);
            // The draft sync may switch to Draft in the same update;
            // switching after it makes ARAM win.
            setTimeout(() => setCurrentDraftView({ type: "aram" }));
        }),
    );
    return null;
};
