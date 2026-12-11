import { isTauri } from "@tauri-apps/api/core";
import { createEffect, on, onCleanup, onMount } from "solid-js";
import type {
    EogStatsInput,
    QueueContext,
} from "@draftgap/core/src/decision-log/decision-record";
import { getEndOfGameStats } from "../api/lcu-api";
import { lcuEventValue, onLcuEvent } from "../api/lcu-events";
import { useLolClient } from "../contexts/LolClientContext";
import { fillDecisionResults, recordDecision } from "./decision-store";

const EOG_URI = "/lol-end-of-game/v1/eog-stats-block";
/** Checks for W1's match-history record when the result was missing. */
const RESULT_RETRY_MS = [30_000, 120_000];

/**
 * Writes the decision log after each game: on the end-of-game stats event
 * and when the gameflow phase reaches EndOfGame. Records are merged per
 * gameId, so the two triggers never duplicate a game. Renders nothing.
 */
export function DecisionLogSync() {
    const { gameflowPhase, gameflowSession } = useLolClient();
    if (!isTauri()) return null;

    const timers: ReturnType<typeof setTimeout>[] = [];
    // One write at a time, so two triggers cannot interleave read and write.
    let queue: Promise<unknown> = Promise.resolve();

    const queueContext = (gameId: number): QueueContext | undefined => {
        const data = gameflowSession()?.gameData;
        if (data?.gameId !== gameId) return undefined;
        return {
            queueId: data.queue?.id,
            mapId: gameflowSession()?.map?.id ?? data.queue?.mapId,
            isCustom: data.isCustomGame,
        };
    };

    const record = (eog: EogStatsInput | null) => {
        if (typeof eog?.gameId !== "number") return;
        const gameId = eog.gameId;
        queue = queue
            .then(() => recordDecision(eog, queueContext(gameId)))
            .then((stored) => {
                if (stored && stored.win === null) {
                    for (const ms of RESULT_RETRY_MS)
                        timers.push(
                            setTimeout(
                                () =>
                                    void fillDecisionResults(gameId).catch(
                                        () => {},
                                    ),
                                ms,
                            ),
                        );
                }
            })
            .catch(() => {
                // Client gone or store unavailable; the next trigger retries.
            });
    };

    onMount(() => {
        void fillDecisionResults().catch(() => {});

        const unlisten = onLcuEvent<EogStatsInput>(EOG_URI, (event) => {
            if (event.eventType === "Delete") return;
            record(lcuEventValue(event));
        });
        onCleanup(unlisten);

        createEffect(
            on(gameflowPhase, (phase, previous) => {
                if (phase !== "EndOfGame" || previous === "EndOfGame") return;
                void getEndOfGameStats()
                    .then(record)
                    .catch(() => {});
            }),
        );
    });

    onCleanup(() => timers.forEach(clearTimeout));
    return null;
}
