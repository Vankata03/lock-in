import { Component, createEffect, on } from "solid-js";
import { useQueryClient } from "@tanstack/solid-query";
import { Role } from "@draftgap/core/src/models/Role";
import { useLolClient } from "../contexts/LolClientContext";
import { useBuild } from "../contexts/BuildContext";
import { useDraftView } from "../contexts/DraftViewContext";
import { getPickedChampionKey, useDraft } from "../contexts/DraftContext";
import { useCoachlessStatus } from "../hooks/useCoachlessStatus";
import { coachlessTier, prefetchBuildWpa } from "../api/coachless-queries";

const POSITION_TO_ROLE: Record<string, Role> = {
    top: Role.Top,
    jungle: Role.Jungle,
    middle: Role.Middle,
    bottom: Role.Bottom,
    utility: Role.Support,
};

/**
 * In champion select:
 * - while the player hovers a champion, prefetch its Coachless WPA so it is ready at lock-in;
 * - when the player locks in, open the Builds view on their own champion (once per lock-in).
 * Renders nothing.
 */
export const ChampSelectAutoFocus: Component = () => {
    const { champSelectSession, clientState } = useLolClient();
    const { setBuildPick } = useBuild();
    const { setCurrentDraftView } = useDraftView();
    const { allyTeam } = useDraft();
    const coachless = useCoachlessStatus();
    const queryClient = useQueryClient();

    let lastFocused: string | undefined;
    let lastPrefetched: string | undefined;

    const mine = () => {
        const s = champSelectSession;
        const index = s.myTeam.findIndex(
            (p) => p.cellId === s.localPlayerCellId,
        );
        if (index === -1) return undefined;
        const me = s.myTeam[index]!;
        const pickAction = s.actions
            .flat()
            .find(
                (a) =>
                    a.type === "pick" && a.actorCellId === s.localPlayerCellId,
            );
        return {
            index,
            gameId: s.gameId,
            role: me.assignedPosition
                ? POSITION_TO_ROLE[me.assignedPosition]
                : undefined,
            lockedChampion:
                pickAction?.completed && pickAction.championId > 0
                    ? pickAction.championId
                    : undefined,
            hoveredChampion:
                me.championPickIntent || pickAction?.championId || undefined,
        };
    };

    // Prefetch on hover. Needs an assigned role (ranked/draft); blind pick has none.
    createEffect(() => {
        const m = mine();
        const status = coachless();
        if (!m?.hoveredChampion || m.role === undefined || !status?.loggedIn)
            return;
        const key = `${m.gameId}:${m.hoveredChampion}:${m.role}:${coachlessTier()}`;
        if (key === lastPrefetched) return;
        lastPrefetched = key;
        void prefetchBuildWpa(
            queryClient,
            {
                championKey: String(m.hoveredChampion),
                role: m.role,
                // Free accounts can't filter by matchup; the panel starts unfiltered for them too.
                matchupIds: [],
                tierPreset: coachlessTier(),
            },
            status.subscribed,
        );
    });

    // Focus Builds on lock-in.
    createEffect(
        on(
            () =>
                [
                    clientState(),
                    mine()?.lockedChampion,
                    (() => {
                        const slot = allyTeam[mine()?.index ?? -1];
                        return slot ? getPickedChampionKey(slot) : undefined;
                    })(),
                ] as const,
            ([, locked, inDraft]) => {
                const m = mine();
                // Wait until the draft shows the pick too: right after start
                // the draft is still empty and an empty slot can't be opened.
                if (!m || !locked || inDraft !== String(locked)) return;
                const key = `${m.gameId}:${m.lockedChampion}`;
                if (key === lastFocused) return;
                lastFocused = key;
                // The champ select poll is still mid-batch here and may call
                // select(), which switches the view back to Draft. Switching
                // after it finishes makes Builds win and keeps every view
                // tab in sync.
                setTimeout(() => {
                    // Pick first: Builds, once open, falls back to the
                    // first ally when no pick is set.
                    setBuildPick({ team: "ally", index: m.index });
                    setCurrentDraftView({ type: "builds" });
                });
            },
        ),
    );

    return null;
};
