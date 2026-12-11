import {
    Component,
    createEffect,
    createMemo,
    createSignal,
    on,
    onCleanup,
} from "solid-js";
import { useQueryClient } from "@tanstack/solid-query";
import { Role } from "@draftgap/core/src/models/Role";
import { ClientState, useLolClient } from "../contexts/LolClientContext";
import { useBuild } from "../contexts/BuildContext";
import { useDraftView } from "../contexts/DraftViewContext";
import { getPickedChampionKey, useDraft } from "../contexts/DraftContext";
import { useCoachlessStatus } from "../hooks/useCoachlessStatus";
import { coachlessTier, prefetchBuildWpa } from "../api/coachless-queries";
import {
    buildLockInSnapshot,
    draftFromChampSelect,
    lockInSnapshotSignature,
} from "@draftgap/core/src/snapshot/build-lockin-snapshot";
import type { LockInSnapshot } from "@draftgap/core/src/snapshot/lockin-snapshot";
import { ownBuildAdvice, saveLockInSnapshot } from "../api/lockin-snapshot";
import { useAdviceEnabled } from "../champ-select/useChampSelectQueue";

/**
 * How long the lock-in snapshot waits for the Builds view to load the
 * Coachless data. After that it is written without it and written again
 * when the data arrives.
 */
const SNAPSHOT_ADVICE_WAIT_MS = 20_000;

/** A snapshot is written once its content has not changed for this long. */
const SNAPSHOT_SETTLE_MS = 1500;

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
 * - when the player locks in, open the Builds view on their own champion (once per lock-in);
 * - from lock-in to the end of champion select, save a lock-in snapshot
 *   (final draft and Build Advice) under `snapshots/<gameId>`, again each
 *   time its content changes (an enemy pick after lock-in, a trade, the
 *   Coachless data arriving). Nothing is applied to the client.
 * Renders nothing.
 */
export const ChampSelectAutoFocus: Component = () => {
    const { champSelectSession, clientState, gameflowSession } = useLolClient();
    const { setBuildPick } = useBuild();
    const { setCurrentDraftView } = useDraftView();
    const { allyTeam } = useDraft();
    const coachless = useCoachlessStatus();
    const queryClient = useQueryClient();
    // ARAM, Arena, custom games: no prefetch, no Builds auto-open, no snapshot.
    const adviceEnabled = useAdviceEnabled();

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
        if (!adviceEnabled()) return;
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
                    adviceEnabled() ? mine()?.lockedChampion : undefined,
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

    // Lock-in snapshot.
    const lockKey = createMemo(() => {
        const m = mine();
        if (clientState() !== ClientState.InChampSelect || !m?.lockedChampion)
            return undefined;
        if (!adviceEnabled()) return undefined;
        return `${m.gameId}:${m.lockedChampion}`;
    });
    const draft = createMemo(
        () => draftFromChampSelect(champSelectSession),
        undefined,
        {
            equals: (a, b) => JSON.stringify(a) === JSON.stringify(b),
        },
    );
    const playerRole = createMemo(() => mine()?.role);
    const [adviceWaitOver, setAdviceWaitOver] = createSignal<string>();
    createEffect(
        on(lockKey, (key) => {
            if (!key) return;
            const timer = setTimeout(
                () => setAdviceWaitOver(key),
                SNAPSHOT_ADVICE_WAIT_MS,
            );
            onCleanup(() => clearTimeout(timer));
        }),
    );
    // Writes wait until the content has been still for a moment, so data
    // that loads in steps (the rune page after the items) gives one write.
    let written: string | undefined;
    let pending: { snapshot: LockInSnapshot; signature: string } | undefined;
    let pendingTimer: ReturnType<typeof setTimeout> | undefined;
    const flushSnapshot = () => {
        clearTimeout(pendingTimer);
        const p = pending;
        pending = undefined;
        if (!p || p.signature === written) return;
        written = p.signature;
        saveLockInSnapshot({ ...p.snapshot, createdAt: Date.now() }).catch(
            (e) => console.warn("Could not save the lock-in snapshot", e),
        );
    };
    createEffect(() => {
        const key = lockKey();
        // Champion select ended: write what is still waiting.
        if (!key) return flushSnapshot();
        const championKey = key.split(":")[1]!;
        const advice = ownBuildAdvice();
        const adviceReady = advice?.championKey === championKey;
        if (!adviceReady && adviceWaitOver() !== key) return;
        const session = gameflowSession();
        const gameId = champSelectSession.gameId || session?.gameData?.gameId;
        if (!gameId) return;
        const snapshot = buildLockInSnapshot({
            gameId,
            createdAt: Date.now(),
            queueId: session?.gameData?.queue?.id,
            championKey,
            role: playerRole(),
            draft: draft(),
            advice,
        });
        const signature = lockInSnapshotSignature(snapshot);
        if (signature === pending?.signature) return;
        clearTimeout(pendingTimer);
        pending = { snapshot, signature };
        pendingTimer = setTimeout(flushSnapshot, SNAPSHOT_SETTLE_MS);
    });
    onCleanup(flushSnapshot);

    return null;
};
