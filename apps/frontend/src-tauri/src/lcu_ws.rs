//! League client (LCU) WebSocket bridge.
//!
//! A background task connects to `wss://127.0.0.1:{port}/` with the same
//! credentials as the HTTP commands, subscribes to a few WAMP events and
//! forwards each one to the frontend as a Tauri `lcu-event`. It reconnects
//! when the client closes or restarts. The password is never logged.

use base64::Engine;
use futures_util::{SinkExt, StreamExt};
use serde::Serialize;
use serde_json::Value;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};
use tokio_tungstenite::tungstenite::client::IntoClientRequest;
use tokio_tungstenite::tungstenite::http::HeaderValue;
use tokio_tungstenite::tungstenite::Message;
use tokio_tungstenite::Connector;

use crate::{get_league_lcu_data, AppState, LcuData};

pub const LCU_EVENT: &str = "lcu-event";
pub const LCU_WS_STATUS_EVENT: &str = "lcu-ws-status";

/// WAMP events we subscribe to. Each forwards its JSON API updates.
pub const SUBSCRIPTIONS: [&str; 5] = [
    "OnJsonApiEvent_lol-champ-select_v1_session",
    "OnJsonApiEvent_lol-gameflow_v1_gameflow-phase",
    "OnJsonApiEvent_lol-gameflow_v1_session",
    "OnJsonApiEvent_lol-lobby_v2_lobby",
    "OnJsonApiEvent_lol-end-of-game_v1_eog-stats-block",
];

const RECONNECT_DELAY: Duration = Duration::from_secs(2);
/// Slower retry while the League client is not running, so credential
/// discovery (a PowerShell process on Windows) does not run every 2 s.
const CLIENT_MISSING_DELAY: Duration = Duration::from_secs(5);
const CONNECT_TIMEOUT: Duration = Duration::from_secs(5);

/// WAMP opcodes used by the LCU.
const WAMP_SUBSCRIBE: u8 = 5;
const WAMP_EVENT: u64 = 8;

#[derive(Default)]
pub struct LcuWsState {
    connected: AtomicBool,
}

/// Payload of the `lcu-event` Tauri event.
#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct LcuEvent {
    pub uri: String,
    #[serde(rename = "eventType")]
    pub event_type: String,
    pub data: Value,
}

#[derive(Serialize, Clone)]
struct LcuWsStatus {
    connected: bool,
}

/// Parse one WAMP message. Returns the event for `[8, "<topic>", {uri, eventType, data}]`
/// and `None` for anything else (welcome, subscribe acks, malformed text).
pub fn parse_event(text: &str) -> Option<LcuEvent> {
    let value: Value = serde_json::from_str(text).ok()?;
    let arr = value.as_array()?;
    if arr.len() < 3 || arr[0].as_u64()? != WAMP_EVENT {
        return None;
    }
    let payload = arr[2].as_object()?;
    Some(LcuEvent {
        uri: payload.get("uri")?.as_str()?.to_owned(),
        event_type: payload.get("eventType")?.as_str()?.to_owned(),
        data: payload.get("data").cloned().unwrap_or(Value::Null),
    })
}

fn subscribe_message(topic: &str) -> String {
    serde_json::json!([WAMP_SUBSCRIBE, topic]).to_string()
}

/// Whether the bridge currently has an open connection.
#[tauri::command]
pub fn lcu_ws_status(state: tauri::State<'_, LcuWsState>) -> bool {
    state.connected.load(Ordering::SeqCst)
}

/// Start the background task. Call once from `.setup()`.
pub fn start(app: AppHandle) {
    tauri::async_runtime::spawn(run(app));
}

fn set_connected(app: &AppHandle, connected: bool) {
    let state = app.state::<LcuWsState>();
    if state.connected.swap(connected, Ordering::SeqCst) != connected {
        let _ = app.emit(LCU_WS_STATUS_EVENT, LcuWsStatus { connected });
    }
}

