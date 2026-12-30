---
status: accepted
---

# Show ranks and win rates of the players the client shows, and never of those it hides

The owner wants what other League tools offer: rank, win rate and win rate on the current champion for the players of a game. The project scope excluded this as banned by Riot. Riot's developer policy (read on 2026-12-29) bans less than that: "Products cannot identify or analyze players who are deliberately hidden by the game." We found no rule against showing stats of visible players.

**Where.** On the pick cards, which are always on screen: rank and win rate on the champion, with the rest in the tooltip (`apps/frontend/src/components/draft/PlayerChip.tsx`). A Players tab was built first and dropped, because the owner wants fewer screens, not more.

**Who is shown.** The visible teammates in champion select, and all ten players from the loading screen on. When the game starts, `PlayersSync` fills empty slots of the draft board from the game session, because champion select never shows the enemy team in ARAM and blind pick. In 18 recordings of the owner's client, ranked champion select marks every other player `HIDDEN`, normal champion select marks teammates `VISIBLE`, and the enemy team is always hidden.

**The gameflow session is not trusted in champion select.** Its `teamOne` and `teamTwo` hold ten PUUIDs during champion select, at first those of the game before. Reading them there would name hidden players. `seenPlayers` in `packages/core/src/players/players.ts` reads them only when both the phase and the session report `GameStart`, `InProgress` or `Reconnect`. All code must go through it.

**Data comes from the League client.** Three read prefixes were added to `lcu_get`: the profile, the ranked stats and the match history of a PUUID. No Riot API key and no third-party site is involved, so no player's id leaves the computer except through the client itself. Calls of one kind run one at a time, different kinds side by side (see "Loading" below). `get_lcu_response` no longer holds its lock during a request, so a slow history call does not delay the reads of champion select. A profile marked `PRIVATE` shows only the name.

**Loading.** Timed on 2026-12-30 against the owner's client with a game running. A match history costs about 0.5 s plus 0.1 s per game, and the client works through histories one by one, also when they are asked for together. Names, ranks and mastery take 0.1 to 0.2 s each and are not held up by histories. The client also keeps its first history answer per player and returns it for every later range, so a second page is never more than the first one again. `apps/frontend/src/players/player-loader.ts` therefore runs one queue per kind of call and asks once for 10 games. That takes about 16 s for ten players; 20 games would take 27 s. A call is given up after 15 s and tried once more after everyone else.

**Nothing is stored.** Other players' data stays in memory and is dropped when they leave the screen. ADR 0002 still holds: records on disk never contain another player.

**Win rates.** "Season" is the ranked record. The client is known to report 0 losses for other players, so the tooltip then shows only the wins. "Recent" and "On champion" count the 10 latest games on the current map, without remakes, and always show wins and losses next to the percentage. There is no score, label or rating of a player, because Riot forbids alternatives to its ranking.

## Considered Options

- **Riot API with a personal key.** Full season win rates per champion, but a key has to be registered and kept secret, and a personal key is rate limited.
- **Reading OP.GG or U.GG profiles.** Sends every player's name to a third party.
- **A Players tab with one table per team.** One more screen; dropped.
- **The stats in the overlay.** Left out at first; added for the loading screen in ADR 0007.

## Consequences

- In ranked, the stats are useful only from the loading screen on.
- Champion win rates rest on few games.
- The answers for other players have not been seen from a running client. They are listed in `docs/live-client-checks.md`.
