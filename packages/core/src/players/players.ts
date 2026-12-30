// The players of the current champion select or game, and what the
// League client says about them. See docs/adr/0006-player-stats.md.
import { Role } from "../models/Role";
import type { Team } from "../models/Team";
import {
    MatchHistoryGameInput,
    durationInSeconds,
    normalizeMatchHistoryGame,
} from "../pool-comfort/game-record";

export type SeenPlayer = {
    /** Null when the client hides the player, and for bots. */
    puuid: string | null;
    championId: number | null;
    role: Role | null;
    isMe: boolean;
    /** Players with the same number queued together. Only known in the game. */
    party: number | null;
    /**
     * Riot's answer for this player, see `withRiotAnswer`. Nothing may be
     * shown about them before it is there. Absent without a Riot key.
     */
    riot?: "waiting" | "failed" | { ranked: RankedStatsInput | null };
};

export type PlayersStage = "champselect" | "game";

export type SeenPlayers = { stage: PlayersStage } & Record<Team, SeenPlayer[]>;

type ChampSelectPlayer = {
    cellId: number;
    championId: number;
    assignedPosition: string;
    nameVisibilityType?: string;
    puuid?: string;
};

type GamePlayer = {
    puuid?: string;
    championId?: number;
    selectedPosition?: string;
    teamParticipantId?: number;
};

export type SeenPlayersInput = {
    phase: string | undefined;
    ownPuuid: string | undefined;
    /** Undefined outside champion select. */
    champSelect:
        | {
              localPlayerCellId: number;
              myTeam: readonly ChampSelectPlayer[];
              theirTeam: readonly ChampSelectPlayer[];
          }
        | undefined;
    gameflow:
        | {
              phase: string;
              gameData?: { teamOne?: GamePlayer[]; teamTwo?: GamePlayer[] };
          }
        | undefined;
};

/** From the loading screen on, when the game itself names all players. */
const GAME_PHASES = new Set(["GameStart", "InProgress", "Reconnect"]);

const POSITION_ROLES: Record<string, Role> = {
    TOP: Role.Top,
    JUNGLE: Role.Jungle,
    MIDDLE: Role.Middle,
    BOTTOM: Role.Bottom,
    UTILITY: Role.Support,
};

const roleOf = (position: string | undefined) =>
    POSITION_ROLES[position?.toUpperCase() ?? ""] ?? null;

/** The client also writes "no id" as a UUID of zeros. */
const puuidOrNull = (puuid: string | undefined) =>
    puuid && /[^0-]/.test(puuid) ? puuid : null;

const byRole = (players: SeenPlayer[]) =>
    players.sort((a, b) => (a.role ?? 9) - (b.role ?? 9));

/**
 * The players the client shows right now, or null when there are none.
 *
 * Riot forbids identifying players the game hides. In champion select only
 * the champion select session is read, and a hidden player keeps no id. The
 * gameflow session also lists ids then, partly those of the game before, so
 * it counts only once it reports the game itself.
 */
export function seenPlayers(input: SeenPlayersInput): SeenPlayers | null {
    const { phase, ownPuuid, champSelect, gameflow } = input;

    if (phase && GAME_PHASES.has(phase)) {
        if (!gameflow || !GAME_PHASES.has(gameflow.phase)) return null;
        const team = (players: GamePlayer[] | undefined) =>
            byRole(
                (players ?? []).map((p) => ({
                    puuid: puuidOrNull(p.puuid),
                    championId: p.championId || null,
                    role: roleOf(p.selectedPosition),
                    isMe: !!ownPuuid && p.puuid === ownPuuid,
                    party: p.teamParticipantId || null,
                })),
            );
        const one = team(gameflow.gameData?.teamOne);
        const two = team(gameflow.gameData?.teamTwo);
        if (one.length + two.length === 0) return null;
        const swap = two.some((p) => p.isMe);
        return {
            stage: "game",
            ally: swap ? two : one,
            opponent: swap ? one : two,
        };
    }

    if (champSelect) {
        const team = (players: readonly ChampSelectPlayer[]) =>
            players.map((p) => ({
                puuid:
                    p.nameVisibilityType === "HIDDEN"
                        ? null
                        : puuidOrNull(p.puuid),
                championId: p.championId || null,
                role: roleOf(p.assignedPosition),
                isMe: p.cellId === champSelect.localPlayerCellId,
                party: null,
            }));
        return {
            stage: "champselect",
            ally: team(champSelect.myTeam),
            opponent: team(champSelect.theirTeam),
        };
    }

    return null;
}

