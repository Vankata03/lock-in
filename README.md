# Lock-In

Lock-In is a personal League of Legends desktop companion that covers a game from champion select to the end-of-game screen. It is built with Tauri, SolidJS and TypeScript.

- **Champion select.** Lock-In syncs with the League client and shows the pick timer, ban suggestions without duplicates, a rune preview and swap hints. Draft advice combines draft statistics with Pool Comfort, a score based on your own recent games.
- **Builds.** Items and runes are ranked by WPA (Win Probability Added) from Coachless. Anything whose stats changed in the current patch is marked, and its confidence is lowered. One click writes the "Lock-In" rune page and item set to the client.
- **In game.** A separate window shows Buy Moments, the next purchase, how well each item fits the enemy team, and a rune check.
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
