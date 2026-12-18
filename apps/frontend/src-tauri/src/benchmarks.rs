//! Fetches a Lolalytics champion build page for the overlay's targets.
//!
//! Lolalytics has no public API, so we read the public HTML page, once per
//! champion, lane and tier (the frontend caches the parsed result for days).
//! Only `https://lolalytics.com/lol/{champion}/build/` with known lane and
//! tier values can be requested.

use std::time::Duration;

use crate::AppState;

const BASE: &str = "https://lolalytics.com/lol";
const TIMEOUT: Duration = Duration::from_secs(10);
const MAX_BYTES: usize = 8 * 1024 * 1024;
const USER_AGENT: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

const LANES: [&str; 5] = ["top", "jungle", "middle", "bottom", "support"];
const TIERS: [&str; 11] = [
    "iron",
    "bronze",
    "silver",
    "gold",
    "platinum",
    "emerald",
    "diamond",
    "master",
    "grandmaster",
    "challenger",
    "all",
];

fn is_slug(champion: &str) -> bool {
    !champion.is_empty()
        && champion.len() <= 32
        && champion
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit())
}

/// The page URL, or None when an argument is not allowed.
pub fn benchmark_url(champion: &str, lane: Option<&str>, tier: &str) -> Option<String> {
    if !is_slug(champion) || !TIERS.contains(&tier) {
        return None;
    }
    match lane {
        Some(lane) if LANES.contains(&lane) => {
            Some(format!("{BASE}/{champion}/build/?lane={lane}&tier={tier}"))
        }
        Some(_) => None,
        None => Some(format!("{BASE}/{champion}/build/?tier={tier}")),
    }
}

/// The page HTML, or `null` when Lolalytics has no page for these arguments.
#[tauri::command]
pub async fn benchmark_page(
    state: tauri::State<'_, AppState>,
    champion: String,
    lane: Option<String>,
    tier: String,
) -> Result<Option<String>, String> {
    let url = benchmark_url(&champion, lane.as_deref(), &tier)
        .ok_or_else(|| "Benchmark arguments not allowed".to_owned())?;
    let res = state
        .client
        .get(&url)
        .header("User-Agent", USER_AGENT)
        .timeout(TIMEOUT)
        .send()
        .await
        .map_err(|e| format!("Could not reach Lolalytics: {e}"))?;
    let status = res.status();
    if status == reqwest::StatusCode::NOT_FOUND {
        return Ok(None);
    }
    if !status.is_success() {
        return Err(format!("Lolalytics returned {status}"));
    }
    let body = res
        .bytes()
        .await
        .map_err(|e| format!("Could not read Lolalytics page: {e}"))?;
    if body.len() > MAX_BYTES {
        return Err("Lolalytics page too large".to_owned());
    }
    Ok(Some(String::from_utf8_lossy(&body).into_owned()))
}

#[cfg(test)]
mod tests {
    use super::benchmark_url;

    #[test]
    fn builds_allowed_urls() {
        assert_eq!(
            benchmark_url("garen", Some("top"), "gold").as_deref(),
            Some("https://lolalytics.com/lol/garen/build/?lane=top&tier=gold")
        );
        assert_eq!(
            benchmark_url("kaisa", None, "all").as_deref(),
            Some("https://lolalytics.com/lol/kaisa/build/?tier=all")
        );
    }

    #[test]
    fn rejects_other_arguments() {
        assert!(benchmark_url("", None, "gold").is_none());
        assert!(benchmark_url("Garen", None, "gold").is_none());
        assert!(benchmark_url("garen/../x", None, "gold").is_none());
        assert!(benchmark_url("garen", Some("mid"), "gold").is_none());
        assert!(benchmark_url("garen", None, "gold&x=1").is_none());
    }
}
