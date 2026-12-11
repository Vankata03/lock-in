# Live client checks

The client-data features were built and tested against hand-written fixtures only. The League client and a live game were not running, so every endpoint shape below is an assumption taken from community LCU and Live Client documentation. Tick each item once it has been seen in a real client, and fix the type or parser when the shape differs.

## Connection (W0)

- [ ] The LCU WebSocket connects (`wss://127.0.0.1:{port}/`, basic auth, self-signed certificate accepted by the rustls verifier) without a WAMP subprotocol header.
- [ ] Event frames arrive as `[8, topic, {data, eventType, uri}]`, and a champion select `Update` carries the full session.
- [ ] A champion select `Delete` event means the Player left champion select.
- [ ] Closing and restarting the client reconnects the socket. While the socket is down, polling takes over.
- [ ] `lol-patch/v1/game-version` returns a JSON string such as `"16.24.123.4567"`.
- [ ] The Live Client Data API at `https://127.0.0.1:2999` answers within 1.5 s and its certificate is accepted.

## Pool Comfort (W1)

- [ ] How far back `lol-match-history/v1/products/lol/current-summoner/matches?begIndex=&endIndex=` pages. Record the number of games. Expected: roughly 20–100.
- [ ] The list page holds only the Player's participant, and `lol-match-history/v1/games/{gameId}` holds all ten with `stats.totalDamageDealtToChampions`.
- [ ] `timeline.lane` / `timeline.role` values (`BOTTOM` with `DUO_CARRY`).
- [ ] `gameDuration` is in seconds.
- [ ] The champion mastery endpoint returns `championPoints`.
- [ ] A game that just finished appears in match history within 15 s of `EndOfGame`.

## Champion select (W2)

- [ ] `session.timer`: `adjustedTimeLeftInPhase` in ms, whether `internalNowInEpochMs` changes on every event, and the phase names `PLANNING`, `BAN_PICK`, `FINALIZATION`, `GAME_STARTING`.
- [ ] Queue and map ids in the gameflow session: `gameData.queue.id`, `gameData.queue.mapId` or `map.id`, `gameData.isCustomGame`; queues 420, 440, 450, 1700, 1710 and maps 11, 12, 30.
- [ ] A teammate's hovered ban shows in the ban action's `championId` before it is completed, and whether all ally ban actions are `isInProgress` at the same time.
- [ ] `pickOrderSwaps` and `trades`: shape `{cellId, id, state}`, `cellId` is the other player, the state is `RECEIVED`.
- [ ] The rune page preview appears while hovering. It usually shows only the keystone and primary tree.

## Build apply (W3)

- [ ] `PUT lol-perks/v1/pages/{id}` with `current: true` in the body makes the page active.
- [ ] The client accepts the PUT body `{id, name, primaryStyleId, subStyleId, selectedPerkIds, current}` without the other fields it returns on GET.
- [ ] `lol-perks/v1/inventory` field names: `canAddCustomPage`, `ownedPageCount`. Whether `ownedPageCount` counts only custom pages and whether preset pages have `isDeletable: false`.
- [ ] Apply spells keeps Flash on the Player's current key (D or F).
- [ ] The lock-in snapshot is written to `snapshots/{gameId}`, and the `gameId` is known during champion select.

## Data freshness (W4)

- [ ] Lobby position fields: `localMember.firstPositionPreference` / `secondPositionPreference` with the value `BOTTOM`.
- [ ] The Coachless patch label format (`26.23` maps to game patch `16.23`).
- [ ] On patch day, Data Dragon `versions.json` lists the live patch. If it does not, the diff retries every 30 minutes.
- [ ] Whether a free Coachless account may request the Gold+ or Platinum+ tier presets. If it may, choosing the preset from `lol-ranked/v1/current-ranked-stats` becomes worth building.

## In-game window (W5)

- [ ] The window opens on `InProgress` and closes on `EndOfGame`, and the `gameId` is known when it opens.
- [ ] Opening the window, which does not take focus, does not disturb a fullscreen game.
- [ ] Live Client field names: matching `riotId` between `activePlayer` and `allPlayers`, `items[].itemID`, `isDead`, `currentGold`.
- [ ] `fullRunes.generalRunes` order (keystone, three primary, two secondary) and `statRunes` order.
- [ ] The Buy Moment threshold of 2000 gold for a finished enemy item, and boots tiers in real recipes.

## Decision log (W6)

- [ ] `lol-end-of-game/v1/eog-stats-block`: `localPlayer` and team `players` with `puuid`, `summonerId`, `items` (6 slots plus trinket), `spell1Id`, `spell2Id`.
- [ ] Stats keys `WIN`/`LOSE`, `PERK0`–`PERK5`, `PERK_PRIMARY_STYLE`, `PERK_SUB_STYLE`, `STAT_PERK_0`–`STAT_PERK_2`; team `isWinningTeam`/`isPlayerTeam`; `gameType`, `queueId`, `gameMode`; `gameLength` in seconds.
- [ ] The gameflow session still holds the game's `gameData` at `EndOfGame`.
- [ ] `decisions/{gameId}` is written once per game.
