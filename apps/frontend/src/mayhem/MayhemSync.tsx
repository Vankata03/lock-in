import { Component, createEffect, createMemo, on } from "solid-js";
import { ownChampionId } from "@lockin/core/src/mayhem/bench";
import { classifyQueue } from "@lockin/core/src/champ-select/queue";
import { useDraftView } from "../contexts/DraftViewContext";
import { useLolClient } from "../contexts/LolClientContext";
import { useInMayhemSelect, useMayhemStats } from "./useMayhem";

/**
 * Loads the Mayhem data once a Mayhem lobby or champion select is open, and
 * shows the Mayhem view when champion select starts and each time the
 * Player's champion changes. Renders nothing.
 */
export const MayhemSync: Component = () => {
    const { champSelectSession, lobby } = useLolClient();
    const { setCurrentDraftView } = useDraftView();
    const inSelect = useInMayhemSelect();
    const inLobby = () => {
        const config = lobby()?.gameConfig;
        return (
            classifyQueue(config?.queueId, undefined, !!config?.isCustom)
                .kind === "mayhem"
        );
    };
    useMayhemStats(() => inSelect() || inLobby());

    // A memo, so that session updates without a new champion leave the view
    // the Player opened alone.
    const championKey = createMemo(() =>
        inSelect()
            ? `${champSelectSession.gameId}:${ownChampionId(champSelectSession) ?? 0}`
            : undefined,
    );
    createEffect(
        on(championKey, (key) => {
            if (!key) return;
            // The draft sync may switch to Draft in the same update;
            // switching after it makes Mayhem win.
            setTimeout(() => setCurrentDraftView({ type: "mayhem" }));
        }),
    );
    return null;
};
