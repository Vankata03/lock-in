//! Riot's web API with the Player's own personal key: who is in the running
//! game and their season wins and losses. See docs/adr/0008-riot-api-key.md.
//!
//! The key stays in the app data folder. No command returns it, no error
//! contains it, and it is sent only to `*.api.riotgames.com`. Riot's player
//! ids are used for the lookup here and are not passed to the frontend.

use std::{path::PathBuf, sync::OnceLock, time::Duration};

use futures_util::future::join_all;
use reqwest::{header::HeaderValue, Client, StatusCode, Url};
use serde::Serialize;
use serde_json::{json, Map, Value};
use tauri::{async_runtime::Mutex, AppHandle, Manager};

const KEY_FILE: &str = "riot-api-key";
const TIMEOUT: Duration = Duration::from_secs(10);
/// account-v1 answers for every player on each of its hosts.
const ACCOUNT_HOST: &str = "europe";
const REJECTED: &str = "Riot rejected the key";
const MAX_PLAYERS: usize = 10;

#[derive(Clone)]
struct Account {
    riot_id: (String, String),
    /// Riot encrypts ids per key, so a new key makes this one useless.
    key: String,
    puuid: String,
    platform: String,
}

#[derive(Default)]
pub struct RiotState {
    account: Mutex<Option<Account>>,
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LivePlayer {
    champion_id: i64,
    team_id: i64,
    is_me: bool,
    /// Riot gives no id for a player who hides their identity.
    hidden: bool,
    /// Shaped like the League client's ranked stats; null without an answer.
    ranked: Option<Value>,
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct LiveGame {
    game_id: i64,
    players: Vec<LivePlayer>,
}

/// Its own client: the shared one accepts invalid certificates for the local
/// League client. No redirects, so the key never follows one elsewhere.
fn client() -> &'static Client {
    static CLIENT: OnceLock<Client> = OnceLock::new();
    CLIENT.get_or_init(|| {
        Client::builder()
            .timeout(TIMEOUT)
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .expect("Could not build client")
    })
}

fn is_key(key: &str) -> bool {
    key.strip_prefix("RGAPI-").is_some_and(|rest| {
        rest.len() == 36 && rest.chars().all(|c| c.is_ascii_hexdigit() || c == '-')
    })
}

/// A host name part such as `eun1`, as Riot returned it.
fn is_host(host: &str) -> bool {
    (2..=8).contains(&host.len()) && host.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit())
}

/// Each segment is escaped, so none can change the path.
fn url(host: &str, segments: &[&str]) -> Option<Url> {
    if !is_host(host) {
        return None;
    }
    let mut url = Url::parse(&format!("https://{host}.api.riotgames.com/")).ok()?;
    url.path_segments_mut().ok()?.extend(segments);
    Some(url)
}

/// `None` for 404: no such player, or not in a game.
async fn get(key: &str, host: &str, segments: &[&str]) -> Result<Option<Value>, String> {
    let url = url(host, segments).ok_or("Bad Riot API address")?;
    let mut token = HeaderValue::from_str(key).map_err(|_| REJECTED)?;
    token.set_sensitive(true);
    let res = client()
        .get(url)
        .header("X-Riot-Token", token)
        .send()
        .await
        // The address holds a player id, so it stays out of the message.
        .map_err(|e| format!("Could not reach Riot: {}", e.without_url()))?;
    match res.status() {
        StatusCode::NOT_FOUND => Ok(None),
        StatusCode::UNAUTHORIZED | StatusCode::FORBIDDEN => Err(REJECTED.to_owned()),
        status if !status.is_success() => Err(format!("Riot answered {status}")),
        _ => res
            .json()
            .await
            .map(Some)
            .map_err(|e| format!("Unreadable answer from Riot: {}", e.without_url())),
    }
}

/// League entries in the shape of the League client's ranked stats.
fn ranked_stats(entries: &Value) -> Option<Value> {
    let mut queues = Map::new();
    for e in entries.as_array()? {
        let (Some(queue), Some(tier)) = (e["queueType"].as_str(), e["tier"].as_str()) else {
            continue;
        };
        // Riot says "I" for the tiers that have no divisions.
        let apex = matches!(tier, "MASTER" | "GRANDMASTER" | "CHALLENGER");
        queues.insert(
            queue.to_owned(),
            json!({
                "tier": tier,
                "division": if apex { &Value::Null } else { &e["rank"] },
                "leaguePoints": e["leaguePoints"],
                "wins": e["wins"],
                "losses": e["losses"],
            }),
        );
    }
    Some(json!({ "queueMap": queues }))
}