async fn run(app: AppHandle) {
    let tls = match tls_config() {
        Ok(tls) => Arc::new(tls),
        Err(_e) => {
            #[cfg(debug_assertions)]
            eprintln!("lcu-ws: could not build TLS config: {_e}");
            return;
        }
    };
    // Outlives reconnects, so a recording survives a dropped connection.
    let mut recorder = crate::lcu_record::Recorder::from_env();
    loop {
        if let Some((port, password)) = credentials(&app).await {
            let _result = listen(&app, port, &password, tls.clone(), &mut recorder).await;
            #[cfg(debug_assertions)]
            if let Err(e) = &_result {
                eprintln!("lcu-ws: disconnected: {e}");
            }
            set_connected(&app, false);
            // The client may have restarted with a new port and password.
            forget_credentials(&app, port, &password).await;
            tokio::time::sleep(RECONNECT_DELAY).await;
        } else {
            tokio::time::sleep(CLIENT_MISSING_DELAY).await;
        }
    }
}

/// Port and password from the shared cache, discovering them when missing.
async fn credentials(app: &AppHandle) -> Option<(u16, String)> {
    let state = app.state::<AppState>();
    {
        let cached = state.lcu_data.lock().await;
        if let Some(data) = cached.as_ref() {
            return Some((data.port, data.password.clone()));
        }
    }
    let found: LcuData = tauri::async_runtime::spawn_blocking(get_league_lcu_data)
        .await
        .ok()?
        .ok()?;
    let result = (found.port, found.password.clone());
    let mut cached = state.lcu_data.lock().await;
    if cached.is_none() {
        *cached = Some(found);
    }
    Some(result)
}

async fn forget_credentials(app: &AppHandle, port: u16, password: &str) {
    let state = app.state::<AppState>();
    let mut cached = state.lcu_data.lock().await;
    if matches!(cached.as_ref(), Some(d) if d.port == port && d.password == password) {
        *cached = None;
    }
}

async fn listen(
    app: &AppHandle,
    port: u16,
    password: &str,
    tls: Arc<rustls::ClientConfig>,
    recorder: &mut Option<crate::lcu_record::Recorder>,
) -> Result<(), String> {
    let mut request = format!("wss://127.0.0.1:{port}/")
        .into_client_request()
        .map_err(|e| format!("bad request: {e}"))?;
    let token = base64::engine::general_purpose::STANDARD.encode(format!("riot:{password}"));
    let auth = HeaderValue::from_str(&format!("Basic {token}"))
        .map_err(|_| "bad auth header".to_owned())?;
    request.headers_mut().insert("Authorization", auth);

    let connect = tokio_tungstenite::connect_async_tls_with_config(
        request,
        None,
        false,
        Some(Connector::Rustls(tls)),
    );
    let (mut ws, _) = tokio::time::timeout(CONNECT_TIMEOUT, connect)
        .await
        .map_err(|_| "connect timed out".to_owned())?
        .map_err(|e| format!("connect failed: {e}"))?;

    for topic in SUBSCRIPTIONS {
        ws.send(Message::text(subscribe_message(topic)))
            .await
            .map_err(|e| format!("subscribe failed: {e}"))?;
    }
    set_connected(app, true);

    while let Some(message) = ws.next().await {
        match message.map_err(|e| format!("read failed: {e}"))? {
            Message::Text(text) => {
                if let Some(event) = parse_event(text.as_str()) {
                    if let Some(recorder) = recorder.as_mut() {
                        recorder.record(&event);
                    }
                    let _ = app.emit(LCU_EVENT, event);
                }
            }
            Message::Close(_) => break,
            _ => {}
        }
    }
    Ok(())
}

/// TLS config that accepts the League client's self-signed certificate.
/// Only used for `127.0.0.1`.
fn tls_config() -> Result<rustls::ClientConfig, rustls::Error> {
    let provider = Arc::new(rustls::crypto::ring::default_provider());
    Ok(
        rustls::ClientConfig::builder_with_provider(provider.clone())
            .with_safe_default_protocol_versions()?
            .dangerous()
            .with_custom_certificate_verifier(Arc::new(AcceptLocalCert(provider)))
            .with_no_client_auth(),
    )
}

