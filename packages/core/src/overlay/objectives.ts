// Objective timers: when the next dragon and the next Baron-pit monster
// spawn. Everything comes from fixed spawn times and from kills the game
// announces to both teams, so the panel shows nothing a player could not work
// out from the announcements. It is a countdown only and never tells the
// Player what to do.
//
// Spawn times are for Summoner's Rift, season 2026 (patch 26.1 moved Baron to
// 20:00 and removed Atakhan). Swiftplay uses other times, so it gets no timers.

import type {
    LiveAllGameData,
    LiveGameEvent,
    LivePlayer,
    LiveTeam,
} from "../client/live-client";

/** Game times in seconds. */
export const OBJECTIVE_TIMES = {
    dragonFirst: 5 * 60,
    dragonRespawn: 5 * 60,
    /** Also the delay between the soul dragon and the first Elder. */
    elderRespawn: 6 * 60,
    grubsSpawn: 8 * 60,
    grubsLeave: 14 * 60 + 45,
    heraldSpawn: 15 * 60,
    heraldLeave: 19 * 60 + 45,
    baronFirst: 20 * 60,
    baronRespawn: 6 * 60,
} as const;

/** Elemental dragons one team needs for the soul; the next one is an Elder. */
export const DRAGONS_FOR_SOUL = 4;
/** Voidgrubs in the pit. */
export const GRUB_COUNT = 3;

export type ObjectiveKind = "dragon" | "elder" | "grubs" | "herald" | "baron";

export type DragonElement =
    | "infernal"
    | "ocean"
    | "mountain"
    | "cloud"
    | "hextech"
    | "chemtech";

export type ObjectiveTimer = {
    kind: ObjectiveKind;
    /** Elemental dragons only, once the game data says which one is next. */
    element?: DragonElement;
    /** Game time of the spawn, in seconds. */
    spawnsAt: number;
    /** Seconds until the spawn; 0 once it is up. */
    seconds: number;
    up: boolean;
};

const SUMMONERS_RIFT = 11;
const TIMED_MODES: ReadonlySet<string> = new Set(["CLASSIC", "PRACTICETOOL"]);

/** "Name#TAG" → "name". Events and scoreboard rows do not always agree on the tag. */
const nameKey = (name: string) => name.split("#")[0]!.trim().toLowerCase();

/** Both spellings the client uses: map terrains and `DragonType`. */
const ELEMENTS: ReadonlyMap<string, DragonElement> = new Map([
    ["infernal", "infernal"],
    ["fire", "infernal"],
    ["ocean", "ocean"],
    ["water", "ocean"],
    ["mountain", "mountain"],
    ["earth", "mountain"],
    ["cloud", "cloud"],
    ["air", "cloud"],
    ["hextech", "hextech"],
    ["chemtech", "chemtech"],
]);

const elementOf = (name: string | undefined) =>
    ELEMENTS.get(name?.toLowerCase() ?? "");

/** The team of a named player, or undefined when the name is not on the scoreboard. */
function teamOf(name: string | undefined, players: LivePlayer[]) {
    const key = name ? nameKey(name) : "";
    if (!key) return undefined;
    const teams = new Set(
        players
            .filter(
                (p) =>
                    nameKey(p.riotId) === key ||
                    nameKey(p.summonerName) === key,
            )
            .map((p) => p.team),
    );
    // Two players can share a name with different tags.
    return teams.size === 1 ? [...teams][0] : undefined;
}

function killerTeam(event: LiveGameEvent, players: LivePlayer[]) {
    for (const name of [event.killerName, ...(event.assisters ?? [])]) {
        const team = teamOf(name, players);
        if (team) return team;
    }
    return undefined;
}

const timer = (
    kind: ObjectiveKind,
    spawnsAt: number,
    now: number,
): ObjectiveTimer => ({
    kind,
    spawnsAt,
    seconds: Math.max(0, Math.ceil(spawnsAt - now)),
    up: now >= spawnsAt,
});

/**
 * The next dragon. Null when it could be either an elemental dragon or an
 * Elder, which happens only when killers cannot be matched to a team.
 */
function dragonTimer(
    events: LiveGameEvent[],
    players: LivePlayer[],
    now: number,
    terrain: string,
) {
    const kills = events
        .filter((e) => e.name === "DragonKill")
        .sort((a, b) => a.time - b.time);
    const last = kills[kills.length - 1];
    if (!last) return timer("dragon", OBJECTIVE_TIMES.dragonFirst, now);

    const elder = () =>
        timer("elder", last.time + OBJECTIVE_TIMES.elderRespawn, now);
    if (kills.some((e) => e.dragonType === "Elder")) return elder();

    const count: Record<LiveTeam, number> = { ORDER: 0, CHAOS: 0 };
    let unknown = 0;
    for (const kill of kills) {
        const team = killerTeam(kill, players);
        if (team) count[team]++;
        else unknown++;
    }
    const most = Math.max(count.ORDER, count.CHAOS);
    // Seven dragons cannot be split without one team reaching four.
    if (most >= DRAGONS_FOR_SOUL || kills.length >= 2 * DRAGONS_FOR_SOUL - 1)
        return elder();
    if (most + unknown >= DRAGONS_FOR_SOUL) return null;
    return {
        ...timer("dragon", last.time + OBJECTIVE_TIMES.dragonRespawn, now),
        // The map takes the element of the third dragon once the second one
        // dies, and every later elemental dragon has that element too. The
        // client does not report the first two before they are killed.
        element: elementOf(terrain) ?? elementOf(kills[2]?.dragonType),
    };
}

/** The next monster in the Baron pit: Voidgrubs, then Rift Herald, then Baron. */
function baronPitTimer(events: LiveGameEvent[], now: number) {
    const killed = (name: string) => events.filter((e) => e.name === name);
    const t = OBJECTIVE_TIMES;
    if (now < t.grubsLeave && killed("HordeKill").length < GRUB_COUNT)
        return timer("grubs", t.grubsSpawn, now);
    if (now < t.heraldLeave && killed("HeraldKill").length === 0)
        return timer("herald", t.heraldSpawn, now);
    const barons = killed("BaronKill").map((e) => e.time);
    return timer(
        "baron",
        barons.length > 0 ? Math.max(...barons) + t.baronRespawn : t.baronFirst,
        now,
    );
}

/** One timer per pit; empty outside a normal Summoner's Rift game. */
export function objectiveTimers(game: LiveAllGameData): ObjectiveTimer[] {
    const data = game.gameData;
    if (
        !data ||
        data.mapNumber !== SUMMONERS_RIFT ||
        !TIMED_MODES.has(data.gameMode)
    )
        return [];
    return [
        dragonTimer(
            game.events,
            game.allPlayers,
            data.gameTime,
            data.mapTerrain,
        ),
        baronPitTimer(game.events, data.gameTime),
    ].filter((t): t is ObjectiveTimer => t !== null);
}

/** Seconds as "m:ss". */
export function formatClock(seconds: number) {
    const s = Math.max(0, Math.round(seconds));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
