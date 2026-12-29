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
 * Privacy: a record holds only the Player's own numbers plus two aggregate
 * team totals (damage to champions and kills). Names, puuids, summoner ids and other
 * players' champions or stats are never stored.
 */

export const GAME_RECORD_VERSION = 1;

/**
 * More of the Player's numbers, for progress and Focus Goals. Each is null
 * when the client did not send it. Field names follow Riot's match format and
 * still need a check against a running client.
 */
export type GameDetails = {
    goldEarned: number | null;
    visionScore: number | null;
    /** Control wards bought. */
    controlWards: number | null;
    turretDamage: number | null;
    /** Lane minions per minute from 0 to 10 minutes. */
    earlyCsPerMin: number | null;
    /** Kills of the Player's whole team. */
    teamKills: number | null;
};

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
    /** Absent on games stored before 5.3.0 until the client lists them again. */
    details?: GameDetails;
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
        goldEarned?: number;
        visionScore?: number;
        visionWardsBoughtInGame?: number;
        damageDealtToTurrets?: number;
    };
    timeline?: {
        lane?: string;
        role?: string;
        /** Keyed by minutes: "0-10", "10-20", ... */
        creepsPerMinDeltas?: Record<string, number>;
    };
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

/** Sum of a stat over the team, or null when teammates are missing. */
function teamTotal(
    game: MatchHistoryGameInput,
    teamId: number,
    stat: "totalDamageDealtToChampions" | "kills",
) {
    const team = game.participants.filter((p) => p.teamId === teamId);
    if (team.length < 2) return null;
    let total = 0;
    for (const p of team) {
        const value = p.stats[stat];
        if (typeof value !== "number") return null;
        total += value;
    }
    return total;
}

const numberOrNull = (value: unknown) =>
    typeof value === "number" && Number.isFinite(value) ? value : null;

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
        teamDamageToChampions: teamTotal(
            game,
            me.teamId,
            "totalDamageDealtToChampions",
        ),
        details: {
            goldEarned: numberOrNull(s.goldEarned),
            visionScore: numberOrNull(s.visionScore),
            controlWards: numberOrNull(s.visionWardsBoughtInGame),
            turretDamage: numberOrNull(s.damageDealtToTurrets),
            earlyCsPerMin: numberOrNull(
                me.timeline?.creepsPerMinDeltas?.["0-10"],
            ),
            teamKills: teamTotal(game, me.teamId, "kills"),
        },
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

/** Adds what `more` knows; a known number is never replaced by null. */
function mergeDetails(base?: GameDetails, more?: GameDetails) {
    if (!base || !more) return base ?? more;
    const merged = { ...base };
    for (const key of Object.keys(merged) as (keyof GameDetails)[])
        merged[key] ??= more[key];
    return merged;
}

/** Fills the team totals of `record` from the game detail, if it has them. */
export function withTeamTotals(
    record: GameRecord,
    detail: MatchHistoryGameInput | null,
    player?: PlayerIdentity,
): GameRecord {
    if (!detail || detail.gameId !== record.gameId) return record;
    const full = normalizeMatchHistoryGame(detail, player);
    if (!full) return record;
    return {
        ...record,
        details: mergeDetails(record.details, full.details),
        // The list page may lack the Player's own damage field too.
        damageToChampions: record.damageToChampions || full.damageToChampions,
        teamDamageToChampions:
            full.teamDamageToChampions ?? record.teamDamageToChampions,
    };
}

/**
 * Merges `incoming` records into `existing`, keyed by gameId. A stored record
 * is only replaced when the incoming one adds the team damage total or the
 * details it lacked,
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
            ) &&
            !(!old.details && r.details)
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