/// The id of one participant; None when Riot hides the player.
fn puuid_of(participant: &Value) -> Option<&str> {
    participant["puuid"].as_str().filter(|p| !p.is_empty())
}

async fn own_account(
    state: &RiotState,
    key: &str,
    riot_id: (String, String),
) -> Result<Account, String> {
    let mut cached = state.account.lock().await;
    if let Some(a) = cached.as_ref() {
        if a.riot_id == riot_id && a.key == key {
            return Ok(a.clone());
        }
    }
    let path = ["riot", "account", "v1", "accounts", "by-riot-id", &riot_id.0, &riot_id.1];
    let account = get(key, ACCOUNT_HOST, &path).await?;
    let puuid = account
        .as_ref()
        .and_then(puuid_of)
        .ok_or("Riot does not know this account")?
        .to_owned();
    let path = ["riot", "account", "v1", "region", "by-game", "lol", "by-puuid", &puuid];
    let region = get(key, ACCOUNT_HOST, &path).await?;
    let platform = region
        .as_ref()
        .and_then(|r| r["region"].as_str())
        .ok_or("Riot does not know this account's server")?
        .to_lowercase();
    let account = Account {
        riot_id,
        key: key.to_owned(),
        puuid,
        platform,
    };
    Ok(cached.insert(account).clone())
}

async fn live_game(
    state: &RiotState,
    key: &str,
    riot_id: (String, String),
    game_id: i64,
) -> Result<Option<LiveGame>, String> {
    let me = own_account(state, key, riot_id).await?;
    let path = ["lol", "spectator", "v5", "active-games", "by-summoner", &me.puuid];
    let Some(game) = get(key, &me.platform, &path).await? else {
        return Ok(None);
    };
    // Right after a game Riot can still answer with the one before.
    if game["gameId"].as_i64() != Some(game_id) {
        return Ok(None);
    }
    let participants = game["participants"].as_array().ok_or("No players in Riot's answer")?;
    if participants.len() > MAX_PLAYERS {
        return Err("Too many players for the board".to_owned());
    }
    let players = join_all(participants.iter().map(|p| async {
        let puuid = puuid_of(p);
        let ranked = match puuid {
            Some(id) => {
                let path = ["lol", "league", "v4", "entries", "by-puuid", id];
                let entries = get(key, &me.platform, &path).await.ok().flatten();
                entries.as_ref().and_then(ranked_stats)
            }
            None => None,
        };
        LivePlayer {
            champion_id: p["championId"].as_i64().unwrap_or(0),
            team_id: p["teamId"].as_i64().unwrap_or(0),
            is_me: puuid == Some(me.puuid.as_str()),
            hidden: puuid.is_none(),
            ranked,
        }
    }))
    .await;
    Ok(Some(LiveGame { game_id, players }))
}

fn key_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("No app data dir: {e}"))?;
    std::fs::create_dir_all(&dir).map_err(|e| format!("Could not create app data dir: {e}"))?;
    Ok(dir.join(KEY_FILE))
}

fn read_key(app: &AppHandle) -> Option<String> {
    let key = std::fs::read_to_string(key_path(app).ok()?).ok()?;
    Some(key.trim().to_owned()).filter(|k| is_key(k))
}

#[tauri::command]
pub fn riot_key_saved(app: AppHandle) -> bool {
    read_key(&app).is_some()
}

/// Asks Riot whether the key works before it is saved.
#[tauri::command]
pub async fn riot_key_save(app: AppHandle, key: String) -> Result<(), String> {
    let key = key.trim();
    if !is_key(key) {
        return Err("A Riot key starts with RGAPI- and is 42 characters long".to_owned());
    }
    get(key, "euw1", &["lol", "status", "v4", "platform-data"]).await?;
    std::fs::write(key_path(&app)?, key).map_err(|e| format!("Could not save the key: {e}"))
}

#[tauri::command]
pub fn riot_key_remove(app: AppHandle) -> Result<(), String> {
    match std::fs::remove_file(key_path(&app)?) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => {
            Err(format!("Could not remove the key: {e}"))
        }
        _ => Ok(()),
    }
}

