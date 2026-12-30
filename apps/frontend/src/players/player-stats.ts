import { untrack } from "solid-js";
import { createStore } from "solid-js/store";
import type { SeenPlayer } from "@lockin/core/src/players/players";
import { HISTORY_GAMES, playerGames } from "@lockin/core/src/players/players";
import {
    getPlayerMastery,
    getPlayerMatchHistory,
    getPlayerProfile,
    getPlayerRankedStats,
} from "../api/lcu-api";
import { PlayerStats, createPlayerLoader } from "./player-loader";

/*
 * What the League client says about the players on screen, by PUUID. It stays
 * in memory only: other players' data is never written to disk (ADR 0002).
 */

/**
 * Games asked for the Player. The client keeps its first answer per player and
 * gives it to every later request, so a shorter one here would also shorten
 * what Pool Comfort reads.
 */
const OWN_GAMES = 20;

const [stats, setStats] = createStore<Record<string, PlayerStats>>({});

export const playerStats = (puuid: string): PlayerStats | undefined =>
    stats[puuid];

/**
 * What may be shown about one player. With a Riot key that is nothing until
 * Riot named them: undefined while waiting, null when Riot never answered.
 */
export function shownStats(player: SeenPlayer): PlayerStats | null | undefined {
    const { puuid, riot } = player;
    if (!puuid || riot === "waiting") return undefined;
    if (riot === "failed") return null;
    const known = playerStats(puuid);
    // Riot's record has the losses the client leaves out.
    return known && riot?.ranked ? { ...known, ranked: riot.ranked } : known;
}

let ownPuuid: string | undefined;

const load = createPlayerLoader(
    {
        profile: async (puuid) => {
            const p = await getPlayerProfile(puuid);
            return (
                p && {
                    name: p.gameName ? `${p.gameName}#${p.tagLine}` : null,
                    level: p.summonerLevel ?? null,
                    isPrivate: p.privacy === "PRIVATE",
                }
            );
        },
        ranked: getPlayerRankedStats,
        mastery: getPlayerMastery,
        games: async (puuid) => {
            const count = puuid === ownPuuid ? OWN_GAMES : HISTORY_GAMES;
            const history = await getPlayerMatchHistory(puuid, 0, count - 1);
            const list = history?.games?.games;
            return list
                ? playerGames(list.slice(0, HISTORY_GAMES), puuid)
                : null;
        },
    },
    {
        all: () => stats,
        set: (puuid, change) => setStats(puuid, change as PlayerStats),
    },
);

/** Loads the players not known yet and forgets those no longer on screen. */
export function loadPlayerStats(puuids: string[], own: string | undefined) {
    ownPuuid = own;
    untrack(() => load(puuids));
}
