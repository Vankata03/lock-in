//! Read-only access to a fixed list of League client (LCU) endpoints.
//!
//! The frontend may GET any path that starts with one of `LCU_READ_PREFIXES`.
//! Writes stay in `lcu_request` and its own narrow allowlist.

use serde_json::Value;

use crate::{get_lcu_response, AppState};

/// Paths the frontend may read. A prefix matches the path exactly, or is
/// followed by `/` or `?`. A prefix ending in `/` needs a non-empty rest.
pub const LCU_READ_PREFIXES: [&str; 23] = [
    "lol-gameflow/v1/gameflow-phase",
    "lol-gameflow/v1/session",
    "lol-champ-select/v1/session",
    "lol-champ-select/v1/all-grid-champions",
    "lol-champ-select/v1/pickable-champion-ids",
    "lol-lobby-team-builder/champ-select/v1/subset-champion-list",
    "lol-summoner/v1/current-summoner",
    "lol-match-history/v1/products/lol/current-summoner/matches",
    "lol-match-history/v1/games/",
    "lol-match-history/v1/game-timelines/",
    // The Player's mastery as `local-player`, other players' by PUUID (ADR 0006).
    "lol-champion-mastery/v1/",
    "lol-lobby/v2/lobby",
    "lol-perks/v1/inventory",
    "lol-perks/v1/pages",
    "lol-perks/v1/currentpage",
    "lol-end-of-game/v1/eog-stats-block",
    "lol-ranked/v1/current-ranked-stats",
    // Other players, by PUUID: name, rank and match history (ADR 0006).
    "lol-ranked/v1/ranked-stats/",
    "lol-summoner/v2/summoners/puuid/",
    "lol-match-history/v1/products/lol/",
    "lol-patch/v1/game-version",
    "lol-game-settings/v1/game-settings",
    "lol-game-data/assets/v1/cherry-augments.json",
];

/// True when `path` may be read through `lcu_get`.
pub fn is_read_path_allowed(path: &str) -> bool {
    if path.contains("..")
        || path.contains('\\')
        || path.contains('#')
        || path.chars().any(|c| c.is_control() || c.is_whitespace())
    {
        return false;
    }
    LCU_READ_PREFIXES.iter().any(|prefix| {
        let rest = match path.strip_prefix(prefix) {
            Some(rest) => rest,
            None => return false,
        };
        if prefix.ends_with('/') {
            return !rest.is_empty();
        }
        rest.is_empty() || rest.starts_with('/') || rest.starts_with('?')
    })
}

/// GET one allowed LCU path. Same error semantics as the dedicated commands:
/// 404 (and 403 on champ select) give `null`, 401 drops the cached credentials.
#[tauri::command]
pub async fn lcu_get(state: tauri::State<'_, AppState>, path: String) -> Result<Value, String> {
    let path = path.trim_start_matches('/').to_owned();
    if !is_read_path_allowed(&path) {
        return Err(format!("LCU read path not allowed: {path}"));
    }
    get_lcu_response(&state, &path).await
}

#[cfg(test)]
mod tests {
    use super::is_read_path_allowed;

    #[test]
    fn allows_listed_paths_and_queries() {
        assert!(is_read_path_allowed("lol-gameflow/v1/gameflow-phase"));
        assert!(is_read_path_allowed("lol-champ-select/v1/session"));
        assert!(is_read_path_allowed(
            "lol-match-history/v1/products/lol/current-summoner/matches?begIndex=0&endIndex=19"
        ));
        assert!(is_read_path_allowed(
            "lol-match-history/v1/games/1234567890"
        ));
        assert!(is_read_path_allowed(
            "lol-match-history/v1/game-timelines/1234567890"
        ));
        assert!(is_read_path_allowed("lol-ranked/v1/ranked-stats/ab-12"));
        assert!(is_read_path_allowed(
            "lol-champion-mastery/v1/local-player/champion-mastery"
        ));
        assert!(is_read_path_allowed(
            "lol-champion-mastery/v1/ab-12/champion-mastery"
        ));
        assert!(is_read_path_allowed(
            "lol-summoner/v2/summoners/puuid/ab-12"
        ));
        assert!(is_read_path_allowed(
            "lol-match-history/v1/products/lol/ab-12/matches?begIndex=0&endIndex=19"
        ));
        assert!(is_read_path_allowed("lol-perks/v1/pages/42"));
        assert!(is_read_path_allowed("lol-lobby/v2/lobby"));
        assert!(is_read_path_allowed("lol-game-settings/v1/game-settings"));
        assert!(is_read_path_allowed(
            "lol-lobby-team-builder/champ-select/v1/subset-champion-list"
        ));
    }

    #[test]
    fn rejects_other_paths() {
        assert!(!is_read_path_allowed("lol-login/v1/session"));
        assert!(!is_read_path_allowed("lol-game-settings/v1/input-settings"));
        assert!(!is_read_path_allowed("lol-game-data/assets/v1/items.json"));
        assert!(!is_read_path_allowed(
            "lol-lobby-team-builder/champ-select/v1/session"
        ));
        assert!(!is_read_path_allowed("lol-gameflow/v1/sessionfoo"));
        assert!(!is_read_path_allowed(
            "lol-lobby/v2/lobby/../../riotclient/auth"
        ));
        assert!(!is_read_path_allowed("lol-match-history/v1/games/"));
        assert!(!is_read_path_allowed("lol-ranked/v1/ranked-stats/"));
        assert!(!is_read_path_allowed("lol-perks/v1/pages\\x"));
        assert!(!is_read_path_allowed("lol-lobby/v2/lobby x"));
        assert!(!is_read_path_allowed(""));
    }
}
