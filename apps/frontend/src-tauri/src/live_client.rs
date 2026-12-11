//! Read access to the in-game Live Client Data API (https://127.0.0.1:2999).
//!
//! This is the scoreboard-level data Riot exposes to every player while a
//! game runs. The frontend strips fields the scoreboard does not show (such as
//! respawn timers) before any of it reaches the UI.

use serde_json::Value;
use std::time::Duration;

use crate::AppState;

const LIVE_CLIENT_BASE: &str = "https://127.0.0.1:2999";
const LIVE_CLIENT_PREFIX: &str = "liveclientdata/";
const LIVE_CLIENT_TIMEOUT: Duration = Duration::from_millis(1500);

/// True when `path` is a Live Client Data path we may read.
pub fn is_live_client_path_allowed(path: &str) -> bool {
    path.starts_with(LIVE_CLIENT_PREFIX)
        && path.len() > LIVE_CLIENT_PREFIX.len()
        && !path.contains("..")
        && !path.contains('\\')
        && !path.contains('#')
        && !path.chars().any(|c| c.is_control() || c.is_whitespace())
}

/// GET a Live Client Data path. `null` when no game is running (connection
/// refused, timeout, or 404 while the game loads).
#[tauri::command]
pub async fn live_client_get(
    state: tauri::State<'_, AppState>,
    path: String,
) -> Result<Value, String> {
    let path = path.trim_start_matches('/').to_owned();
    if !is_live_client_path_allowed(&path) {
        return Err(format!("Live client path not allowed: {path}"));
    }

    let res = state
        .client
        .get(format!("{LIVE_CLIENT_BASE}/{path}"))
        .timeout(LIVE_CLIENT_TIMEOUT)
        .send()
        .await;
    let res = match res {
        Ok(res) => res,
        // Connection refused or timed out: no game is running.
        Err(e) if e.is_connect() || e.is_timeout() => return Ok(Value::Null),
        Err(e) => return Err(format!("Could not reach live client: {e}")),
    };

    let status = res.status();
    if status == reqwest::StatusCode::NOT_FOUND {
        return Ok(Value::Null);
    }
    let body = res
        .text()
        .await
        .map_err(|e| format!("Could not read live client body: {e}"))?;
    if !status.is_success() {
        let snippet: String = body.chars().take(300).collect();
        return Err(format!("Live client returned {status}: {snippet}"));
    }
    if body.trim().is_empty() {
        return Ok(Value::Null);
    }
    serde_json::from_str(&body).map_err(|e| format!("Live client response is not JSON: {e}"))
}

#[cfg(test)]
mod tests {
    use super::is_live_client_path_allowed;

    #[test]
    fn allows_live_client_paths() {
        assert!(is_live_client_path_allowed("liveclientdata/allgamedata"));
        assert!(is_live_client_path_allowed("liveclientdata/activeplayer"));
        assert!(is_live_client_path_allowed(
            "liveclientdata/playeritems?riotId=Name%23EUNE"
        ));
    }

    #[test]
    fn rejects_other_paths() {
        assert!(!is_live_client_path_allowed("liveclientdata/"));
        assert!(!is_live_client_path_allowed("swagger/v3/openapi.json"));
        assert!(!is_live_client_path_allowed(
            "liveclientdata/../replay/render"
        ));
        assert!(!is_live_client_path_allowed("liveclientdata/a b"));
    }
}
