# Redesign round 2: final combination

This branch (`redesign2/final`) combines the best parts of the four round-2 variants (`redesign2/hud`, `editorial`, `analyst`, `flow`) into one design. It starts from `analyst`, because analyst showed the most of the pick list during a 30-second pick timer, and brings in pieces from the other three. Screenshots are in `docs/redesign2/final/`, at 1440, 1024 and 390 pixels wide, for the draft (`-draft`, the player locked in), the player's own turn (`-myturn`), Builds, Analysis, Settings and the idle app (`-idle`).

## What came from where

- **Analyst (base):** the split layout with both teams stacked on the left and the workspace on the right, 32px table rows, heat-tinted win rates with a bar centred on 50%, and the blue/vermillion scale for good and bad.
- **Flow:** the "Why" column in the pick list, which shows the two biggest win-rate movers (strength, matchups, duos) in percentage points, and a large, readable pick timer.
- **Editorial:** keys 1, 2 and 3 switch between Draft, Analysis and Builds, and each tab shows its key. Geist as the interface font.
- **HUD:** a condensed display face for champion names and team win chance, so the draft reads at a glance.

## What changed beyond the variants

- **One champion select band.** The timer, your pick status, the enemy laner, "Open my build" and the pick order used to be two separate strips. They are now one band at the top of every view. On your turn the band turns gold. "Open my build" is hidden while Builds is already open. On phones the band stacks and the pick order is hidden, because the team strip already shows the draft.
- **The "Now picking" label is fixed.** It listed every pick in the turn, including finished ones, and called every player "Ally". It now lists only the open picks, each with its own side ("Ally 2 and you", "Enemy 5"). The repeated names in round 1 came from the mock backend, which sent all ten picks as one turn; the mock now sends one action group per turn like the League client.
- **New mock scene.** `?mock=myturn` opens champion select on the player's own turn, with Ahri hovered and the later picks still empty, so the "your turn" state can be checked without a client.
- **Win chance shown once.** Analyst showed win chance in the team headers and again in the tab strip. The tab strip copy is gone; the team headers show it large.
- **No all-caps labels.** Small labels in the rune preview, rune trees, build stats tables, skill order, pool comfort and dropdown menus are now sentence case.
- **Mobile Builds.** The rune and item groups each take the full width on phones and items wrap instead of scrolling sideways. The rune preview wraps and drops its hint text on phones.
- **Logo.** A padlock mark replaces the generic chart icon.

## Tokens

- **Surfaces:** slate ink with a blue cast, in three steps: canvas `#0c1116`, panel `#121820`, raised `#19212b`; lines `#222b36` and `#303b48`.
- **Accent:** lock-in gold `#f2b84b`, for selection, your turn, the primary action and focus. Gold is the game's currency colour and is close to the overlay's accent.
- **Good and bad:** blue `#4ea8ff` is good for you and vermillion `#ff6b4f` is bad for you. These are also the team colours, so "good for you" reads as "your side". Nothing relies on telling red from green.
- **Type:** Geist for the interface and for numbers, with tabular figures so columns line up. Barlow Condensed only for champion names, team win chance and the timer. Scale: 12, 13, 14, 16, 20 and 28px, with display sizes 22, 28 and 40px.
- **Spacing:** Tailwind's 4px scale. Panels pad 12px, rows 8px, sections 16px.
- **Radius by hierarchy:** controls 4px, rows 6px, panels 8px.

The theme lives in `apps/frontend/src/shell/theme.css` and loads only in the main window, so the in-game overlay is unchanged. The shell components (`DraftBoard`, `WorkspaceBar`, `WinrateBar`, `ReasonCell`, `heat.ts`) are in the same folder.

## Checks

`bun run typecheck` (3 of 3 tasks), `bun run lint` (clean), `bun test` in `packages/core` (235 pass, 0 fail) and `bun test src` in `apps/frontend` (2 pass, 0 fail). Screenshots were taken against the mock backend in headless Chromium.

## Known gaps

- Fonts load from Google Fonts. Offline, the app falls back to Segoe UI and Arial Narrow.
- Some splash art and item icons are blank in a few screenshots because Data Dragon timed out during capture. That is not a layout problem.
- Settings was not restyled beyond the shared tokens; a separate settings redesign is in progress on the `settings/*` branches.
- The rune page board and the Coachless WPA tables only picked up the new tokens and labels; they were not re-laid out.
- The 1, 2 and 3 shortcuts and the champion select band are checked against the mock only, not in a live client.
- The Analysis tables still scroll sideways on phones.
