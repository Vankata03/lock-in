---
status: accepted
---

# Fork DraftGap and borrow Coachless and LoLalytics stats instead of crawling our own

The helper is a personal tool for one player, built with free data only. It is a fork of DraftGap (MIT, Tauri + SolidJS + TypeScript). The fork already provides champion-select sync, draft scoring and draft-aware build analysis built on LoLalytics data. To that we add item and rune WPA (Win Probability Added) taken from Coachless's unofficial API: the previous patch on the free tier, at Emerald+, for all regions. We don't run a Match-V5 crawler or train our own win-probability model. Doing that would mean a separate data pipeline and weeks of work before the first useful recommendation, and both sources already publish good numbers. New code lives in its own modules so that upstream DraftGap changes can still be merged.

## Considered Options

- **Own Match-V5 crawler and WPA model.** Clean and free, and a personal key can collect about 30k matches a day. Rejected for v1 because of the extra effort. It is the fallback if Coachless access is lost.
- **New app importing only DraftGap's `core` package.** Gives a free UI choice, such as React, but means rebuilding champion-select sync and the Tauri shell.
- **OP.GG MCP server.** The only officially provided machine-readable source we found. Parked as a fallback.

## Consequences

- Coachless's terms grant only a limited personal licence and restrict access to their back-office. Calling their API from our client is a grey area. We keep request volume low (one fetch per patch per champion, then cached) and have asked xPetu for permission. The tool must never be distributed while it uses this access.
- Coachless WPA is always one patch behind. We don't correct the number. Instead, anything whose stats changed in the Data Dragon diff is marked as patch-changed and its confidence is lowered.
- Both sources are undocumented and can break without notice.
