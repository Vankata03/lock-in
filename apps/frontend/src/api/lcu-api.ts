import { invoke } from "@tauri-apps/api/core";
import {
    LolChampSelectChampSelectSession,
    LolChampSelectGridChampions,
    LolSummonerSummoner,
} from "../types/Lcu";

export async function getChampSelectSession(): Promise<LolChampSelectChampSelectSession | null> {
    return (await invoke(
        "get_champ_select_session",
    )) as LolChampSelectChampSelectSession | null;
}

export async function getCurrentSummoner(): Promise<LolSummonerSummoner | null> {
    return (await invoke("get_current_summoner")) as LolSummonerSummoner | null;
}

export async function getGridChampions(): Promise<LolChampSelectGridChampions | null> {
    return (await invoke(
        "get_grid_champions",
    )) as LolChampSelectGridChampions | null;
}

export async function getPickableChampionIds(): Promise<number[] | null> {
    return (await invoke("get_pickable_champion_ids")) as number[] | null;
}

/** Write (or read) one of the allowed client paths: spells, item sets, rune pages. */
export async function lcuRequest<T = unknown>(
    method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
    path: string,
    body?: unknown,
): Promise<T> {
    return (await invoke("lcu_request", {
        method,
        path,
        body: body ?? null,
    })) as T;
}

/** "None", "Lobby", "Matchmaking", "ReadyCheck", "ChampSelect", "InProgress", "EndOfGame", ... or null. */
export async function getGameflowPhase(): Promise<string | null> {
    return (await invoke("get_gameflow_phase")) as string | null;
}
