// Riot's own list of the players in a game: who hides their identity, and
// the season losses the League client leaves out. See ADR 0008.
import type { RankedStatsInput, SeenPlayer, SeenPlayers } from "./players";

/** Riot's player ids differ from the client's, so none are passed on. */
export type RiotPlayer = {
    championId: number;
    teamId: number;
    isMe: boolean;
    hidden: boolean;
    /** Null when Riot did not answer for this player. */
    ranked: RankedStatsInput | null;
};

export type RiotLookup =
    | { state: "waiting" | "failed" }
    | { state: "done"; players: RiotPlayer[] };

/**
 * Marks the players of a game with Riot's answer. The two sources share only
 * the team and the champion. A player Riot hides, or one it does not list,
 * loses their id, so nothing is read or shown about them.
 */
export function withRiotAnswer(
    seen: SeenPlayers,
    lookup: RiotLookup,
): SeenPlayers {
    if (seen.stage !== "game") return seen;
    if (lookup.state !== "done") {
        const mark = (p: SeenPlayer): SeenPlayer =>
            p.isMe ? p : { ...p, riot: lookup.state };
        return {
            ...seen,
            ally: seen.ally.map(mark),
            opponent: seen.opponent.map(mark),
        };
    }
    const { players } = lookup;
    const myTeam = players.find((p) => p.isMe)?.teamId;
    const team = (list: SeenPlayer[], own: boolean) =>
        list.map((p): SeenPlayer => {
            const match = players.find((r) =>
                p.isMe
                    ? r.isMe
                    : myTeam !== undefined &&
                      (r.teamId === myTeam) === own &&
                      r.championId === p.championId,
            );
            // The Player may see their own stats, hidden or not.
            if (!p.isMe && (!match || match.hidden))
                return { ...p, puuid: null };
            return { ...p, riot: { ranked: match?.ranked ?? null } };
        });
    return {
        ...seen,
        ally: team(seen.ally, true),
        opponent: team(seen.opponent, false),
    };
}
