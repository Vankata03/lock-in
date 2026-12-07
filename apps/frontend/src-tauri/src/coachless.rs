//! Coachless (coachless.gg) access: login capture, token storage and refresh,
//! and a narrow proxy for the stats endpoints.
//!
//! Coachless has no public API. We use the same endpoints its website uses,
//! for personal use only, with low request volume (see docs/adr/0001).

use base64::Engine;
use reqwest::{Client, Method, StatusCode};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::path::PathBuf;
use tauri::async_runtime::Mutex;
use tauri::{AppHandle, Emitter, Manager, Url, WebviewUrl, WebviewWindowBuilder};

const API_BASE: &str = "https://api.coachless.gg";
const LOGIN_URL: &str = "https://coachless.gg/login-area/login";
const LOGIN_WINDOW: &str = "coachless-login";
const CAPTURE_HOST: &str = "wpa-helper.invalid";
const TOKEN_FILE: &str = "coachless-auth.json";
const AUTH_CHANGED_EVENT: &str = "coachless-auth-changed";

/// Refresh the access token when it expires within this many seconds.
const EXPIRY_SKEW_SECS: i64 = 60;

/// Only these API prefixes may be proxied. Keeps the command from becoming a
/// general-purpose authenticated request tool.
const ALLOWED_PREFIXES: [&str; 2] = ["/api/ChampionWinprob/", "/api/Rune/"];

/// Runs in every page of the login window. Watches the site's own auth
/// requests and hands the token pair to Rust by navigating to a capture URL,
/// which `on_navigation` intercepts and cancels (it never reaches the network).
const CAPTURE_SCRIPT: &str = r#"
(function () {
    if (window.__wpaCoachlessHook) return;
    window.__wpaCoachlessHook = true;
    var isAuth = function (u) { return /\/api\/Auth\/(login|refresh)/i.test(String(u || "")); };
    var hand = function (d) {
        try {
            if (d && d.accessToken && d.refreshToken) {
                var p = JSON.stringify({ accessToken: d.accessToken, refreshToken: d.refreshToken });
                window.location.href = "https://wpa-helper.invalid/coachless-auth?d=" + encodeURIComponent(p);
            }
        } catch (e) {}
    };
    var origFetch = window.fetch;
    window.fetch = function (input) {
        var url = typeof input === "string" ? input : (input && input.url);
        return origFetch.apply(this, arguments).then(function (r) {
            if (isAuth(url)) { r.clone().json().then(hand).catch(function () {}); }
            return r;
        });
    };
    var origOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (m, u) {
        this.__wpaUrl = u;
        return origOpen.apply(this, arguments);
    };
    var origSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.send = function () {
        var xhr = this;
        if (isAuth(xhr.__wpaUrl)) {
            xhr.addEventListener("load", function () {
                try { hand(typeof xhr.response === "string" ? JSON.parse(xhr.response) : xhr.response); } catch (e) {}
            });
        }
        return origSend.apply(this, arguments);
    };
})();
"#;

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct TokenPair {
    access_token: String,
    refresh_token: String,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct CoachlessStatus {
    logged_in: bool,
    /// From the token's `Subscribed` claim. Free accounts only get the previous patch.
    subscribed: bool,
    /// Access token expiry, unix seconds.
    expires_at: Option<i64>,
}

pub struct CoachlessState {
    client: Client,
    tokens: Mutex<Option<TokenPair>>,
}

impl CoachlessState {
    pub fn new() -> Self {
        Self {
            client: Client::builder()
                .build()
                .expect("Could not build Coachless client"),
            tokens: Mutex::new(None),
        }
    }
}

fn token_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("No app data dir: {e}"))?;
    std::fs::create_dir_all(&dir).map_err(|e| format!("Could not create app data dir: {e}"))?;
    Ok(dir.join(TOKEN_FILE))
}

fn read_tokens(app: &AppHandle) -> Option<TokenPair> {
    let path = token_path(app).ok()?;
    let raw = std::fs::read_to_string(path).ok()?;
    serde_json::from_str(&raw).ok()
}

