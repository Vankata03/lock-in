// The board shown over the loading screen: both teams side by side, with
// what the League client says about each player. See ADR 0007.
import type { GamePlan } from "../draft/game-plan";
import type { OpggMatchup } from "../matchup/opgg";
import type { Role } from "../models/Role";
import type { Team } from "../models/Team";
import {
    PlayerGame,
    PlayerRank,
    RankedQueue,
    RankedStatsInput,
    SeenPlayer,
    SeenPlayers,
    WinLoss,
    rankFrom,
    winLoss,
} from "./players";

/** What was read about one player. Undefined while loading, null without an answer. */
export type PlayerFacts = {
    isPrivate: boolean;
    level: number | null;
    ranked: RankedStatsInput | null | undefined;
    games: PlayerGame[] | null | undefined;
    mastery: ChampionMastery[] | null | undefined;
};

export type ChampionMastery = {
    championId: number;
    championLevel: number;
    championPoints: number;
};

export type ChampionRecord = WinLoss & {
    /** Kills and assists per death; null without games. */
    kda: number | null;
};

export type BoardPlayer = {
    championId: number | null;
    championName: string | null;
    role: Role | null;
    isMe: boolean;
    /**
     * - `hidden`: the client names no player here (hidden, or a bot).
     * - `private`: the player hides their profile.
     */
    status: "hidden" | "private" | "shown";
    level: number | null;
    /** "loading" until the client answered; null when unranked or unknown. */
    rank: PlayerRank | "loading" | "unranked" | null;
    /** On this map. */
    recent: WinLoss | "loading" | null;
    /** Results of the latest games on this map, newest first. */
    form: boolean[];
    /** With this champion, on this map. */
    onChampion: ChampionRecord | "loading" | null;
    mastery: { level: number; points: number } | null;
    /** The party this player queued with, numbered within the team. */
    group: { id: number; size: number } | null;
};

export type LoadingBoard = Record<Team, BoardPlayer[]> & {
    gameId: number;
    /** Estimated win chance; absent where Rift lanes mean nothing. */
    plan?: Pick<GamePlan, "winrate" | "early" | "late" | "timing">;
    lane?: BoardLane;
};

/** The Player's own lane. */
export type BoardLane = {
    champion: string;
    opponent: string;
    advantage: OpggMatchup["laneAdvantage"];
    playStyle: OpggMatchup["playStyle"];
    tip: string | null;
};

/** Games shown as win or loss marks. */
export const FORM_GAMES = 10;

/** Numbers the parties among the players the client names. */
export function findGroups(players: readonly SeenPlayer[]) {
    const party = (p: SeenPlayer) => (p.puuid ? p.party : null);
    const size = (id: number) => players.filter((p) => party(p) === id).length;
    const ids = [...new Set(players.map(party))].filter(
        (id) => id !== null && size(id) > 1,
    );
    return players.map((p) => {
        const id = party(p);
        return id !== null && ids.includes(id)
            ? { id: ids.indexOf(id), size: size(id) }
            : null;
    });
}

export function championRecord(
    games: readonly PlayerGame[],
    mapId: number,
    championId: number,
): ChampionRecord {
    const record = winLoss(games, mapId, championId);
    let deaths = 0;
    let takedowns = 0;
    for (const g of games) {
        if (g.mapId !== mapId || g.championId !== championId) continue;
        deaths += g.deaths;
        takedowns += g.kills + g.assists;
    }
    return {
        ...record,
        kda:
            record.wins + record.losses > 0
                ? takedowns / Math.max(deaths, 1)
                : null,
    };
}

/** Teams of other modes (Arena, TFT) do not fit two columns of five. */
const TEAM_SIZE = 5;

/** Null when there is no game with two teams to show. */
export function buildLoadingBoard(input: {
    seen: SeenPlayers | null;
    gameId: number | undefined;
    mapId: number;
    queue: RankedQueue;
    /** Null when nothing can be known about the player. */
    facts: (player: SeenPlayer) => PlayerFacts | null | undefined;
    championName: (championId: number) => string | undefined;
    plan?: LoadingBoard["plan"];
    lane?: BoardLane;
}): LoadingBoard | null {
    const { seen, gameId, mapId } = input;
    if (seen?.stage !== "game" || gameId === undefined) return null;
    const teams = [seen.ally, seen.opponent];
    if (teams.some((t) => t.length === 0 || t.length > TEAM_SIZE)) return null;
    if (!teams.flat().some((p) => p.championId)) return null;

    const player = (p: SeenPlayer): BoardPlayer => {
        const facts = p.puuid ? input.facts(p) : undefined;
        const { championId, role, isMe } = p;
        const base: BoardPlayer = {
            championId,
            championName:
                (championId && input.championName(championId)) || null,
            role,
            isMe,
            status: p.puuid ? "shown" : "hidden",
            level: facts?.level || null,
            rank: null,
            recent: null,
            form: [],
            onChampion: null,
            mastery: null,
            group: null,
        };
        if (!p.puuid) return base;
        if (facts?.isPrivate) return { ...base, status: "private" };

        const ranked = facts === null ? null : facts?.ranked;
        const games = facts === null ? null : facts?.games;
        const mastery = facts?.mastery?.find(
            (m) => m.championId === championId,
        );
        return {
            ...base,
            rank:
                ranked === undefined
                    ? "loading"
                    : ranked
                      ? (rankFrom(ranked, input.queue) ?? "unranked")
                      : null,
            recent:
                games === undefined
                    ? "loading"
                    : games && winLoss(games, mapId),
            form: (games ?? [])
                .filter((g) => g.mapId === mapId)
                .sort((a, b) => b.gameId - a.gameId)
                .slice(0, FORM_GAMES)
                .map((g) => g.win),
            onChampion:
                games === undefined
                    ? "loading"
                    : games && championId
                      ? championRecord(games, mapId, championId)
                      : null,
            mastery: mastery
                ? {
                      level: mastery.championLevel,
                      points: mastery.championPoints,
                  }
                : null,
        };
    };
    const team = (players: SeenPlayer[]) => {
        const groups = findGroups(players);
        return players.map((p, i) => ({ ...player(p), group: groups[i]! }));
    };
    return {
        gameId,
        ally: team(seen.ally),
        opponent: team(seen.opponent),
        plan: input.plan,
        lane: input.lane,
    };
}
