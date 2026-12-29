import { ROLES, Role } from "../models/Role";

/*
 * The local game store: one compact record per game of the Player, built from
 * the League client's match history (`lol-match-history`). Pool Comfort reads
 * it, and the decision log (W6) can build on it.
 *
 * Layout: one JSON file per game, `games/{gameId}` in the local store (see
 * `gameStoreName`). The file name is the key, so writing a game twice replaces
 * the same file and never duplicates it. There is no index file: listing the
 * `games/` prefix is the index, so there is nothing to get out of sync.
 *
 * Privacy: a record holds only the Player's own numbers plus one aggregate
 * team total (damage to champions). Names, puuids, summoner ids and other
 * players' champions or stats are never stored.
 */

export const GAME_RECORD_VERSION = 1;

export type GameRecord = {
    version: typeof GAME_RECORD_VERSION;
    gameId: number;
    /** Epoch ms when the game was created. */
    gameCreation: number;
    queueId: number;
    mapId: number;
    /** Data Dragon numeric champion key, e.g. 222 for Jinx. */
    championId: number;
    /**
     * DraftGap Role: the one assigned in champion select when known, else
     * derived from the client's lane/role. Null when unknown.
     */
    role: Role | null;
    /** True when `role` comes from champion select (the lock-in snapshot). */
    roleFromChampSelect?: true;
    /** Raw `timeline.lane` / `timeline.role` from the client, e.g. "BOTTOM" / "DUO_CARRY". */
    lane: string | null;
    laneRole: string | null;
    win: boolean;
    durationSec: number;
    kills: number;
    deaths: number;
    assists: number;
    /** Lane minions plus neutral monsters. */
    cs: number;
    damageToChampions: number;
    /**
     * Damage to champions summed over the Player's whole team, Player
     * included. Null when the source only listed the Player.
     */
    teamDamageToChampions: number | null;
    source: "lcu-match-history";
};

/*
 * Input shapes: the subset of the client's match-history game we read. Taken
 * from community LCU schema dumps, not from a running client (needs live
 * check). Kept structural so the frontend's `LcuMatchHistoryGame` fits.
 */
export type MatchHistoryParticipantInput = {
    participantId: number;
    championId: number;
    teamId: number;
    stats: {
        win: boolean;
        kills: number;
        deaths: number;
        assists: number;
        totalMinionsKilled: number;
        neutralMinionsKilled: number;
        totalDamageDealtToChampions?: number;
    };
    timeline?: { lane?: string; role?: string };
};

export type MatchHistoryGameInput = {
    gameId: number;
    gameCreation: number;
    gameDuration: number;
    queueId: number;
    mapId: number;
    participants: MatchHistoryParticipantInput[];
    participantIdentities?: {
        participantId: number;
        player?: { puuid?: string; summonerId?: number };
    }[];
};

/** How to find the Player in a game. */
export type PlayerIdentity = { puuid?: string; summonerId?: number };

export function gameStoreName(gameId: number) {
    return `games/${Math.trunc(gameId)}`;
}

/** The gameId in a store name like `games/123`, or null for other names. */
export function gameIdFromStoreName(name: string) {
    const match = /^games\/(\d+)$/.exec(name);
    return match ? Number(match[1]) : null;
}

/**
 * The client's lane/role pair as a DraftGap Role. The match-history timeline
 * uses lane TOP/JUNGLE/MIDDLE(MID)/BOTTOM(BOT) and role SOLO/NONE/DUO/
 * DUO_CARRY/DUO_SUPPORT/CARRY/SUPPORT (needs live check).
 */
export function roleFromTimeline(
    lane: string | undefined,
    laneRole: string | undefined,
): Role | null {
    const l = lane?.toUpperCase();
    const r = laneRole?.toUpperCase() ?? "";
    switch (l) {
        case "TOP":
            return Role.Top;
        case "JUNGLE":
            return Role.Jungle;
        case "MID":
        case "MIDDLE":
            return Role.Middle;
        case "BOT":
        case "BOTTOM":
            return r.includes("SUPPORT") ? Role.Support : Role.Bottom;
        default:
            return null;
    }
}

/**
 * `gameDuration` is seconds in the client's match history. Some Riot formats
 * use milliseconds; no real game lasts 20000 s, so larger values are read as
 * milliseconds.
 */
export function durationInSeconds(gameDuration: number) {
    return gameDuration > 20_000
        ? Math.round(gameDuration / 1000)
        : Math.round(gameDuration);
}

