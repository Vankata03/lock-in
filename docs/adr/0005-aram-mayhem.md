---
status: accepted
---

# Support ARAM: Mayhem with its own view, AramHex data and screen reading for augments

Advice was off on the whole Howling Abyss map. The owner wants help in ARAM: Mayhem first and plain ARAM after it, kept simple: champion win rates and tiers, then a build once a champion is taken. Work is split into three steps: Mayhem win rates and builds, Mayhem augment tiers in the overlay, and plain ARAM. The first two are built.

**A separate view.** Mayhem has no lanes, bans or champion pool, and runes are disabled. Draft Advice and Build Advice therefore stay off, and a Mayhem view takes their place. It shows Bench Advice, a tier list and one build per champion. The view opens by itself in a Mayhem champion select. Spells and the item set are sent only on a click, and the app never swaps champions. The item set has its own uid, so it does not replace the Summoner's Rift set.

**Data from AramHex** (`github.com/czgreat/aramhex-data`, CC BY-NC 4.0). It publishes champion, spell, item and augment statistics as JSON, with 64 million games for patch 16.24. The Rust commands in `src-tauri/src/mayhem.rs` fetch only its `latest.json` and nine named tables from the matching release tag. `packages/core/src/mayhem/stats.ts` reduces them to one small record per champion, cached in `mayhem/stats`. The app asks for a new release at most every six hours.

**Win rate, not WPA.** No WPA source for the mode was found. Builds are ordered by pick rate and show win rate and Confidence, and they are never labelled WPA. Tiers come from a champion's place by win rate among all champions.

**Augments: a tier, read from the screen.** Riot's developer documentation forbids showing win rates for augments, overlays included. The overlay shows only a tier per augment, and the stored data holds no win rates. We found no documented API that reports the augments on offer, so `src-tauri/src/augment_ocr.rs` reads the card titles from the screen with Windows OCR. It captures only the strip with the titles, only in Mayhem and only while the game has focus. Images stay in memory, and the feature has its own off switch.

**What a tier means.** An augment is placed by win rate among the augments of its rarity on that champion, because the cards of one offer share a rarity. Fewer than 3,000 games gives no tier. An unrecognised title shows nothing, and nothing shows at all unless at least two cards are recognised. Names come from the League client in the Player's language, with CommunityDragon's English list as the fallback.

**Card positions** come from the MIT-licensed overlay `github.com/spkesDE/Reroll`, which measured them at several resolutions. The game centres the cards and scales them with the window height only. An offer has three or four cards.

## Considered Options

- **OP.GG.** Its Mayhem champion list has tiers but no win rates, and the top item build for Jinx had 5 games. It remains the planned source for plain ARAM.
- **Augment tiers as a list to look up by hand.** No screen reading needed, but the owner chose detection.

## Consequences

- The games come from Chinese servers, so results on EUNE can differ.
- The licence requires credit and forbids commercial use. The view names the source.
- Three-item builds come mostly from the top 5% of players and only from games that reached three items. Their win rates run high, and the view says so.
- A tier computed from win rates may still be too close to Riot's rule. We also do not know how Vanguard treats screen reading.
