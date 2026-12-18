---
status: accepted
---

# Replace the in-game window with a click-through overlay, with targets from Lolalytics pages

The 2026-12-07 scope decision put in-game advice in a separate, normal window. That window showed the next item at buy moments and a rune warning. The owner now wants information on top of the game, in the style of Blitz. Two panels make up the overlay. A stats strip is always visible and shows CS/min, KDA and gold/min, each next to a target. A gold panel appears while Tab is held: team totals in items sit by the scoreboard's kill counter, and each scoreboard row shows a row-versus-row difference. The overlay replaces the in-game window; the buy-moment advice and the rune warning are dropped.

The overlay is a Tauri window (`src-tauri/src/overlay.rs`). It is transparent, always on top and kept out of the taskbar, and it ignores mouse input. A thread polls every 33 ms while the overlay exists. It keeps the window on the game's client area (`RiotWindowClass`) and reads key state with `GetAsyncKeyState`. The game still receives every key; a global hotkey registration would have swallowed Tab. Ctrl+Shift+L toggles edit mode. In edit mode the window takes mouse input, so panels can be dragged and the row spacing set to match the scoreboard. Positions are stored as fractions of the client area in `overlay/layout`. The overlay shows content only while the game or the overlay has focus.

Targets are per-game averages for the Player's champion, lane and solo-queue tier, read from the public Lolalytics build page (`lolalytics.com/lol/{champion}/build/?lane=…&tier=…`). Lolalytics has no public API. The `benchmark_page` command fetches only that URL shape with allowlisted lanes and tiers. `packages/core/src/overlay/benchmarks.ts` reads the summary block (kills, deaths, assists, gold, minions killed, jungle CS) and the game-length distribution in the page's embedded Qwik state. Bucket midpoints turn that distribution into an average game length, and dividing by it gives per-minute targets. Parsed results are cached in `benchmarks/{champion}-{lane}-{tier}` for three days.

All shown values are visible on the scoreboard. Gold/min is (gold in items + current gold) per minute, because the Live Client API gives no total gold earned. Selling items and using consumables make it read low.

## Considered Options

- **Keep the separate window.** Rejected: the owner wants the numbers on screen without looking away from the game.
- **op.gg's unofficial JSON API.** It answers per tier and position, but only with KDA, not CS or gold.
- **Our own Match-V5 aggregation.** Official data, but it means a crawler, which ADR 0001 keeps as a fallback only.
- **A static table from guides.** No source gives a sourced rank × role table.

## Consequences

- The Lolalytics parser depends on page markup that can change without notice. When parsing fails, the overlay shows values without targets and keeps the last cached benchmark.
- Targets compare a whole-game average with the current rate. Early-game CS/min and gold/min run below a full-game average.
- The overlay is not drawn over a game in exclusive fullscreen; borderless or windowed mode is required. It is Windows only.
- Scraping Lolalytics extends the borrowed-data condition of ADR 0001: the tool must not be distributed while it does this.
