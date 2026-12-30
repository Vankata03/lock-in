/**
 * Live Client Data API (https://127.0.0.1:2999/liveclientdata/...) shapes and
 * the sanitizer every response goes through before it reaches the UI.
 *
 * Only scoreboard-visible data passes: champion, team, position, level,
 * items, KDA, CS and whether a player is dead, plus the Player's own gold,
 * level and runes, and kills the game announces to both teams (champions,
 * dragons, Voidgrubs, Rift Herald, Baron). Everything else is dropped by
 * building new objects from an allowlist of fields. Respawn timers, summoner spells, enemy runes, champion
 * stats and abilities never pass.
 *
 * Field names follow Riot's Live Client Data documentation; they still need a
 * check against a live game.
 */

export type LiveRune = {
    id: number;
    displayName: string;
};

export type LiveFullRunes = {
    keystone: LiveRune | null;
    primaryRuneTree: LiveRune | null;
    secondaryRuneTree: LiveRune | null;
    generalRunes: LiveRune[];
    statRunes: { id: number }[];
};

/** The Player (the local summoner). */
export type LiveActivePlayer = {
    riotId: string;
    summonerName: string;
    currentGold: number;
    level: number;
    fullRunes: LiveFullRunes | null;
};

export type LiveItem = {
    itemID: number;
    count: number;
    slot: number;
};

export type LiveScores = {
    kills: number;
    deaths: number;
    assists: number;
    creepScore: number;
};

export type LiveTeam = "ORDER" | "CHAOS";

/** One scoreboard row. */
export type LivePlayer = {
    riotId: string;
    summonerName: string;
    championName: string;
    team: LiveTeam;
    /** "TOP", "JUNGLE", "MIDDLE", "BOTTOM", "UTILITY" or "" (needs live check). */
    position: string;
    level: number;
    isDead: boolean;
    items: LiveItem[];
    scores: LiveScores;
};

export type LiveGameData = {
    /** Seconds since the game started. */
    gameTime: number;
    gameMode: string;
    mapNumber: number;
    /** Element of the map, e.g. "Infernal"; "Default" before it changes (needs live check). */
    mapTerrain: string;
};

/**
 * A kill feed entry. Champion kills and epic monster kills keep who did it;
 * every other event keeps only its name and time.
 */
export type LiveGameEvent = {
    id: number;
    name: string;
    /** Seconds since the game started. */
    time: number;
    killerName?: string;
    victimName?: string;
    assisters?: string[];
    /** Dragon kills only: "Fire", "Earth", ..., "Elder" (needs live check). */
    dragonType?: string;
};

export type LiveAllGameData = {
    activePlayer: LiveActivePlayer | null;
    allPlayers: LivePlayer[];
    events: LiveGameEvent[];
    gameData: LiveGameData | null;
};

type Raw = Record<string, unknown>;

const isObject = (v: unknown): v is Raw =>
    typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const num = (v: unknown) => (typeof v === "number" && isFinite(v) ? v : 0);
const optStr = (v: unknown) => (typeof v === "string" ? v : undefined);
const list = (v: unknown) => (Array.isArray(v) ? (v as unknown[]) : []);

function sanitizeRune(raw: unknown): LiveRune | null {
    if (!isObject(raw)) return null;
    return { id: num(raw.id), displayName: str(raw.displayName) };
}

function sanitizeFullRunes(raw: unknown): LiveFullRunes | null {
    if (!isObject(raw)) return null;
    return {
        keystone: sanitizeRune(raw.keystone),
        primaryRuneTree: sanitizeRune(raw.primaryRuneTree),
        secondaryRuneTree: sanitizeRune(raw.secondaryRuneTree),
        generalRunes: list(raw.generalRunes)
            .map(sanitizeRune)
            .filter((r): r is LiveRune => r !== null),
        statRunes: list(raw.statRunes)
            .filter(isObject)
            .map((r) => ({ id: num(r.id) })),
    };
}