fn write_tokens(app: &AppHandle, tokens: Option<&TokenPair>) -> Result<(), String> {
    let path = token_path(app)?;
    match tokens {
        Some(t) => {
            let raw = serde_json::to_string(t).map_err(|e| e.to_string())?;
            std::fs::write(path, raw).map_err(|e| format!("Could not save Coachless tokens: {e}"))
        }
        None => {
            if path.exists() {
                std::fs::remove_file(path).map_err(|e| e.to_string())?;
            }
            Ok(())
        }
    }
}

/// Decodes the JWT payload without verifying it. We only read our own token's
/// expiry and plan; the server is what enforces them.
fn jwt_claims(token: &str) -> Option<Value> {
    let payload = token.split('.').nth(1)?;
    let bytes = base64::engine::general_purpose::URL_SAFE_NO_PAD
        .decode(payload.trim_end_matches('='))
        .ok()?;
    serde_json::from_slice(&bytes).ok()
}

fn claim_exp(token: &str) -> Option<i64> {
    jwt_claims(token)?.get("exp")?.as_i64()
}

fn claim_subscribed(token: &str) -> bool {
    let claims = match jwt_claims(token) {
        Some(c) => c,
        None => return false,
    };
    // Claim casing is not documented; accept both and string or bool values.
    let v = claims.get("Subscribed").or_else(|| claims.get("subscribed"));
    match v {
        Some(Value::Bool(b)) => *b,
        Some(Value::String(s)) => s.eq_ignore_ascii_case("true"),
        _ => false,
    }
}

fn now_secs() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

fn status_of(tokens: Option<&TokenPair>) -> CoachlessStatus {
    match tokens {
        Some(t) => CoachlessStatus {
            logged_in: true,
            subscribed: claim_subscribed(&t.access_token),
            expires_at: claim_exp(&t.access_token),
        },
        None => CoachlessStatus {
            logged_in: false,
            subscribed: false,
            expires_at: None,
        },
    }
}

async fn refresh(state: &CoachlessState, refresh_token: &str) -> Result<TokenPair, String> {
    let res = state
        .client
        .post(format!("{API_BASE}/api/Auth/refresh"))
        .json(&serde_json::json!({ "refreshToken": refresh_token }))
        .send()
        .await
        .map_err(|e| format!("Coachless refresh failed: {e}"))?;
    if !res.status().is_success() {
        return Err(format!("Coachless refresh returned {}", res.status()));
    }
    let pair: TokenPair = res
        .json()
        .await
        .map_err(|e| format!("Coachless refresh response unreadable: {e}"))?;
    if pair.access_token.trim().is_empty() || pair.refresh_token.trim().is_empty() {
        return Err("Coachless refresh response is missing tokens".into());
    }
    Ok(pair)
}

/// Returns a usable access token, refreshing and persisting it when needed.
async fn access_token(app: &AppHandle, state: &CoachlessState, force: bool) -> Result<String, String> {
    let mut guard = state.tokens.lock().await;
    if guard.is_none() {
        *guard = read_tokens(app);
    }
    let current = guard.clone().ok_or("Not logged in to Coachless")?;
    let expiring = claim_exp(&current.access_token)
        .map(|exp| exp - EXPIRY_SKEW_SECS <= now_secs())
        .unwrap_or(false);
    if !force && !expiring {
        return Ok(current.access_token);
    }
    match refresh(state, &current.refresh_token).await {
        Ok(pair) => {
            write_tokens(app, Some(&pair))?;
            let token = pair.access_token.clone();
            *guard = Some(pair);
            let _ = app.emit(AUTH_CHANGED_EVENT, status_of(guard.as_ref()));
            Ok(token)
        }
        Err(e) => {
            // A dead refresh token means the user must log in again.
            *guard = None;
            write_tokens(app, None)?;
            let _ = app.emit(AUTH_CHANGED_EVENT, status_of(None));
            Err(e)
        }
    }
}

