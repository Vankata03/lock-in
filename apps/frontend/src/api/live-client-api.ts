import { invoke, isTauri } from "@tauri-apps/api/core";
import {
    sanitizeActivePlayer,
    sanitizeAllGameData,
    sanitizeEventData,
    sanitizePlayerList,
} from "@draftgap/core/src/client/live-client";

export type {
    LiveActivePlayer,
    LiveAllGameData,
    LiveFullRunes,
    LiveGameData,
    LiveGameEvent,
    LiveItem,
    LivePlayer,
    LiveScores,
    LiveTeam,
} from "@draftgap/core/src/client/live-client";

/*
 * In-game Live Client Data API. Every response goes through the core
 * sanitizer, so only scoreboard-visible fields reach the UI (no respawn
 * timers, no summoner spells, no enemy runes). Null when no game is running.
 */

async function liveClientGet(path: string): Promise<unknown> {
    if (!isTauri()) return null;
    return await invoke("live_client_get", { path });
}

export async function getAllGameData() {
    return sanitizeAllGameData(
        await liveClientGet("liveclientdata/allgamedata"),
    );
}

export async function getActivePlayer() {
    return sanitizeActivePlayer(
        await liveClientGet("liveclientdata/activeplayer"),
    );
}

/** Empty when no game is running. */
export async function getPlayerList() {
    return sanitizePlayerList(await liveClientGet("liveclientdata/playerlist"));
}

/** Empty when no game is running. */
export async function getEventData() {
    return sanitizeEventData(await liveClientGet("liveclientdata/eventdata"));
}