/** `activeplayer`. `null` when there is no active player (e.g. spectating). */
export function sanitizeActivePlayer(raw: unknown): LiveActivePlayer | null {
    if (!isObject(raw) || "error" in raw) return null;
    return {
        riotId: str(raw.riotId),
        summonerName: str(raw.summonerName),
        currentGold: num(raw.currentGold),
        level: num(raw.level),
        fullRunes: sanitizeFullRunes(raw.fullRunes),
    };
}

function sanitizeItem(raw: unknown): LiveItem | null {
    if (!isObject(raw)) return null;
    return {
        itemID: num(raw.itemID),
        count: num(raw.count),
        slot: num(raw.slot),
    };
}

function sanitizeScores(raw: unknown): LiveScores {
    const s = isObject(raw) ? raw : {};
    return {
        kills: num(s.kills),
        deaths: num(s.deaths),
        assists: num(s.assists),
        creepScore: num(s.creepScore),
    };
}

function sanitizePlayer(raw: unknown): LivePlayer | null {
    if (!isObject(raw)) return null;
    const team = raw.team === "CHAOS" ? "CHAOS" : "ORDER";
    return {
        riotId: str(raw.riotId),
        summonerName: str(raw.summonerName),
        championName: str(raw.championName),
        team,
        position: str(raw.position),
        level: num(raw.level),
        isDead: raw.isDead === true,
        items: list(raw.items)
            .map(sanitizeItem)
            .filter((i): i is LiveItem => i !== null),
        scores: sanitizeScores(raw.scores),
    };
}

/** `playerlist` (or `allgamedata.allPlayers`). */
export function sanitizePlayerList(raw: unknown): LivePlayer[] {
    return list(raw)
        .map(sanitizePlayer)
        .filter((p): p is LivePlayer => p !== null);
}

/** `gamestats` (or `allgamedata.gameData`). */
export function sanitizeGameData(raw: unknown): LiveGameData | null {
    if (!isObject(raw)) return null;
    return {
        gameTime: num(raw.gameTime),
        gameMode: str(raw.gameMode),
        mapNumber: num(raw.mapNumber),
        mapTerrain: str(raw.mapTerrain),
    };
}

const EPIC_MONSTER_KILLS: ReadonlySet<string> = new Set([
    "DragonKill",
    "HordeKill",
    "HeraldKill",
    "BaronKill",
]);

function sanitizeEvent(raw: unknown): LiveGameEvent | null {
    if (!isObject(raw)) return null;
    const event: LiveGameEvent = {
        id: num(raw.EventID),
        name: str(raw.EventName),
        time: num(raw.EventTime),
    };
    const isChampionKill = event.name === "ChampionKill";
    if (isChampionKill || EPIC_MONSTER_KILLS.has(event.name)) {
        event.killerName = optStr(raw.KillerName);
        if (isChampionKill) event.victimName = optStr(raw.VictimName);
        if (event.name === "DragonKill")
            event.dragonType = optStr(raw.DragonType);
        event.assisters = list(raw.Assisters).filter(
            (a): a is string => typeof a === "string",
        );
    }
    return event;
}

/** `eventdata` (`{ Events: [...] }`) or `allgamedata.events`. */
export function sanitizeEventData(raw: unknown): LiveGameEvent[] {
    const events = isObject(raw) ? raw.Events : raw;
    return list(events)
        .map(sanitizeEvent)
        .filter((e): e is LiveGameEvent => e !== null);
}

/**
 * False on the loading screen, where the API answers nothing or an empty
 * game whose clock stands still (needs live check).
 */
export function hasGameStarted(data: LiveAllGameData | null) {
    if (!data) return false;
    return (
        data.events.some((e) => e.name === "GameStart") ||
        (data.gameData?.gameTime ?? 0) > 1
    );
}

/** `allgamedata`. `null` when no game is running. */
export function sanitizeAllGameData(raw: unknown): LiveAllGameData | null {
    if (!isObject(raw)) return null;
    return {
        activePlayer: sanitizeActivePlayer(raw.activePlayer),
        allPlayers: sanitizePlayerList(raw.allPlayers),
        events: sanitizeEventData(raw.events),
        gameData: sanitizeGameData(raw.gameData),
    };
}
