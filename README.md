# Lock-In

Lock-In is a personal League of Legends desktop companion that covers a game from champion select to the end-of-game screen. It is built with Tauri, SolidJS and TypeScript.

- **Champion select.** Lock-In syncs with the League client and shows the pick timer, ban suggestions without duplicates, a rune preview and swap hints. Draft advice combines draft statistics with Pool Comfort, a score based on your own recent games.
- **Builds.** Items and runes are ranked by WPA (Win Probability Added) from Coachless. Anything whose stats changed in the current patch is marked, and its confidence is lowered. One click writes the "Lock-In" rune page and item set to the client.
- **Matchup.** Tips against your lane opponents, from OP.GG, two YouTube guides and Riot's champion data, each with its source.
- **ARAM and ARAM: Mayhem.** Win rates and tiers for your champion, the bench and every other champion, and a build with summoner spells, items and, in ARAM, runes. One click sends each to the client. In Mayhem, the overlay shows a tier on each augment you are offered; it reads the card titles from your screen and can be turned off. ARAM data from OP.GG, Mayhem data from [AramHex](https://github.com/czgreat/aramhex-data) (CC BY-NC 4.0).
- **In game.** A click-through overlay shows your stats against targets and countdowns to the next dragon and Baron pit objective. Hold Tab for gold in items, placed on the scoreboard wherever you move it (Lock-In finds it on your screen), and up to three next-item options with their WPA and how well they fit the enemy team.
- **My games.** Averages and trends per champion from your own games, and one goal to work on that the overlay tracks.
- **Decision log.** After each game, Lock-In records the recommended build next to the build you actually played.

The terms are defined in [GLOSSARY.md](GLOSSARY.md) and the design decisions in [docs/adr](docs/adr).

## Not for distribution

Lock-In calls Coachless's unofficial API under a personal licence (see [ADR 0001](docs/adr/0001-fork-draftgap-borrow-stats.md)). Don't publish builds of the app while it uses that access.

## Development

```sh
bun install
bun dev            # web frontend on port 3000
bun tauri dev      # desktop app
bun typecheck
bun run --filter @lockin/frontend test --run
```

## Credits

Lock-In is a fork of [DraftGap](https://github.com/vigovlugt/draftgap) by Vigo Vlugt, released under the MIT License. The draft analysis and the LoLalytics dataset pipeline come from DraftGap. The original copyright notice is kept in [LICENSE](LICENSE).
