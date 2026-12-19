# Settings redesign: rail variant

## Design idea

Settings becomes a preferences window instead of one long scrolling list. A
category rail on the left lists Analysis, Suggestions, Connections and Overlay,
with About pinned to the bottom of the rail next to the version number. The
pane on the right scrolls on its own and always has the same shape: an Oswald
title, one intro line, then outlined groups of rows.

The gold accent is spent in one place: the active category gets a 3px gold bar
on the rail's edge and a gold icon. Everything else stays in the existing
neutral scale, so switches that are on remain the only other gold on screen.

Below 640px the rail turns into a five-column tab strip (icon above a short
label, gold bar underneath). Suggestions and Connections use the short labels
"Picks" and "Client" there so nothing truncates. The dialog never scrolls
sideways at 420px.

## Scales

Spacing uses a 4px base: 4, 8, 12, 16, 24 and 32px. Rows are padded 16px,
groups sit 24px apart, the pane has 32px side padding on wide screens and 16px
on narrow ones.

Type uses four sizes:

| Role | Size | Face |
| --- | --- | --- |
| Pane title | 24px / 32px, medium | Oswald (`font-display`) |
| Row label | 14px / 20px, medium | Inter |
| Description, intro, group heading | 13px / 20px | Inter (heading semibold) |
| Narrow tab labels, version | 12px | Inter |

Group headings are sentence case, not the all-caps `.eyebrow` style.

## What changed

- New module `apps/frontend/src/components/settings/`:
  - `SettingsPrimitives.tsx`: `SettingsPane`, `SettingsGroup` and
    `SettingsRow`. A row passes label and description ids to its control so
    every control has an accessible name and description. Groups are CSS
    containers, so a row puts its control under the text when the group is
    narrower than 28rem. Rows can opt out with `inline` (switches stay on the
    right at every width) or `stacked` (risk level, whose five options are too
    wide to sit beside the text).
  - `SettingsPanes.tsx`: one component per category.
  - `SettingsWindow.tsx`: the dialog, built on Kobalte `Tabs`. The rail is a
    real tab list, so arrow keys move between categories and the orientation
    switches with the layout. The last category stays selected when settings
    are reopened.
- `components/dialogs/SettingsDialog.tsx` is now a thin default export that
  renders `SettingsWindow`, so `App.tsx` is unchanged.
- Sections were regrouped. "Draft", "UI" and "Misc" became Draft analysis
  (champion win rates, risk level) and Pick suggestions (favourites, banned and
  unowned placement, advanced win rates, builds site). League Client and
  Coachless merged into Connections. Updates moved to About.
- Every setting has a one-line description. Labels were rewritten in plain
  terms ("Favourites first", "Banned champions", "Item gold on Tab").
- `CoachlessAccount` now renders as a settings row: the login state is the
  description, errors show in red, and the button is the shared secondary
  `Button`. Its logic is unchanged.
- `Switch` forwards `aria-label`, `aria-labelledby` and `aria-describedby` to
  the hidden checkbox and shows a focus ring when that checkbox has keyboard
  focus. No other component uses `Switch`.
- `ButtonGroup` gets `role="group"` and `aria-pressed` on each option. Its
  other two uses (`FilterMenu`, `AnalysisView`) look and behave the same.
- Config keys, defaults and the `setConfig` calls are unchanged.

## Known gaps

- "Turn off client integration" keeps the original inverted meaning (on means
  disabled) so the config key is untouched. A positive "Read champ select from
  the client" switch would read better but needs the value inverted in the UI.
- In a browser the About pane shows the version without an update button,
  as before, but it is now visible on the web where the old Updates section
  was hidden.
- The Coachless row shows a raw error string when the login status cannot be
  read (visible in the screenshots, where Tauri is absent).
- Screenshots force the desktop-only categories on with a temporary local
  override that is not committed. The rest of the app still runs in web mode
  in those shots.
- The risk level help still opens the full FAQ dialog rather than an inline
  explanation.

## Screenshots

`docs/settings-redesign/rail/`: `desktop-1280-*.png` (each category, overlay
on and off), `narrow-420-*.png`, `web-1280-analysis.png` (browser, desktop
categories hidden) and `keyboard-focus.png`.