function findPlayer(
    game: MatchHistoryGameInput,
    player: PlayerIdentity | undefined,
) {
    const identity = game.participantIdentities?.find(
        (i) =>
            (player?.puuid !== undefined && i.player?.puuid === player.puuid) ||
            (player?.summonerId !== undefined &&
                i.player?.summonerId === player.summonerId),
    );
    if (identity) {
        const p = game.participants.find(
            (p) => p.participantId === identity.participantId,
        );
        if (p) return p;
    }
    // The current-summoner list only carries the Player.
    return game.participants.length === 1 ? game.participants[0]! : null;
}

/** Sum of damage to champions over the team, or null when teammates are missing. */
function teamDamage(game: MatchHistoryGameInput, teamId: number) {
    const team = game.participants.filter((p) => p.teamId === teamId);
    if (team.length < 2) return null;
    let total = 0;
    for (const p of team) {
        const damage = p.stats.totalDamageDealtToChampions;
        if (typeof damage !== "number") return null;
        total += damage;
    }
    return total;
}

/**
 * The Player's compact record for one match-history game, from either the
 * list page (only the Player) or the game detail (all ten participants).
 * Null when the Player cannot be found or the game has no usable stats.
 */
export function normalizeMatchHistoryGame(
    game: MatchHistoryGameInput,
    player?: PlayerIdentity,
): GameRecord | null {
    if (!game || typeof game.gameId !== "number" || !game.participants)
        return null;
    const me = findPlayer(game, player);
    if (!me?.stats) return null;
    const s = me.stats;
    return {
        version: GAME_RECORD_VERSION,
        gameId: game.gameId,
        gameCreation: game.gameCreation,
        queueId: game.queueId,
        mapId: game.mapId,
        championId: me.championId,
        role: roleFromTimeline(me.timeline?.lane, me.timeline?.role),
        lane: me.timeline?.lane ?? null,
        laneRole: me.timeline?.role ?? null,
        win: s.win === true,
        durationSec: durationInSeconds(game.gameDuration),
        kills: s.kills ?? 0,
        deaths: s.deaths ?? 0,
        assists: s.assists ?? 0,
        cs: (s.totalMinionsKilled ?? 0) + (s.neutralMinionsKilled ?? 0),
        damageToChampions: s.totalDamageDealtToChampions ?? 0,
        teamDamageToChampions: teamDamage(game, me.teamId),
        source: "lcu-match-history",
    };
}

/**
 * Uses the role assigned in champion select. Match history guesses the lane
 * afterwards and is often wrong or empty (bot lane games listed as jungle).
 */
export function withChampSelectRole(
    record: GameRecord,
    role: number | undefined,
): GameRecord {
    const known = ROLES.find((r) => r === role);
    if (known === undefined) return record;
    return { ...record, role: known, roleFromChampSelect: true };
}

/** Fills the team damage total of `record` from the game detail, if it has one. */
export function withTeamTotals(
    record: GameRecord,
    detail: MatchHistoryGameInput | null,
    player?: PlayerIdentity,
): GameRecord {
    if (!detail || detail.gameId !== record.gameId) return record;
    const full = normalizeMatchHistoryGame(detail, player);
    if (!full || full.teamDamageToChampions === null) return record;
    return {
        ...record,
        // The list page may lack the Player's own damage field too.
        damageToChampions: record.damageToChampions || full.damageToChampions,
        teamDamageToChampions: full.teamDamageToChampions,
    };
}

/**
 * Merges `incoming` records into `existing`, keyed by gameId. A stored record
 * is only replaced when the incoming one adds the team damage total it lacked,
 * so re-seeding never duplicates or downgrades a game. Returns the merged
 * list (newest first) and the records that need writing.
 */
export function mergeGameRecords(
    existing: Iterable<GameRecord>,
    incoming: Iterable<GameRecord>,
) {
    const byId = new Map<number, GameRecord>();
    for (const r of existing) byId.set(r.gameId, r);
    const changed: GameRecord[] = [];
    for (const r of incoming) {
        const old = byId.get(r.gameId);
        if (
            old &&
            !(
                old.teamDamageToChampions === null &&
                r.teamDamageToChampions !== null
            )
        )
            continue;
        byId.set(r.gameId, r);
        changed.push(r);
    }
    const merged = [...byId.values()].sort(
        (a, b) => b.gameCreation - a.gameCreation,
    );
    return { merged, changed };
}

/** True when a stored value looks like a current GameRecord. */
export function isGameRecord(value: unknown): value is GameRecord {
    const v = value as GameRecord | null;
    return (
        !!v &&
        typeof v === "object" &&
        v.version === GAME_RECORD_VERSION &&
        typeof v.gameId === "number" &&
        typeof v.championId === "number"
    );
}
