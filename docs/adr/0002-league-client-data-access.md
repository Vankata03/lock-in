---
status: accepted
---

# Read League client data through a read allowlist, WebSocket events and a local JSON store

The helper needs more from the League client than DraftGap read: the gameflow session, the lobby, match history, champion mastery, the rune page inventory, end-of-game stats and the patch version. In game it also needs the Live Client Data API. Pool Comfort, the lock-in snapshot and the decision log need storage that keeps working across restarts.

We split client access by direction. Writes stay in `lcu_request` with the narrow `LCU_WRITE_PREFIXES` (summoner spells, item sets, rune pages); its prefix `lol-perks/v1/pages` already covers the `PUT` that updates the "Lock-In" rune page in place. Reads go through a separate `lcu_get` command with its own `LCU_READ_PREFIXES` list in `src-tauri/src/lcu_read.rs`. A prefix matches only up to `/`, `?` or the end of the path, and paths containing `..`, `\`, `#` or whitespace are refused. The Live Client Data API has its own command, `live_client_get`, limited to `liveclientdata/` paths. Its responses pass through a sanitizer in `packages/core/src/client/live-client.ts`, which copies only the fields the scoreboard shows. Respawn timers, summoner spell cooldowns and anything else the client hides never reach the UI.

Champion select and gameflow updates come from the LCU WebSocket (`src-tauri/src/lcu_ws.rs`). It subscribes to champion select, gameflow phase, gameflow session, lobby and end-of-game events and forwards them as the Tauri event `lcu-event`. While the socket is down, the earlier HTTP polling takes over with the same delays as before.

Games, lock-in snapshots and decision records are JSON files under the app data folder, written by the `local_store_*` commands (`src-tauri/src/local_store.rs`) with an atomic rename. Names are `folder/entry`: `games/{gameId}` (Pool Comfort), `snapshots/{gameId}` (lock-in snapshot, contract in `packages/core/src/snapshot/lockin-snapshot.ts`) and `decisions/{gameId}` (decision log). Records hold only the Player's own data and never another player's name, PUUID or summoner id.

New client code lives in its own modules (`src-tauri/src/*.rs`, `packages/core/src/{client,pool-comfort,champ-select,patch,overlay,snapshot,decision-log}`, `apps/frontend/src/{pool-comfort,champ-select,data-freshness,overlay,decision-log}`), so upstream DraftGap changes stay easy to merge.

## Considered Options

- **Widen `LCU_WRITE_PREFIXES` for reads.** That command accepts any method, so every new read path would also become writable. Rejected.
- **A generic LCU proxy.** It would be simpler, but nothing would limit what the frontend could reach. Rejected.
- **IndexedDB or `localStorage` for games and snapshots.** These would work in the WebView, but an earlier session saw WebView2 drop recent `localStorage` writes, and the files could not be inspected outside the app. JSON files are easy to inspect and back up. The Coachless query cache and the Patch-Changed diff stay in IndexedDB, because both can be fetched again.
- **WebSocket only, no polling.** Rejected because the champion select view would stop updating whenever the socket fails.

## Consequences

- Each new read endpoint needs a line in `LCU_READ_PREFIXES` and a Rust rebuild.
- Tauri v2 does not limit app commands per window without an app manifest in `build.rs`, so the in-game overlay can call every command, including `lcu_request`. We accept this for a personal tool; adding a manifest would mean listing every command for the main window as well.
- All endpoint shapes come from community documentation. They are listed for a live check in `docs/live-client-checks.md`.
