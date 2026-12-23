//! Asks OP.GG for lane matchup guides and for ARAM statistics.
//!
//! ARAM: the JSON behind OP.GG's own ARAM pages, which is not documented. Only
//! the champion list, one champion's build and the patch list can be requested.
//!
//! Matchups: OP.GG's public MCP server, one fixed URL and one fixed tool. The frontend only chooses two champion
//! names and a position, all checked here, and caches the parsed result for
//! days. The request carries nothing about the Player: OP.GG's optional
//! `client_app` and `user_intent` fields are left out.

use std::{sync::OnceLock, time::Duration};

use reqwest::Client;
use serde_json::{json, Value};

use crate::mayhem::is_patch;

const URL: &str = "https://mcp-api.op.gg/mcp";
const TOOL: &str = "lol_get_lane_matchup_guide";
const TIMEOUT: Duration = Duration::from_secs(12);
const MAX_BYTES: usize = 1024 * 1024;
const POSITIONS: [&str; 5] = ["top", "mid", "jungle", "adc", "support"];

/// Its own client: the shared one accepts invalid certificates for the local
/// League client.
fn client() -> &'static Client {
    static CLIENT: OnceLock<Client> = OnceLock::new();
    CLIENT.get_or_init(Client::new)
}

/// `MISS_FORTUNE`: upper-case words joined by underscores.
fn is_champion_name(name: &str) -> bool {
    name.len() >= 2
        && name.len() <= 32
        && name
            .split('_')
            .all(|word| !word.is_empty() && word.chars().all(|c| c.is_ascii_uppercase()))
}

/// The JSON-RPC body, or None when an argument is not allowed.
pub fn matchup_request(champion: &str, opponent: &str, position: &str) -> Option<Value> {
    if !is_champion_name(champion)
        || !is_champion_name(opponent)
        || !POSITIONS.contains(&position)
    {
        return None;
    }
    Some(json!({
        "jsonrpc": "2.0",
        "id": 1,
        "method": "tools/call",
        "params": {
            "name": TOOL,
            "arguments": {
                "my_champion": champion,
                "opponent_champion": opponent,
                "position": position,
                "lang": "en_US",
            },
        },
    }))
}

/// The tool's text answer; None when OP.GG has no guide for the pair.
fn answer_text(body: &Value) -> Option<String> {
    body.pointer("/result/content/0/text")
        .and_then(Value::as_str)
        .map(str::to_owned)
}

/// The guide as the JSON text OP.GG returns, or `null` when it has none.
#[tauri::command]
pub async fn opgg_matchup(
    champion: String,
    opponent: String,
    position: String,
) -> Result<Option<String>, String> {
    let request = matchup_request(&champion, &opponent, &position)
        .ok_or_else(|| "Matchup arguments not allowed".to_owned())?;
    let res = client()
        .post(URL)
        .header("Accept", "application/json, text/event-stream")
        .timeout(TIMEOUT)
        .json(&request)
        .send()
        .await
        .map_err(|e| format!("Could not reach OP.GG: {e}"))?;
    if !res.status().is_success() {
        return Err(format!("OP.GG returned {}", res.status()));
    }
    let body = res
        .bytes()
        .await
        .map_err(|e| format!("Could not read OP.GG answer: {e}"))?;
    if body.len() > MAX_BYTES {
        return Err("OP.GG answer too large".to_owned());
    }
    let body: Value =
        serde_json::from_slice(&body).map_err(|e| format!("Unexpected OP.GG answer: {e}"))?;
    Ok(answer_text(&body))
}

const ARAM_URL: &str = "https://lol-api-champion.op.gg/api/global/champions/aram";

/// The ARAM champion list, or one champion's build on one patch. None when
/// the arguments are not allowed.
pub fn aram_url(champion: Option<u32>, patch: Option<&str>) -> Option<String> {
    match (champion, patch) {
        (None, None) => Some(ARAM_URL.to_owned()),
        (Some(id), Some(patch)) if (1..100_000).contains(&id) && is_patch(patch) => {
            Some(format!("{ARAM_URL}/{id}/none?version={patch}"))
        }
        _ => None,
    }
}

async fn get_json(url: &str) -> Result<Value, String> {
    let res = client()
        .get(url)
        .timeout(TIMEOUT)
        .send()
        .await
        .map_err(|e| format!("Could not reach OP.GG: {e}"))?;
    if !res.status().is_success() {
        return Err(format!("OP.GG returned {}", res.status()));
    }
    let body = res
        .bytes()
        .await
        .map_err(|e| format!("Could not read OP.GG answer: {e}"))?;
    if body.len() > MAX_BYTES {
        return Err("OP.GG answer too large".to_owned());
    }
    serde_json::from_slice(&body).map_err(|e| format!("Unexpected OP.GG answer: {e}"))
}

/// Plain ARAM statistics as OP.GG returns them.
#[tauri::command]
pub async fn opgg_aram(champion: Option<u32>, patch: Option<String>) -> Result<Value, String> {
    let url = aram_url(champion, patch.as_deref())
        .ok_or_else(|| "ARAM arguments not allowed".to_owned())?;
    get_json(&url).await
}

/// The patches OP.GG has ARAM statistics for, newest first.
#[tauri::command]
pub async fn opgg_aram_patches() -> Result<Value, String> {
    get_json(&format!("{ARAM_URL}/versions")).await
}

#[cfg(test)]
mod tests {
    use super::{answer_text, aram_url, matchup_request};
    use serde_json::json;

    #[test]
    fn builds_a_request_for_allowed_arguments() {
        let request = matchup_request("JINX", "MISS_FORTUNE", "adc").unwrap();
        assert_eq!(request["params"]["name"], "lol_get_lane_matchup_guide");
        assert_eq!(
            request["params"]["arguments"],
            json!({
                "my_champion": "JINX",
                "opponent_champion": "MISS_FORTUNE",
                "position": "adc",
                "lang": "en_US",
            })
        );
    }

    #[test]
    fn rejects_other_arguments() {
        assert!(matchup_request("", "JINX", "adc").is_none());
        assert!(matchup_request("Jinx", "DRAVEN", "adc").is_none());
        assert!(matchup_request("JINX", "MISS FORTUNE", "adc").is_none());
        assert!(matchup_request("JINX", "MISS__FORTUNE", "adc").is_none());
        assert!(matchup_request("JINX", "DRAVEN", "bottom").is_none());
    }

    #[test]
    fn builds_aram_urls_for_allowed_arguments() {
        let base = "https://lol-api-champion.op.gg/api/global/champions/aram";
        assert_eq!(aram_url(None, None).as_deref(), Some(base));
        assert_eq!(
            aram_url(Some(222), Some("16.23")),
            Some(format!("{base}/222/none?version=16.23"))
        );
        assert!(aram_url(Some(222), None).is_none());
        assert!(aram_url(None, Some("16.23")).is_none());
        assert!(aram_url(Some(0), Some("16.23")).is_none());
        assert!(aram_url(Some(222), Some("16.23&x=1")).is_none());
    }

    #[test]
    fn reads_the_text_answer() {
        let body = json!({"result": {"content": [{"type": "text", "text": "{}"}]}});
        assert_eq!(answer_text(&body).as_deref(), Some("{}"));
        let error = json!({"error": {"code": -32600, "message": "Invalid"}});
        assert_eq!(answer_text(&error), None);
    }
}
