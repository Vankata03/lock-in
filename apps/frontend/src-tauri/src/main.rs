#![cfg_attr(
    all(not(debug_assertions), target_os = "windows"),
    windows_subsystem = "windows"
)]
#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

mod augment_ocr;
mod benchmarks;
mod coachless;
mod lcu_read;
mod lcu_record;
mod lcu_ws;
mod live_client;
mod local_store;
mod mayhem;
mod opgg;
mod overlay;
mod riot_api;
mod scoreboard;
#[cfg(target_os = "windows")]
mod screen;

use reqwest::Client;
use serde::Serialize;
use serde_json::Value;
use tauri::async_runtime::Mutex;

struct AppState {
    lcu_data: Mutex<Option<LcuData>>,
    client: Client,
}

#[derive(Serialize, Debug, Clone)]
struct LcuData {
    port: u16,
    password: String,
    username: String,
}

fn get_league_lcu_data() -> Result<LcuData, String> {
    #[cfg(not(target_os = "windows"))]
    let output = std::process::Command::new("sh")
        .arg("-lc")
        .arg("ps axww -o args | grep -F 'LeagueClientUx ' | grep -v grep | head -n 1")
        .output()
        .map_err(|_| "Could not run command")?;

    #[cfg(target_os = "windows")]
    let output = {
        match std::process::Command::new("powershell")
            .arg("/C")
            .arg("Get-CimInstance -Query \"SELECT * from Win32_Process WHERE name LIKE 'LeagueClientUx.exe'\" | Select-Object -ExpandProperty CommandLine")
            .creation_flags(0x08000000) // CREATE_NO_WINDOW
            .output()
        {
            Ok(output) => Ok(output),
            Err(_) => {
                std::process::Command::new("C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell")
                    .arg("/C")
                    .arg("Get-CimInstance -Query \"SELECT * from Win32_Process WHERE name LIKE 'LeagueClientUx.exe'\" | Select-Object -ExpandProperty CommandLine")
                    .creation_flags(0x08000000) // CREATE_NO_WINDOW
                    .output()
            }
        }
    }
    .map_err(|e| "Could not run command:".to_owned() + &e.to_string())?;

    let output_str = String::from_utf8_lossy(&output.stdout);

    let port_regex = "--app-port=([0-9]+)";
    let password_regex = "--remoting-auth-token=([a-zA-Z0-9_-]+)";

    let port: u16 = regex::Regex::new(port_regex)
        .expect("Could not create port regex")
        .captures(&output_str)
        .ok_or_else(|| {
            "Could not find process, powershell output: \"".to_owned() + &output_str + "\""
        })?
        .get(1)
        .ok_or_else(|| "Could not find port")?
        .as_str()
        .parse()
        .map_err(|_| "Could not parse port")?;

    let password = regex::Regex::new(password_regex)
        .expect("Could not create password regex")
        .captures(&output_str)
        .ok_or_else(|| "Could not find password")?
        .get(1)
        .ok_or_else(|| "Could not find password")?
        .as_str()
        .to_owned();

    Ok(LcuData {
        port,
        password,
        username: "riot".to_owned(),
    })
}

async fn get_lcu_response(
    state: &tauri::State<'_, AppState>,
    path: &str,
) -> Result<serde_json::Value, String> {
    // The lock covers only the credentials, not the request: a slow match
    // history call must not hold up champion select.
    let lcu_data = {
        let mut cached = state.lcu_data.lock().await;
        match cached.as_ref() {
            Some(data) => data.clone(),
            None => {
                let data =
                    get_league_lcu_data().map_err(|e| "Could not get lcu data: ".to_owned() + &e)?;
                cached.insert(data).clone()
            }
        }
    };

    let res = state
        .client
        .get(format!("https://127.0.0.1:{}/{}", lcu_data.port, path))
        .basic_auth(&lcu_data.username, Some(&lcu_data.password))
        .send()
        .await;

    let res = match res {
        Ok(res) => res,
        Err(e) => {
            *state.lcu_data.lock().await = None;
            return Err("Could not get response: ".to_owned() + &e.to_string());
        }
    };

    let status = res.status();
    let body = res
        .text()
        .await
        .map_err(|e| format!("Could not read response body: {e}"))?;

    // 404: endpoint not found
    // 403: champ-select endpoints can be forbidden when not currently in champion select
    let is_champ_select_endpoint = path.starts_with("lol-champ-select/");

    if status == reqwest::StatusCode::NOT_FOUND
        || (is_champ_select_endpoint && status == reqwest::StatusCode::FORBIDDEN)
    {
        return Ok(serde_json::Value::Null);
    }

    if status == reqwest::StatusCode::UNAUTHORIZED {
        *state.lcu_data.lock().await = None;
        return Err("Unauthorized".to_owned());
    }

    if !status.is_success() {
        return Err(format!("LCU returned {status}: {body}"));
    }

    let json = serde_json::from_str(&body).map_err(|e| {
        format!(
            "Could not parse json: {e}; body={}",
            body.chars().take(300).collect::<String>()
        )
    })?;

    Ok(json)
}