#[derive(Debug)]
struct AcceptLocalCert(Arc<rustls::crypto::CryptoProvider>);

impl rustls::client::danger::ServerCertVerifier for AcceptLocalCert {
    fn verify_server_cert(
        &self,
        _end_entity: &rustls::pki_types::CertificateDer<'_>,
        _intermediates: &[rustls::pki_types::CertificateDer<'_>],
        _server_name: &rustls::pki_types::ServerName<'_>,
        _ocsp_response: &[u8],
        _now: rustls::pki_types::UnixTime,
    ) -> Result<rustls::client::danger::ServerCertVerified, rustls::Error> {
        Ok(rustls::client::danger::ServerCertVerified::assertion())
    }

    fn verify_tls12_signature(
        &self,
        message: &[u8],
        cert: &rustls::pki_types::CertificateDer<'_>,
        dss: &rustls::DigitallySignedStruct,
    ) -> Result<rustls::client::danger::HandshakeSignatureValid, rustls::Error> {
        rustls::crypto::verify_tls12_signature(
            message,
            cert,
            dss,
            &self.0.signature_verification_algorithms,
        )
    }

    fn verify_tls13_signature(
        &self,
        message: &[u8],
        cert: &rustls::pki_types::CertificateDer<'_>,
        dss: &rustls::DigitallySignedStruct,
    ) -> Result<rustls::client::danger::HandshakeSignatureValid, rustls::Error> {
        rustls::crypto::verify_tls13_signature(
            message,
            cert,
            dss,
            &self.0.signature_verification_algorithms,
        )
    }

    fn supported_verify_schemes(&self) -> Vec<rustls::SignatureScheme> {
        self.0.signature_verification_algorithms.supported_schemes()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn parses_champ_select_update() {
        let text = r#"[8,"OnJsonApiEvent_lol-champ-select_v1_session",{"data":{"localPlayerCellId":2,"myTeam":[]},"eventType":"Update","uri":"/lol-champ-select/v1/session"}]"#;
        assert_eq!(
            parse_event(text),
            Some(LcuEvent {
                uri: "/lol-champ-select/v1/session".to_owned(),
                event_type: "Update".to_owned(),
                data: json!({"localPlayerCellId": 2, "myTeam": []}),
            })
        );
    }

    #[test]
    fn parses_delete_with_null_data() {
        let text = r#"[8,"OnJsonApiEvent_lol-champ-select_v1_session",{"data":null,"eventType":"Delete","uri":"/lol-champ-select/v1/session"}]"#;
        let event = parse_event(text).unwrap();
        assert_eq!(event.event_type, "Delete");
        assert_eq!(event.data, Value::Null);
    }

    #[test]
    fn parses_string_data() {
        let text = r#"[8,"OnJsonApiEvent_lol-gameflow_v1_gameflow-phase",{"data":"ChampSelect","eventType":"Update","uri":"/lol-gameflow/v1/gameflow-phase"}]"#;
        assert_eq!(parse_event(text).unwrap().data, json!("ChampSelect"));
    }

    #[test]
    fn ignores_other_messages() {
        assert_eq!(parse_event(""), None);
        assert_eq!(parse_event("not json"), None);
        assert_eq!(parse_event(r#"[0,"session-id",1,"server"]"#), None);
        assert_eq!(parse_event(r#"[8,"topic"]"#), None);
        assert_eq!(parse_event(r#"[8,"topic",{"data":1}]"#), None);
        assert_eq!(parse_event(r#"{"uri":"/x"}"#), None);
    }

    #[test]
    fn builds_subscribe_message() {
        assert_eq!(
            subscribe_message("OnJsonApiEvent_lol-lobby_v2_lobby"),
            r#"[5,"OnJsonApiEvent_lol-lobby_v2_lobby"]"#
        );
    }

    #[test]
    fn tls_config_builds() {
        assert!(tls_config().is_ok());
    }
}
