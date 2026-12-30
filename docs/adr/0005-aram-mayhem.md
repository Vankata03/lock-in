---
status: accepted
---

# Support ARAM and ARAM: Mayhem in their own view, with screen reading for augments

Advice was off on the whole Howling Abyss map. The owner wants help in ARAM: Mayhem first and plain ARAM after it, kept simple: champion win rates and tiers, then a build once a champion is taken. Work is split into three steps: Mayhem win rates and builds, Mayhem augment tiers in the overlay, and plain ARAM. All three are built.

**A separate view.** Since 2026-12-29 its tab shows only in an ARAM or Mayhem lobby, champion select or game, or after opening it from the options menu. Mayhem has no lanes, bans or champion pool, and runes are disabled. Draft Advice and Build Advice therefore stay off, and an ARAM view takes their place, with a switch between plain ARAM and Mayhem. It shows Bench Advice, a tier list and one build per champion. The view opens by itself, on the right mode, in an ARAM or Mayhem champion select. Spells and the item set are sent only on a click, and the app never swaps champions. The item set has its own uid per mode, so it does not replace the Summoner's Rift set. The estimated win chance in the team headers is hidden in both modes, because it comes from Summoner's Rift lanes.

**Data from AramHex** (`github.com/czgreat/aramhex-data`, CC BY-NC 4.0). It publishes champion, spell, item and augment statistics as JSON, with 64 million games for patch 16.24. The Rust commands in `src-tauri/src/mayhem.rs` fetch only its `latest.json` and nine named tables from the matching release tag. `packages/core/src/mayhem/stats.ts` reduces them to one small record per champion, cached in `mayhem/stats`. The app asks for a new release at most every six hours.

**Win rate, not WPA.** No WPA source for the mode was found. Builds are ordered by pick rate and show win rate and Confidence, and they are never labelled WPA. Tiers come from a champion's place by win rate among all champions.

**Plain ARAM from OP.GG.** The Rust command `opgg_aram` reads the JSON behind OP.GG's own ARAM pages: the champion list, and one champion's build when it is opened. Both are cached for six hours. Champions are ranked and tiered by win rate, as in Mayhem, and OP.GG's own tier is not used. ARAM has runes, so the build also offers complete rune pages, written on a click like the spells.

**Older builds while the new patch is thin.** OP.GG counts items in far fewer games of the running patch: 308 for Jinx on 16.24 against tens of thousands per champion on 16.23. Below 2,000 such games, the whole build comes from the patch before, and the view names that patch. Win rates always come from the running patch.

**Augments: a tier, read from the screen.** Riot's developer documentation forbids showing win rates for augments, overlays included. The overlay shows only a tier per augment, and the stored data holds no win rates. We found no documented API that reports the augments on offer, so `src-tauri/src/augment_ocr.rs` reads the card titles from the screen with Windows OCR. It captures only the strip with the titles, only in Mayhem and only while the game has focus. Images stay in memory, and the feature has its own off switch.

**What a tier means.** An augment is placed by win rate among the augments of its rarity on that champion, because the cards of one offer share a rarity. Fewer than 3,000 games gives no tier. An unrecognised title shows nothing, and nothing shows at all unless at least two cards are recognised. Names come from the League client in the Player's language, with CommunityDragon's English list as the fallback.

**Card positions** come from the MIT-licensed overlay `github.com/spkesDE/Reroll`, which measured them at several resolutions. The game centres the cards and scales them with the window height only. An offer has three or four cards.

## Considered Options

- **OP.GG.** Its Mayhem champion list has tiers but no win rates, and the top item build for Jinx had 5 games. It is the source for plain ARAM only.
- **Augment tiers as a list to look up by hand.** No screen reading needed, but the owner chose detection.

## Consequences

- OP.GG's ARAM endpoint is not documented and can change without notice. The view then keeps the last cached numbers, or shows an error.
- The Mayhem games come from Chinese servers, so results on EUNE can differ.
- The licence requires credit and forbids commercial use. The view names the source.
- Three-item builds come mostly from the top 5% of players and only from games that reached three items. Their win rates run high, and the view says so.
- A tier computed from win rates may still be too close to Riot's rule. We also do not know how Vanguard treats screen reading.