/// Paths the frontend may write to. Kept narrow on purpose: spells, item sets, rune pages.
const LCU_WRITE_PREFIXES: [&str; 3] = [
    "lol-champ-select/v1/session/my-selection",
    "lol-item-sets/v1/item-sets/",
    "lol-perks/v1/pages",
];

/// Generic LCU request for the allowed write paths (and GETs on them).
#[tauri::command]
async fn lcu_request(
    state: tauri::State<'_, AppState>,
    method: String,
    path: String,
    body: Option<Value>,
) -> Result<Value, String> {
    if !LCU_WRITE_PREFIXES.iter().any(|p| path.starts_with(p)) || path.contains("..") {
        return Err(format!("LCU path not allowed: {path}"));
    }
    let method = reqwest::Method::from_bytes(method.to_uppercase().as_bytes())
        .map_err(|_| format!("Bad method {method}"))?;

    let mut lcu_data_mutex = state.lcu_data.lock().await;
    if lcu_data_mutex.is_none() {
        let new_lcu_data =
            get_league_lcu_data().map_err(|e| "Could not get lcu data: ".to_owned() + &e)?;
        *lcu_data_mutex = Some(new_lcu_data);
    }
    let lcu_data = lcu_data_mutex.as_ref().unwrap();

    let mut req = state
        .client
        .request(method, format!("https://127.0.0.1:{}/{}", lcu_data.port, path))
        .basic_auth(&lcu_data.username, Some(&lcu_data.password));
    if let Some(b) = &body {
        req = req.json(b);
    }
    let res = match req.send().await {
        Ok(res) => res,
        Err(e) => {
            *lcu_data_mutex = None;
            return Err(format!("Could not reach League client: {e}"));
        }
    };
    let status = res.status();
    let text = res.text().await.unwrap_or_default();
    if !status.is_success() {
        let snippet: String = text.chars().take(300).collect();
        return Err(format!("League client returned {status}: {snippet}"));
    }
    if text.trim().is_empty() {
        return Ok(Value::Null);
    }
    serde_json::from_str(&text).map_err(|e| format!("League client response is not JSON: {e}"))
}

/// "None", "Lobby", "Matchmaking", "ChampSelect", "InProgress", "EndOfGame", ...
#[tauri::command]
async fn get_gameflow_phase(state: tauri::State<'_, AppState>) -> Result<Value, String> {
    get_lcu_response(&state, "lol-gameflow/v1/gameflow-phase").await
}

#[tauri::command]
async fn get_champ_select_session(
    state: tauri::State<'_, AppState>,
) -> Result<serde_json::Value, String> {
    get_lcu_response(&state, "lol-champ-select/v1/session").await
}

#[tauri::command]
async fn get_current_summoner(state: tauri::State<'_, AppState>) -> Result<Value, String> {
    get_lcu_response(&state, "lol-summoner/v1/current-summoner").await
}

#[tauri::command]
async fn get_grid_champions(state: tauri::State<'_, AppState>) -> Result<Value, String> {
    get_lcu_response(&state, "lol-champ-select/v1/all-grid-champions").await
}

#[tauri::command]
async fn get_pickable_champion_ids(state: tauri::State<'_, AppState>) -> Result<Value, String> {
    get_lcu_response(&state, "lol-champ-select/v1/pickable-champion-ids").await
}

fn main() {
    let client = Client::builder()
        .danger_accept_invalid_certs(true)
        .build()
        .expect("Could not build client");

    let state = AppState {
        lcu_data: Mutex::new(None),
        client,
    };

    tauri::Builder::default()
        .plugin(
            tauri_plugin_window_state::Builder::new()
                .with_denylist(&[overlay::OVERLAY_LABEL])
                .build(),
        )
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(state)
        .manage(coachless::CoachlessState::new())
        .manage(lcu_ws::LcuWsState::default())
        .manage(overlay::OverlayState::default())
        .manage(riot_api::RiotState::default())
        .setup(|app| {
            lcu_ws::start(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_champ_select_session,
            get_current_summoner,
            get_grid_champions,
            get_pickable_champion_ids,
            lcu_request,
            get_gameflow_phase,
            coachless::coachless_status,
            coachless::coachless_login,
            coachless::coachless_logout,
            coachless::coachless_request,
            lcu_read::lcu_get,
            live_client::live_client_get,
            local_store::local_store_read,
            local_store::local_store_write,
            local_store::local_store_list,
            lcu_ws::lcu_ws_status,
            benchmarks::benchmark_page,
            opgg::opgg_matchup,
            opgg::opgg_aram,
            opgg::opgg_aram_patches,
            augment_ocr::mayhem_read_titles,
            mayhem::mayhem_latest,
            mayhem::mayhem_table,
            riot_api::riot_key_saved,
            riot_api::riot_key_save,
            riot_api::riot_key_remove,
            riot_api::riot_live_game,
            overlay::overlay_open,
            overlay::overlay_close,
            scoreboard::scoreboard_find,
            overlay::overlay_status,
            overlay::overlay_set_hit_rects,
            overlay::overlay_set_dragging
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
