//! Fetches ARAM: Mayhem statistics from the AramHex dataset on GitHub.
//!
//! Only two kinds of file can be requested: the dataset's `latest.json`, and
//! known tables of one release, read from that release's tag so that all of
//! them belong together. The frontend distills and caches them.

use std::{sync::OnceLock, time::Duration};

use reqwest::Client;
use serde_json::Value;

const BASE: &str = "https://raw.githubusercontent.com/czgreat/aramhex-data";
const TIMEOUT: Duration = Duration::from_secs(60);
const MAX_BYTES: usize = 16 * 1024 * 1024;

const TABLES: [&str; 9] = [
    "augments",
    "hero_augments",
    "heroes",
    "core_builds",
    "hero_spells",
    "hero_items",
    "hero_item_holdings",
    "equipment_heroes",
    "equipment_recommendation_heroes",
];

/// Its own client: the shared one accepts invalid certificates for the local
/// League client.
fn client() -> &'static Client {
    static CLIENT: OnceLock<Client> = OnceLock::new();
    CLIENT.get_or_init(Client::new)
}

/// `16.24`: two numbers of at most three digits.
pub fn is_patch(patch: &str) -> bool {
    let parts: Vec<&str> = patch.split('.').collect();
    parts.len() == 2
        && parts
            .iter()
            .all(|p| (1..=3).contains(&p.len()) && p.bytes().all(|b| b.is_ascii_digit()))
}

/// The table's URL, or None when an argument is not allowed.
pub fn table_url(seq: u32, patch: &str, table: &str) -> Option<String> {
    if !is_patch(patch) || !TABLES.contains(&table) {
        return None;
    }
    Some(format!(
        "{BASE}/data-v{seq}/patches/{patch}/normal/{table}.json"
    ))
}

async fn fetch_json(url: &str) -> Result<Value, String> {
    let res = client()
        .get(url)
        .timeout(TIMEOUT)
        .send()
        .await
        .map_err(|e| format!("Could not reach the Mayhem data: {e}"))?;
    if !res.status().is_success() {
        return Err(format!("Mayhem data returned {}", res.status()));
    }
    let body = res
        .bytes()
        .await
        .map_err(|e| format!("Could not read the Mayhem data: {e}"))?;
    if body.len() > MAX_BYTES {
        return Err("Mayhem data too large".to_owned());
    }
    serde_json::from_slice(&body).map_err(|e| format!("Unexpected Mayhem data: {e}"))
}

/// The dataset's description of its newest release.
#[tauri::command]
pub async fn mayhem_latest() -> Result<Value, String> {
    fetch_json(&format!("{BASE}/main/latest.json")).await
}

/// One table of release `seq`.
#[tauri::command]
pub async fn mayhem_table(seq: u32, patch: String, table: String) -> Result<Value, String> {
    let url = table_url(seq, &patch, &table)
        .ok_or_else(|| "Mayhem data arguments not allowed".to_owned())?;
    fetch_json(&url).await
}

#[cfg(test)]
mod tests {
    use super::table_url;

    #[test]
    fn builds_allowed_urls() {
        assert_eq!(
            table_url(29, "16.24", "heroes").as_deref(),
            Some("https://raw.githubusercontent.com/czgreat/aramhex-data/data-v29/patches/16.24/normal/heroes.json")
        );
    }

    #[test]
    fn rejects_other_arguments() {
        assert!(table_url(29, "../16", "heroes").is_none());
        assert!(table_url(29, "16", "heroes").is_none());
        assert!(table_url(29, "16.24/x", "heroes").is_none());
        assert!(table_url(29, "16.", "heroes").is_none());
        assert!(table_url(29, "16.24", "meta").is_none());
        assert!(table_url(29, "16.24", "../heroes").is_none());
    }
}
