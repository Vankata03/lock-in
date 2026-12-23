---
status: accepted
---

# Support ARAM: Mayhem with its own view, AramHex data and screen reading for augments

Advice was off on the whole Howling Abyss map. The owner wants help in ARAM: Mayhem first and plain ARAM after it, kept simple: champion win rates and tiers, then a build once a champion is taken. Work is split into three steps: Mayhem win rates and builds, Mayhem augment tiers in the overlay, and plain ARAM. Only the first step is built.

**A separate view.** Mayhem has no lanes, bans or champion pool, and runes are disabled. Draft Advice and Build Advice therefore stay off, and a Mayhem view takes their place. It shows Bench Advice, a tier list and one build per champion. The view opens by itself in a Mayhem champion select. Spells and the item set are sent only on a click, and the app never swaps champions. The item set has its own uid, so it does not replace the Summoner's Rift set.

**Data from AramHex** (`github.com/czgreat/aramhex-data`, CC BY-NC 4.0). It publishes champion, spell, item and augment statistics as JSON, with 64 million games for patch 16.24. The Rust commands in `src-tauri/src/mayhem.rs` fetch only its `latest.json` and seven named tables from the matching release tag. `packages/core/src/mayhem/stats.ts` reduces them to one small record per champion, cached in `mayhem/stats`. The app asks for a new release at most every six hours.

**Win rate, not WPA.** No WPA source for the mode was found. Builds are ordered by pick rate and show win rate and Confidence, and they are never labelled WPA. Tiers come from a champion's place by win rate among all champions.

**Augments (next step).** Riot's developer documentation forbids showing win rates for augments, overlays included. The overlay will show only a tier per augment. We found no documented API that reports the augments on offer, so the app will read the card titles from the screen with Windows OCR. It will do so only in Mayhem and only while the game has focus. Images stay in memory, and the feature gets its own off switch. An unrecognised title shows nothing.

## Considered Options

- **OP.GG.** Its Mayhem champion list has tiers but no win rates, and the top item build for Jinx had 5 games. It remains the planned source for plain ARAM.
- **Augment tiers as a list to look up by hand.** No screen reading needed, but the owner chose detection.

## Consequences

- The games come from Chinese servers, so results on EUNE can differ.
- The licence requires credit and forbids commercial use. The view names the source.
- Three-item builds come mostly from the top 5% of players and only from games that reached three items. Their win rates run high, and the view says so.
- A tier computed from win rates may still be too close to Riot's rule. We also do not know how Vanguard treats screen reading.
