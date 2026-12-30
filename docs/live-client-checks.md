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

- [x] New `games/{gameId}` files hold `details` with real numbers (seen 2026-12-29). `timeline.creepsPerMinDeltas` is always empty, so early CS comes from `lol-match-history/v1/game-timelines/{gameId}`: one frame per minute, `participantFrames[].minionsKilled`. Its events hold kills, buildings and monsters, but no item purchases.
- [ ] Games stored earlier get `details` after the first connection, also those the list leaves out.
- [x] How far back `lol-match-history/v1/products/lol/current-summoner/matches?begIndex=&endIndex=` pages. Seen 2026-12-29: it does not page. Every index returns the same 21 games of the account that is logged in. `games/{gameId}` still serves games from two months ago.
- [x] The list page holds only the Player's participant, and `lol-match-history/v1/games/{gameId}` holds all ten with `stats.totalDamageDealtToChampions`.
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

## In-game overlay (ADR 0003)

- [ ] The overlay opens on `InProgress` and closes on `EndOfGame`, without taking focus from the game.
- [ ] The overlay covers the client area of `RiotWindowClass` in borderless and windowed mode, at the display's scale factor.
- [x] Holding Tab shows the gold panel and the game still opens its scoreboard.
- [ ] On red side the Player's team total sits on the right, matching the scoreboard, and the arrows point at the side that is ahead.
- [ ] With Tab held, a panel under the cursor can be dragged and resized with the wheel; clicking it does not take focus from the game.
- [ ] With Tab held, a right click, middle click or Ctrl + wheel over a panel opens no browser menu, does not scroll and does not zoom.
- [ ] Mouse clicks pass through the overlay everywhere else, and everywhere when Tab is not held.
- [x] The gold totals sit above the dragon emblem and each pill at the top of its row, clear of items and spells, at the Player's HUD scale.
- [ ] Dragging the scoreboard with Tab held works through the gold numbers, and the numbers follow it.
- [ ] Releasing Tab hides the gold numbers and the panels set to "While Tab is held" at once.
- [ ] After "Reset positions", the stats sit below the frame rate and ping, the next items at the top left, and the timers above the teammates' portraits, clear of the dead enemies that appear over them.
- [ ] The gold numbers also find the scoreboard in ARAM and ARAM: Mayhem.
- [ ] Live Client field names: matching `riotId` between `activePlayer` and `allPlayers`, `items[].itemID`, `items[].count`, `scores.creepScore` (includes jungle monsters), `currentGold`, `position`.
- [ ] The scoreboard lists each team by position, so the row diffs line up with the scoreboard rows.
- [ ] Lolalytics pages still carry the summary labels and the `{ time, timeWin }` game-length object.

## Overlay options and timers (ADR 0004)

Checked by the owner in live games (reported 2026-12-23).

- [x] `lol-gameflow/v1/session` answers during the game with the same `gameData.gameId` as the lock-in snapshot, so the next-item options appear on Tab.
- [x] The options move on after an item is finished, and the remaining gold matches the in-game shop.
- [x] `DragonKill` events carry `DragonType` (`"Elder"` for the Elder Dragon) and a `KillerName` that matches a scoreboard name with or without the tag.
- [x] Each Voidgrub gives one `HordeKill` event. If not, the timer shows Voidgrubs as up until 14:45.
- [x] `gameData.mapTerrain` changes from `"Default"` to the element (`"Infernal"`, `"Ocean"`, ...) after the second dragon dies, and the dragon icon in the timer panel changes with it.
- [x] The timers match the game: dragon 5:00 after a kill, Elder 6:00 after the soul dragon, Baron 6:00 after a kill.
- [x] The `gameMode` of ranked and normal games is `CLASSIC`, and Swiftplay reports something else.
- [x] The default panel places do not cover the minimap, the scoreboard or the item shop.

## ARAM (ADR 0005)

- [ ] An ARAM champion select reports queue 450 and opens the ARAM view on ARAM.
- [ ] The bench and the champion cards show and follow swaps and rerolls.
- [ ] Apply runes writes the chosen page into the "Lock-In" rune page and makes it current.
- [ ] Apply spells and Save item set work, and the item set shows in the ARAM shop.

## ARAM: Mayhem (ADR 0005)

The owner played Mayhem with the app and reported on 2026-12-29 that it works. The points below were not confirmed one by one.

