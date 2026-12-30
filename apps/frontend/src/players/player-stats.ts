import { createStore, produce } from "solid-js/store";
import type { SeenPlayer } from "@lockin/core/src/players/players";
import type { PlayerFacts } from "@lockin/core/src/players/loading-board";
import { PlayerGame, playerGames } from "@lockin/core/src/players/players";
import {
    getPlayerMastery,
    getPlayerMatchHistory,
    getPlayerProfile,
    getPlayerRankedStats,
} from "../api/lcu-api";

/*
 * What the League client says about the players on screen, by PUUID. It stays
 * in memory only: other players' data is never written to disk (ADR 0002).
 */

const PAGE_SIZE = 20;
/** Match history pages read per player. */
const PAGES = 2;
/** Games read per player at most. */
export const HISTORY_GAMES = PAGE_SIZE * PAGES;
/** Pause between client calls, so they stay sequential and slow. */
const DELAY_MS = 100;
/** Ranks and games of a party that keeps playing are read again after this. */
const MAX_AGE_MS = 15 * 60_000;

export type PlayerStats = PlayerFacts & {
    loadedAt: number;
    /** Riot ID; null when the client did not answer. */
    name: string | null;
    /** Every page of the match history was read. */
    allGames: boolean;
};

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

let run = 0;

/**
 * Loads the players not known yet and forgets those no longer on screen. A
 * newer call replaces a running one.
 */
export async function loadPlayerStats(puuids: string[]) {
    const current = ++run;
    const active = () => current === run;
    const wanted = new Set(puuids);
    setStats(
        produce((all) => {
            for (const [puuid, s] of Object.entries(all)) {
                const complete =
                    s.isPrivate || (s.ranked && s.games && s.allGames);
                const old = Date.now() - s.loadedAt > MAX_AGE_MS;
                if (!wanted.has(puuid) || !complete || old) delete all[puuid];
            }
        }),
    );
    const missing = puuids.filter((p) => !stats[p]);

    /** Null when the client fails, or when a newer call took over. */
    const read = async <T>(call: () => Promise<T | null>) => {
        await new Promise((r) => setTimeout(r, DELAY_MS));
        return active() ? call().catch(() => null) : null;
    };

    // Names and ranks of everyone first: they are quick, histories are not.
    for (const puuid of missing) {
        const profile = await read(() => getPlayerProfile(puuid));
        if (!active()) return;
        const isPrivate = profile?.privacy === "PRIVATE";
        setStats(puuid, {
            loadedAt: Date.now(),
            name: profile?.gameName
                ? `${profile.gameName}#${profile.tagLine}`
                : null,
            level: profile?.summonerLevel ?? null,
            isPrivate,
            ranked: undefined,
            games: undefined,
            mastery: undefined,
            allGames: false,
        });
        if (isPrivate) continue;
        const ranked = await read(() => getPlayerRankedStats(puuid));
        if (!active()) return;
        setStats(puuid, "ranked", ranked);
    }

    // One page of everyone's games before the second page of anyone's: the
    // loading screen may be over before all of them are read.
    let open = missing.filter((p) => !stats[p]?.isPrivate);
    for (let page = 0; page < PAGES; page++) {
        const more: string[] = [];
        for (const puuid of open) {
            const beg = page * PAGE_SIZE;
            const history = await read(() =>
                getPlayerMatchHistory(puuid, beg, beg + PAGE_SIZE - 1),
            );
            if (!active()) return;
            const list = history?.games?.games;
            if (list) {
                const games = new Map<number, PlayerGame>();
                for (const g of stats[puuid]?.games ?? [])
                    games.set(g.gameId, g);
                for (const g of playerGames(list, puuid))
                    games.set(g.gameId, g);
                setStats(puuid, "games", [...games.values()]);
            } else if (page === 0) setStats(puuid, "games", null);
            if (list && list.length === PAGE_SIZE) more.push(puuid);
            else setStats(puuid, "allGames", true);
            if (page > 0) continue;
            const mastery = await read(() => getPlayerMastery(puuid));
            if (!active()) return;
            setStats(puuid, "mastery", mastery);
        }
        open = more;
    }
    for (const puuid of open) setStats(puuid, "allGames", true);
}
