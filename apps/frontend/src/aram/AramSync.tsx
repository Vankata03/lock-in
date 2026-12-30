import { Component, createEffect, createMemo, on } from "solid-js";
import { ownChampionId } from "@lockin/core/src/mayhem/bench";
import { useDraftView } from "../contexts/DraftViewContext";
import { useLolClient } from "../contexts/LolClientContext";
import {
    setShownMode,
    useAbyssLobby,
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
    const { champSelectSession } = useLolClient();
    const { setCurrentDraftView } = useDraftView();
    const selectMode = useAbyssSelect();
    const lobbyMode = useAbyssLobby();
    const mode = () => selectMode() ?? lobbyMode();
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
