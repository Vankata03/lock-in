---
status: accepted
---

# Cover the loading screen with a board of both teams

> With a Riot API key, season losses are shown and hidden players are left out: see [ADR 0008](0008-riot-api-key.md).

The owner wants the ranks, account stats and champion stats of all players on the loading screen, with rank graphics. ADR 0006 had left the stats out of the overlay.

**One board, lane against lane.** The board (`apps/frontend/src/overlay/LoadingBoard.tsx`) lies in the middle of the overlay window, your team on the left and the enemy team on the right. A row shows the champion's art, account level, mastery, the record and KDA on the champion, recent games with the last ten results, and the rank with Riot's emblem. Below the teams are the estimated win chance by game length and a tip for the Player's own lane. The board covers most of the game's loading cards, so holding Tab uncovers them. The mouse always passes through. A switch in Settings turns the board off.

**The main window does the reading.** It already loads every player's stats (ADR 0006), so the overlay reads nothing itself. It asks for the board when it opens and then receives each change as an event (`apps/frontend/src/players/LoadingBoardSync.tsx`). The stats stay in memory in both windows, and the board carries no player ids. The loader reads one page of games for everyone before the second page of anyone, because loading can be short.

**When the game loads.** The client reports `InProgress` during loading too. `apps/frontend/src/overlay/loading-phase.ts` therefore uses the Live Client Data API: the board shows after two reads without a running game, and goes away for good when `GameStart` is announced or the clock passes one second. It also gives up after three minutes, so it can never stay over a running game if that API does not answer.

**Names are not shown.** Since patch 25.20 a player can hide their name from others, also in third-party apps. We do not know how the client marks such a player on the loading screen, and the profile request may still return the name. The board identifies players by champion only, and the tooltip on the pick cards drops the name once the game starts. Players without an id show as "Hidden player".

**Parties come from the client.** `teamParticipantId` in the gameflow session is equal for players who queued together. Riot does not document it. In the owner's recordings, solo queue teams never hold more than two equal numbers, and normal games hold up to four.

**Mastery.** `lcu_get` may now read all of `lol-champion-mastery/v1/`, which includes other players' mastery by PUUID.

## Considered Options

- **Badges on the game's own cards.** The game does not report where the cards are or in which order, so a badge could end up on the wrong player.
- **Reading the stats in the overlay window.** Would ask the client for everything twice.
- **Guessing parties from shared past games.** Built first, dropped once the party number was found.

## Consequences

- Borderless or windowed mode is required, like for the rest of the overlay.
- Champion art and emblems come from Community Dragon and need a connection; the text shows without them.
- The answers of the live game API during loading have not been seen. They are listed in `docs/live-client-checks.md`.