/**
 * The player of one slot of the draft board. Champion select fills the slots
 * in its own order; in the game only the champion ties the two together.
 */
export function playerInSlot(
    seen: SeenPlayers | null,
    team: Team,
    index: number,
    championKey: string | undefined,
) {
    if (!seen) return undefined;
    return seen.stage === "champselect"
        ? seen[team][index]
        : seen[team].find((p) => String(p.championId) === championKey);
}

export type WinLoss = { wins: number; losses: number };

export const gamesIn = (record: WinLoss) => record.wins + record.losses;

/** Null without games. */
export const winRateOf = (record: WinLoss) =>
    gamesIn(record) > 0 ? record.wins / gamesIn(record) : null;

export type RankedQueue = "solo" | "flex";

export type PlayerRank = {
    queue: RankedQueue;
    /** For example "platinum"; also names the emblem. */
    tier: string;
    /** For example "Platinum II" or "Master". */
    name: string;
    leaguePoints: number;
    wins: number;
    /** Null when the client does not say: it reports 0 for other players. */
    losses: number | null;
};

type RankedQueueInput = {
    tier?: string;
    division?: string;
    leaguePoints?: number;
    wins?: number;
    losses?: number;
};

export type RankedStatsInput = {
    queueMap?: Record<string, RankedQueueInput | undefined>;
};

const QUEUE_KEYS: Record<RankedQueue, string> = {
    solo: "RANKED_SOLO_5x5",
    flex: "RANKED_FLEX_SR",
};

function parseRank(
    stats: RankedStatsInput,
    queue: RankedQueue,
): PlayerRank | null {
    const q = stats.queueMap?.[QUEUE_KEYS[queue]];
    if (!q?.tier || q.tier === "NONE") return null;
    const tier = q.tier.toLowerCase();
    const division = q.division && q.division !== "NA" ? ` ${q.division}` : "";
    return {
        queue,
        tier,
        name: tier[0]!.toUpperCase() + tier.slice(1) + division,
        leaguePoints: q.leaguePoints ?? 0,
        wins: q.wins ?? 0,
        losses: q.losses || null,
    };
}

/** The rank in `preferred`, or in the other queue; null when unranked in both. */
export function rankFrom(stats: RankedStatsInput, preferred: RankedQueue) {
    return (
        parseRank(stats, preferred) ??
        parseRank(stats, preferred === "solo" ? "flex" : "solo")
    );
}

/** One finished game of a player, as much of it as the view needs. */
export type PlayerGame = {
    gameId: number;
    championId: number;
    mapId: number;
    win: boolean;
    kills: number;
    deaths: number;
    assists: number;
};

/**
 * Latest games read per player. The client needs about 0.5 s plus 0.1 s per
 * game and answers one player at a time: 10 games of ten players take 16 s,
 * 20 games 27 s, which many loading screens do not last.
 */
export const HISTORY_GAMES = 10;

/** Shorter games are remakes. */
const MIN_GAME_SEC = 300;

/** The player's games on a match history page, without remakes. */
export function playerGames(
    page: MatchHistoryGameInput[],
    puuid: string,
): PlayerGame[] {
    return page.flatMap((game) => {
        if (durationInSeconds(game.gameDuration) < MIN_GAME_SEC) return [];
        const record = normalizeMatchHistoryGame(game, { puuid });
        if (!record) return [];
        const { gameId, championId, mapId, win } = record;
        const { kills, deaths, assists } = record;
        return [
            {
                gameId,
                championId,
                mapId,
                win,
                kills,
                deaths,
                assists,
            },
        ];
    });
}

/** Wins and losses on one map, on one champion when it is given. */
export function winLoss(
    games: readonly PlayerGame[],
    mapId: number,
    championId?: number,
): WinLoss {
    const counted = games.filter(
        (g) =>
            g.mapId === mapId &&
            (championId === undefined || g.championId === championId),
    );
    const wins = counted.filter((g) => g.win).length;
    return { wins, losses: counted.length - wins };
}