async fn send(
    state: &CoachlessState,
    method: &Method,
    path: &str,
    token: &str,
    body: &Option<Value>,
) -> Result<reqwest::Response, String> {
    let mut req = state
        .client
        .request(method.clone(), format!("{API_BASE}{path}"))
        .bearer_auth(token)
        .header("Accept", "application/json, text/plain, */*");
    if let Some(b) = body {
        req = req.json(b);
    }
    req.send()
        .await
        .map_err(|e| format!("Coachless request failed: {e}"))
}

#[tauri::command]
pub async fn coachless_status(
    app: AppHandle,
    state: tauri::State<'_, CoachlessState>,
) -> Result<CoachlessStatus, String> {
    let mut guard = state.tokens.lock().await;
    if guard.is_none() {
        *guard = read_tokens(&app);
    }
    Ok(status_of(guard.as_ref()))
}

#[tauri::command]
pub async fn coachless_logout(
    app: AppHandle,
    state: tauri::State<'_, CoachlessState>,
) -> Result<(), String> {
    *state.tokens.lock().await = None;
    write_tokens(&app, None)?;
    let _ = app.emit(AUTH_CHANGED_EVENT, status_of(None));
    Ok(())
}

/// Opens coachless.gg's login page in its own window. When the site logs in,
/// the tokens are captured, saved, and the window closes itself.
#[tauri::command]
pub async fn coachless_login(app: AppHandle) -> Result<(), String> {
    if let Some(existing) = app.get_webview_window(LOGIN_WINDOW) {
        let _ = existing.set_focus();
        return Ok(());
    }
    let url: Url = LOGIN_URL.parse().map_err(|e| format!("{e}"))?;
    let handle = app.clone();
    WebviewWindowBuilder::new(&app, LOGIN_WINDOW, WebviewUrl::External(url))
        .title("Log in to Coachless")
        .inner_size(520.0, 760.0)
        .initialization_script(CAPTURE_SCRIPT)
        .on_navigation(move |url| {
            if url.host_str() != Some(CAPTURE_HOST) {
                return true;
            }
            let payload = url
                .query_pairs()
                .find(|(k, _)| k == "d")
                .map(|(_, v)| v.into_owned());
            let handle = handle.clone();
            tauri::async_runtime::spawn(async move {
                let pair = payload.and_then(|p| serde_json::from_str::<TokenPair>(&p).ok());
                if let Some(pair) = pair {
                    let state = handle.state::<CoachlessState>();
                    if write_tokens(&handle, Some(&pair)).is_ok() {
                        let status = status_of(Some(&pair));
                        *state.tokens.lock().await = Some(pair);
                        let _ = handle.emit(AUTH_CHANGED_EVENT, status);
                    }
                }
                if let Some(w) = handle.get_webview_window(LOGIN_WINDOW) {
                    let _ = w.close();
                }
            });
            false
        })
        .build()
        .map_err(|e| format!("Could not open Coachless login: {e}"))?;
    Ok(())
}

/// Authenticated request to an allowed Coachless stats endpoint.
/// `body` present means POST, absent means GET.
#[tauri::command]
pub async fn coachless_request(
    app: AppHandle,
    state: tauri::State<'_, CoachlessState>,
    path: String,
    body: Option<Value>,
) -> Result<Value, String> {
    if !ALLOWED_PREFIXES.iter().any(|p| path.starts_with(p)) || path.contains("..") {
        return Err(format!("Path not allowed: {path}"));
    }
    let method = if body.is_some() { Method::POST } else { Method::GET };

    let token = access_token(&app, &state, false).await?;
    let mut res = send(&state, &method, &path, &token, &body).await?;
    if res.status() == StatusCode::UNAUTHORIZED {
        let token = access_token(&app, &state, true).await?;
        res = send(&state, &method, &path, &token, &body).await?;
    }

    let status = res.status();
    let text = res
        .text()
        .await
        .map_err(|e| format!("Could not read Coachless response: {e}"))?;
    if !status.is_success() {
        let snippet: String = text.chars().take(300).collect();
        return Err(format!("Coachless returned {status}: {snippet}"));
    }
    serde_json::from_str(&text).map_err(|e| format!("Coachless response is not JSON: {e}"))
}
