---
status: accepted
---

# Ask Riot's web API about the running game, with the Player's own key

The League client reports season wins but not losses for other players, so the loading screen board could show a season win rate only for the Player. It also gives no known mark for players who hide their identity, whom Riot forbids us to identify or analyze.

Riot's web API answers both. spectator-v5 lists the players of a running game and gives no player id for those who hide their identity. league-v4 has wins and losses. On 2026-12-30 a live test with a real game returned ten players, four of them hidden, and the losses of the other six.

**The key belongs to the Player.** They paste a personal key in Settings, Connections. The backend checks it with Riot, then writes it to `riot-api-key` in the app data folder, in plain text like the Coachless tokens. It is never in the code or a build, no command returns it, and `src-tauri/src/riot_api.rs` sends it only to `*.api.riotgames.com`, without following redirects.

**Matching.** Riot encrypts player ids per key, so they differ from the client's. The Player is found by Riot ID (account-v1, which also names their server), the others by team and champion (`packages/core/src/players/riot-game.ts`). The frontend receives no Riot player ids. Everything stays in memory (ADR 0002).

**Hidden means nothing is read or shown.** With a key, the app reads and shows no other player until Riot has answered. A player Riot hides or does not list appears as "Hidden player". If Riot rejects the key or does not list the game within about two and a half minutes, the other players show no data. Falling back to the client's data would show hidden players, and the application for the key promises not to.

**Without a key** the board works as in ADR 0007: wins only for other players, and no filter for hidden players.

## Consequences

- A game takes about 13 requests, plus one for each retry. A personal key allows 100 in two minutes.
- Custom games and Practice Tool may never be listed; the board then shows the Player's data only.
- A personal key may not serve a public app. Anyone else needs their own key.