- [ ] A Mayhem champion select reports queue 2400 (or 2401, 2403, 2405) and opens the ARAM view on Mayhem.
- [ ] `benchChampions` holds `{championId, isPriority}` entries, and the Player's `championId` changes after a swap or reroll. The field name comes from recordings in which the bench was empty.
- [ ] `lol-lobby-team-builder/champ-select/v1/subset-champion-list` returns the champion cards while they are open.
- [ ] Apply spells works with Mark (32), and Flash stays on its key.
- [ ] The item set shows in the Mayhem shop, including items that exist only there (126697, 123430, 124011).
- [ ] During the game, `lol-gameflow/v1/session` still reports the Mayhem queue id, and `lol-game-data/assets/v1/cherry-augments.json` returns the augment list.
- [ ] Each offered augment gets a tier on the top edge of its card, at every offer and after a reroll. The tiers disappear within about a second of a pick.
- [ ] An augment without a tier has too few games on this champion. Note any that should have one.
- [ ] The "Augment tiers" switch in Settings turns the tiers off during a game.
- [ ] The frame rate does not drop while the titles are read.

## Player stats on the pick cards (ADR 0006)

- [ ] `lol-summoner/v2/summoners/puuid/{puuid}` returns `gameName`, `tagLine` and `privacy` for another player, and the value of `privacy` for a hidden profile.
- [ ] `lol-ranked/v1/ranked-stats/{puuid}` returns `queueMap.RANKED_SOLO_5x5` with `tier`, `division` and `wins`. Note whether `losses` is 0 for other players.
- [x] `lol-match-history/v1/products/lol/{puuid}/matches?begIndex=20&endIndex=39` does not return a second page: the client repeats its first answer for that player. Seen on 2026-12-30.
- [ ] Ranked champion select shows the other nine as hidden; all ten appear on the loading screen, each on the right champion.
- [ ] In ARAM the enemy slots fill in when the game starts, without a Rift win chance.
- [ ] All ten cards are filled about 16 s after the loading screen starts, ranks after about 3 s.

## Loading screen board (ADR 0007)

- [ ] The board shows on the loading screen in borderless mode and goes away when the game starts.
- [ ] What `liveclientdata/allgamedata` answers during loading: nothing, or a game with a standing clock and no `GameStart` event.
- [ ] Holding Tab uncovers the game's loading screen.
- [ ] Starting Lock-In in the middle of a game never shows the board.
- [ ] `lol-champion-mastery/v1/{puuid}/champion-mastery` returns another player's `championLevel` and `championPoints`.
- [ ] The Duo and Trio tags match who queued together (`teamParticipantId`).
- [ ] How a player with "Hide My Name" appears in `teamOne`/`teamTwo`: without a PUUID, or like everyone else. If like everyone else, find another mark for them and show no stats.
- [ ] How much of the board is filled before loading ends.

## Riot API key (ADR 0008)

- [x] spectator-v5 gives no id for hidden players, and league-v4 has other players' losses. Seen on 2026-12-30.
- [ ] Riot lists the game while it is still loading, early enough to fill the board.
- [ ] The `gameId` of the gameflow session equals Riot's, and `gameName`/`tagLine` of the client's profile find the account.
- [ ] Players Riot hides show as "Hidden player", and everyone else is matched by champion.

## Item Fit (ADR 0009)

- [ ] In a real champion select, a skip appears only once the team in question is complete, and the reason matches the draft.
- [ ] "Save item set" holds the replacement and not the skipped item.
- [ ] While Tab is held in game, the build's next item is the replacement.

## Decision log (W6)

- [ ] `lol-end-of-game/v1/eog-stats-block`: `localPlayer` and team `players` with `puuid`, `summonerId`, `items` (6 slots plus trinket), `spell1Id`, `spell2Id`.
- [ ] Stats keys `WIN`/`LOSE`, `PERK0`–`PERK5`, `PERK_PRIMARY_STYLE`, `PERK_SUB_STYLE`, `STAT_PERK_0`–`STAT_PERK_2`; team `isWinningTeam`/`isPlayerTeam`; `gameType`, `queueId`, `gameMode`; `gameLength` in seconds.
- [ ] The gameflow session still holds the game's `gameData` at `EndOfGame`.
- [ ] With the overlay on, `item-orders/{gameId}` lists the Player's big items in the order they were finished, an undone purchase is missing from it, and `decisions/{gameId}` holds the same list as `itemOrder`.
- [ ] After a game with the overlay on, My games opens with that game's card, the item order matches, and each cost names an item that could have been bought.
- [x] `decisions/{gameId}` is written once per game. Seen in the owner's store on 2026-12-29 (115 records).
- [x] After a champion select in which all ten picks were locked in, `snapshots/{gameId}` and `decisions/{gameId}` hold a `prediction` with the win chance by game length.
