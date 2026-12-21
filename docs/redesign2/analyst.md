# Lock-In redesign, round 2: "Analyst terminal"

## Direction

This variant treats Lock-In as an instrument rather than a game launcher. The numbers are the main content: every win rate, WPA delta and pick count is set in a monospace face with tabular figures, sits in a compact row, and is tinted on a single diverging color scale so you can read the shape of a table before you read a value. The draft stays on screen at all times in a left pane, and picks, analysis and builds open beside it in one workspace pane. The surfaces are flat graphite with hairline borders and 2–4 px radii, and a single chartreuse signal color marks the current selection, the primary action and keyboard focus.

The goal during a 30-second pick timer is to keep your eyes moving along rows instead of hunting across cards. Lock-In therefore keeps one row height, one label style and one number style, and uses color only where it carries meaning.

## Inspirations and what was borrowed

- **OP.GG and U.GG tier tables.** Dense champion rows with a small square icon, the name and right-aligned stats. I borrowed the 32 px row, the sticky header and the habit of letting the stat column carry its own color.
- **Bloomberg terminal and trading dashboards.** Monospace numerals, small-caps labels, key/value readouts in the header (`Patch 26.24 | Data 7 hours ago`), and one bright signal color on near-black. I kept the information density and left out the visual noise: there are no blinking cells, no all-caps walls and no orange-on-black text.
- **Linear and Vercel dashboards.** Underline tabs in the pane header, hairline dividers instead of nested cards, and short, restrained transitions (150 ms, color/opacity only).
- **The League client.** Blue for your side and red for the enemy side is a convention players already read instantly. The diverging scale reuses it, so blue means "good for you" in every table, not only in the team panels.

No logo, name or exact layout was copied from any of these products.

## Tokens

All tokens live in `apps/frontend/src/analyst/theme.css`. The main entry loads it after `index.css`, and it re-points the existing Tailwind theme variables at runtime. Upstream components pick the new look up without class churn, and the in-game overlay, which imports only `index.css`, keeps its own look.

### Typography

- **IBM Plex Sans** (400–700) for interface text.
- **IBM Plex Mono** (400–600) for every number, through the existing `tnum` utility, with tabular and slashed-zero figures.
- Labels use the `eyebrow` utility: 13 px, weight 600, `font-variant-caps: all-small-caps`, letter-spacing 0.06 em, neutral-400. These are true small caps rather than uppercased text.

| Step | Size / line height | Use |
| --- | --- | --- |
| `text-xs` | 11 / 16 px | Role probabilities, kbd hints, secondary captions |
| `text-sm` | 12.5 / 18 px | Helper text, chips, timer label |
| `text-base` | 14 / 20 px | Body, table cells, buttons, tabs |
| `text-lg` | 16 / 24 px | Section headings, team win chance |
| `text-xl` | 20 / 28 px | Summary stat values, dialog titles |

### Spacing