/// The game with `game_id`, or null while Riot does not list it.
#[tauri::command]
pub async fn riot_live_game(
    app: AppHandle,
    state: tauri::State<'_, RiotState>,
    game_name: String,
    tag_line: String,
    game_id: i64,
) -> Result<Option<LiveGame>, String> {
    let key = read_key(&app).ok_or("No Riot key")?;
    live_game(&state, &key, (game_name, tag_line), game_id).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn checks_the_key_format() {
        assert!(is_key("RGAPI-00000000-0000-0000-0000-000000000000"));
        assert!(!is_key("RGAPI-0000"));
        assert!(!is_key("RGAPI-00000000-0000-0000-0000-00000000000\n"));
        assert!(!is_key(""));
    }

    #[test]
    fn keeps_the_key_on_riots_hosts() {
        assert!(url("evil.com/", &["a"]).is_none());
        assert!(url("evil.com#", &["a"]).is_none());
        let odd = url("europe", &["by-riot-id", "a/../b ?#", "EUNE"]).unwrap();
        assert_eq!(odd.host_str(), Some("europe.api.riotgames.com"));
        assert_eq!(odd.path(), "/by-riot-id/a%2F..%2Fb%20%3F%23/EUNE");
        assert_eq!(odd.query(), None);
    }

    #[test]
    fn shapes_entries_like_the_client() {
        let entries = json!([
            { "queueType": "RANKED_SOLO_5x5", "tier": "GOLD", "rank": "II",
              "leaguePoints": 40, "wins": 49, "losses": 51, "puuid": "secret" },
            { "queueType": "RANKED_FLEX_SR", "tier": "MASTER", "rank": "I",
              "leaguePoints": 5, "wins": 9, "losses": 1 }
        ]);
        let stats = ranked_stats(&entries).unwrap();
        assert_eq!(stats["queueMap"]["RANKED_SOLO_5x5"]["division"], "II");
        assert_eq!(stats["queueMap"]["RANKED_SOLO_5x5"]["losses"], 51);
        assert!(stats["queueMap"]["RANKED_FLEX_SR"]["division"].is_null());
        assert!(!stats.to_string().contains("secret"));
        assert_eq!(ranked_stats(&json!([])).unwrap(), json!({ "queueMap": {} }));
        assert!(ranked_stats(&json!({})).is_none());
    }

    #[test]
    fn a_player_without_id_is_hidden() {
        assert_eq!(puuid_of(&json!({ "puuid": null })), None);
        assert_eq!(puuid_of(&json!({ "puuid": "" })), None);
        assert_eq!(puuid_of(&json!({ "championId": 1 })), None);
        assert_eq!(puuid_of(&json!({ "puuid": "x" })), Some("x"));
    }

    /// `RIOT_KEY_FILE=<file> cargo test -- --ignored riot_api`; prints counts only.
    #[test]
    #[ignore = "needs a key and asks Riot"]
    fn reads_a_live_game() {
        let file = std::env::var("RIOT_KEY_FILE").expect("RIOT_KEY_FILE");
        let key = std::fs::read_to_string(file).unwrap().trim().to_owned();
        tauri::async_runtime::block_on(async {
            let path = ["lol", "league", "v4", "challengerleagues", "by-queue", "RANKED_SOLO_5x5"];
            let league = get(&key, "euw1", &path).await.unwrap().unwrap();
            for entry in league["entries"].as_array().unwrap().iter().take(40) {
                let puuid = puuid_of(entry).unwrap();
                let path = ["lol", "spectator", "v5", "active-games", "by-summoner", puuid];
                let Some(game) = get(&key, "euw1", &path).await.unwrap() else {
                    continue;
                };
                let path = ["riot", "account", "v1", "accounts", "by-puuid", puuid];
                let account = get(&key, ACCOUNT_HOST, &path).await.unwrap().unwrap();
                let riot_id = (
                    account["gameName"].as_str().unwrap().to_owned(),
                    account["tagLine"].as_str().unwrap().to_owned(),
                );
                let state = RiotState::default();
                let id = game["gameId"].as_i64().unwrap();
                let live = live_game(&state, &key, riot_id.clone(), id).await.unwrap().unwrap();
                let count = |f: fn(&LivePlayer) -> bool| live.players.iter().filter(|p| f(p)).count();
                println!(
                    "players {}, me {}, hidden {}, ranked {}, with losses {}",
                    live.players.len(),
                    count(|p| p.is_me),
                    count(|p| p.hidden),
                    count(|p| p.ranked.is_some()),
                    count(|p| p.ranked.as_ref().is_some_and(|r| r.to_string().contains("losses"))),
                );
                assert_eq!(count(|p| p.is_me), 1);
                assert!(live_game(&state, &key, riot_id, id + 1).await.unwrap().is_none());
                return;
            }
            panic!("nobody in a game");
        });
    }
}
