---
status: accepted
---

# Next-item options, objective timers, borrowed lane tips and the Player's own trends

A comparison with other League tools gave a list of missing features. The owner picked four: next-item options in the overlay, objective timers, per-champion trends with one goal, and a lane matchup card. For the matchup card the owner asked for tips from existing sources instead of notes to write by hand.

**Next-item options (overlay, while Tab is held).** ADR 0003 dropped the buy-moment advice. This brings the useful part back as a list of up to three options, each with its Coachless WPA, the gold it still costs and its Enemy Fit labels. The build's next item comes first. The others are the best of the current stage with medium or high Confidence. When none of the three fits the enemy team, the last place goes to the best item that does, unless its WPA is negative. The panel offers options and never gives an order, because Riot's policy bans apps that dictate decisions. WPA comes from the lock-in snapshot, found by the client's game id, so no Coachless request is made in game. The logic is in `packages/core/src/overlay/next-items.ts`.

**Objective timers (overlay, always visible).** One countdown for the dragon pit and one for the Baron pit. They use fixed spawn times and kills that the game announces to both teams. The Live Client sanitizer now keeps the killer, the assisters and the dragon type of those kills. ADR 0002 still holds: respawn timers of players, summoner spells and enemy cooldowns never reach the UI. Riot's published policy bans timers for enemy abilities; we found no rule about objectives. The panel can be turned off in Settings. The logic is in `packages/core/src/overlay/objectives.ts`.

**Lane tips (first a Matchup view, since 2026-12-29 a section of the Analysis view).** Three sources, each named next to its tips:

1. OP.GG's public MCP server (`https://mcp-api.op.gg/mcp`, tool `lol_get_lane_matchup_guide`) gives one tip for the exact pair, who usually wins the lane and a play style. The Rust command `opgg_matchup` calls only that tool with two validated champion names and a position. It sends nothing about the Player. Parsed answers are cached in `matchups/{champion}-{opponent}-{position}` for seven days.
2. `packages/core/src/matchup/lane-tips.ts` holds short tips against 34 bot lane carries and the common supports, written in our own words from two YouTube guides by TheRealRaven and linked in the UI.
3. Data Dragon's `enemytips` fill in for every other champion.

**Trends and the Focus Goal (My games view).** Averages per champion, the last ten games against earlier ones, and rolling averages for CS per minute, deaths, damage share and win rate. All of it comes from the games already stored for Pool Comfort, so no new client data is read. This widens the original scope, which left out post-game review, but only to the Player's own numbers. One Focus Goal (at most N deaths, or at least N CS per minute) is saved in the config and shown in the overlay's stats panel.

## Considered Options

- **Notes the Player writes per matchup.** Rejected by the owner.
- **Reading Mobalytics, U.GG or MOBAFire.** They refuse automated reading.
- **OP.GG's matchup item data.** Samples for a single pair are far too small.
- **Showing one next item.** Closer to dictating a decision, and it hides close alternatives.

## Consequences

- OP.GG can change or close the server. The view then says so and shows the other tips.
- In a test of 53 pairs, OP.GG had a tip for 41. It had none for any Zeri pair, and it compares only champions of the same role.
- The bundled tips quote cooldowns from December 2026. They need a review when champions change.
- Spawn times are constants for season 2026. Swiftplay uses other times, so it gets no timers.
- WPA for the second and third item was loaded for the recommended build. It is less exact after the Player builds something else.