A 4 px base (Tailwind's default `--spacing`). Rows are 32 px (`h-8`), toolbar controls are 32 px, header bars are 40–44 px, and panes are separated by a 6 px gutter. Inside panes, padding is 8–12 px.

### Palette (dark)

| Token | Value | Role |
| --- | --- | --- |
| `canvas` | `#0a0b0d` | App background, search field |
| `primary` | `#101215` | Panels |
| `surface` | `#171a1e` | Sticky table headers and footers, popovers |
| `line` / `line-strong` | `#22262c` / `#30353c` | Hairlines and control borders |
| `neutral-100` | `#e6e8eb` | Primary text |
| `neutral-400` | `#8f969f` | Secondary text (6.2:1 on panel) |
| `neutral-500` | `#7d848e` | Muted text (4.9:1 on panel) |
| `amber-300` (signal) | `#c9ef4f` | Selection, primary button, focus ring, active tab |
| `pos` / `ally` | `#4ea8ff` | Gains, your team |
| `neg` / `opponent` | `#ff6b4f` | Losses, enemy team |

The upstream code calls its accent `amber`, so the chartreuse signal is assigned to the `amber-*` scale and every accent use switches over at once. Positive WPA values used green (`emerald-*`). Green is remapped to the positive blue, so the scale never relies on a red/green distinction.

### Heat scale

`apps/frontend/src/analyst/heat.ts` turns a win rate (or a signed delta) into a background tint. The tint is blue above 50 % and vermillion below. Its opacity grows with the distance from 50 % and saturates at ±6 points, and values within about half a point of 50 % stay untinted. `RatingText` applies it, so every win-rate cell in the draft table, the analysis tables and the summary strip shares the same scale. The draft table also gets a `WinrateBar`: a diverging bar centered on 50 % beside each number, so the column reads as a chart when you scan it.

## Layout changes

- **Header (44 px).** A compact wordmark, a bordered `Patch | Data` readout with small-caps keys and mono values, the client status as a square-cornered status cell, then language, settings and the options menu. The view tabs moved out of the header.
- **Split pane (desktop and tablet).** The left pane is the *draft board*: your team above the enemy team, each with its live win chance, five pick rows and a ban row. The right pane is the *workspace*: underline tabs for Draft, Analysis and Builds, with a live win-chance readout (ally %, a diverging bar, enemy %) on the right of the tab strip. Because the draft board never leaves the screen, you can check a build or an analysis table without losing sight of the picks.
- **Mobile (< 1024 px wide in mobile layout).** Unchanged structure: the team strip on top, content below, and a bottom tab bar, now with a 2 px signal-colored top border on the active tab instead of a filled pill.

## Screens

- **Draft.** The champion-select panel (timer, pick order strip, "Open my build") sits above a 32 px toolbar with search, the Ally/Enemy segmented control, the role filter, filters and the hover-analysis toggle. Below it, the suggestion table uses 32 px rows, a 24 px square champion icon, a diverging bar and a heat-tinted win rate, with a sticky header. The selected pick row is marked with a 3 px signal bar and a hairline signal outline.
- **Analysis.** The two team summary strips are four-column stat rows with small-caps labels and 20 px mono values, and each value carries its heat tint. The overview, champion, matchup and duo tables share the same 32 px rows, sticky headers and heat cells, and the totals sit in a sticky footer row.
- **Builds.** The champion switcher is a flat row under the tabs, without its own card. The recommended build keeps its rune, spell and item strip, with small-caps section labels and mono WPA deltas in the positive blue. Apply runes, Apply spells and Save item set are square-cornered: Apply runes is the single primary button and the rest are secondary.
- **Settings and other dialogs.** These are flat panels with a strong hairline border and an 8 px radius, a 16 px title, and small-caps section labels. The segmented controls (risk level, banned and unowned placement) use the same divided, square style as the role filter.

## Screenshots

Captured from the dev server with the mock desktop backend (`?mock` for champion select, `?mock=none` for idle) at 1440×900, 1024×700 and 390×844:

- `redesign2/analyst/{1440,1024,390}-draft.png`: champion select, Draft tab
- `redesign2/analyst/{1440,1024,390}-builds.png`: Builds tab
- `redesign2/analyst/{1440,1024,390}-analysis.png`: Analysis tab
- `redesign2/analyst/{1440,1024,390}-settings.png`: Settings dialog
- `redesign2/analyst/{1440,1024,390}-idle.png`: idle, empty draft

Champion, rune and item art comes from Data Dragon at runtime. When the network was slow during capture, a few icons may show as empty frames.

## Known gaps

- **No light theme.** Many upstream components hard-code translucent white overlays (`bg-white/[0.04]` and similar), so a light theme needs a pass through those components, not only new tokens.
- **Rune page board and Coachless WPA tables.** These keep most of their upstream structure (rune-tree gradients, rounded rune sockets). They inherit the new palette, radii and fonts, but they were not rebuilt as true tables.
- **Mobile layout.** The upstream "Now picking" sentence in the pick order strip still overflows its pill at 390 px. The analysis tables scroll horizontally at that width because the heat cells keep a minimum width.
- **Google Fonts.** The fonts load from Google Fonts. Offline, the app falls back to Segoe UI and Cascadia Mono or Consolas, which keeps tabular figures but changes the character of the type.
- **Selected pick row.** On a row with splash art, the signal tint is mostly hidden behind the art, so the 3 px bar and the outline carry the selection on their own.
