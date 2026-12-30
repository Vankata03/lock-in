import { invoke } from "@tauri-apps/api/core";
import type { GameTimelineInput } from "@lockin/core/src/pool-comfort/game-record";
import {
    LolChampSelectChampSelectSession,
    LolChampSelectGridChampions,
    LolSummonerSummoner,
} from "../types/Lcu";
import {
    LcuChampionMastery,
    LcuEndOfGameStats,
    LcuGameflowSession,
    LcuLobby,
    LcuMatchHistory,
    LcuMatchHistoryGame,
    LcuPerkInventory,
    LcuPlayerProfile,
    LcuRankedStats,
    LcuRunePage,
} from "../types/LcuClientData";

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

/**
 * GET one path from the read allowlist (`LCU_READ_PREFIXES` in `lcu_read.rs`),
 * query string included. Null when the endpoint has no data (404, or 403 in
 * champion select).
 */
export async function lcuGet<T>(path: string): Promise<T | null> {
    return (await invoke("lcu_get", { path })) as T | null;
}

export async function getGameflowSession() {
    return lcuGet<LcuGameflowSession>("lol-gameflow/v1/session");
}

export async function getLobby() {
    return lcuGet<LcuLobby>("lol-lobby/v2/lobby");
}

/** Games `begIndex` to `endIndex` (inclusive), newest first. */
export async function getMatchHistory(begIndex: number, endIndex: number) {
    return lcuGet<LcuMatchHistory>(
        `lol-match-history/v1/products/lol/current-summoner/matches?begIndex=${Math.trunc(begIndex)}&endIndex=${Math.trunc(endIndex)}`,
    );
}

/** Games `begIndex` to `endIndex` (inclusive) of any player, newest first. */
export async function getPlayerMatchHistory(
    puuid: string,
    begIndex: number,
    endIndex: number,
) {
    return lcuGet<LcuMatchHistory>(
        `lol-match-history/v1/products/lol/${encodeURIComponent(puuid)}/matches?begIndex=${Math.trunc(begIndex)}&endIndex=${Math.trunc(endIndex)}`,
    );
}

/** Any player's ranked stats; `losses` is 0 when the client withholds it. */
export async function getPlayerRankedStats(puuid: string) {
    return lcuGet<LcuRankedStats>(
        `lol-ranked/v1/ranked-stats/${encodeURIComponent(puuid)}`,
    );
}

/** Any player's mastery of every champion they played. */
export async function getPlayerMastery(puuid: string) {
    return lcuGet<LcuChampionMastery[]>(
        `lol-champion-mastery/v1/${encodeURIComponent(puuid)}/champion-mastery`,
    );
}

export async function getPlayerProfile(puuid: string) {
    return lcuGet<LcuPlayerProfile>(
        `lol-summoner/v2/summoners/puuid/${encodeURIComponent(puuid)}`,
    );
}

export async function getMatchHistoryGame(gameId: number) {
    return lcuGet<LcuMatchHistoryGame>(
        `lol-match-history/v1/games/${Math.trunc(gameId)}`,
    );
}

export async function getGameTimeline(gameId: number) {
    return lcuGet<GameTimelineInput>(
        `lol-match-history/v1/game-timelines/${Math.trunc(gameId)}`,
    );
}

export async function getChampionMastery() {
    return lcuGet<LcuChampionMastery[]>(
        "lol-champion-mastery/v1/local-player/champion-mastery",
    );
}

export async function getPerkInventory() {
    return lcuGet<LcuPerkInventory>("lol-perks/v1/inventory");
}

export async function getRunePages() {
    return lcuGet<LcuRunePage[]>("lol-perks/v1/pages");
}

export async function getCurrentRunePage() {
    return lcuGet<LcuRunePage>("lol-perks/v1/currentpage");
}

export async function getEndOfGameStats() {
    return lcuGet<LcuEndOfGameStats>("lol-end-of-game/v1/eog-stats-block");
}

export async function getRankedStats() {
    return lcuGet<LcuRankedStats>("lol-ranked/v1/current-ranked-stats");
}

/** The Player's in-game settings; only the parts Lock-In reads are typed. */
export async function getGameSettings() {
    return lcuGet<{ HUD?: { MinimapScale?: number } }>(
        "lol-game-settings/v1/game-settings",
    );
}

/** The client's game version string, e.g. "15.24.123.4567" (needs live check). */
export async function getGameVersion() {
    return lcuGet<string>("lol-patch/v1/game-version");
}
