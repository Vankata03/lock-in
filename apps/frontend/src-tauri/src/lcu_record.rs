//! Dev-only recorder for champion select. Debug builds write every LCU
//! WebSocket event of a champion select to `apps/frontend/dev-recordings/`
//! as JSON lines, so the draft can be replayed later in the browser with
//! `?mock=replay` (see `src/dev/replay.ts`). Release builds never record.
//!
//! A recording starts at the first champ select session event and ends at
//! its `Delete`. It opens with the last known gameflow phase, gameflow
//! session and lobby (at `t = 0`), so a replay starts from a full state.
//! Set `LOCKIN_RECORD=0` to turn it off. Recordings hold summoner ids and
//! PUUIDs: the folder is git-ignored.

use serde::Serialize;
use serde_json::Value;
use std::collections::BTreeMap;
use std::fs::File;
use std::io::{BufWriter, Write};
use std::path::PathBuf;
use std::time::{Instant, SystemTime, UNIX_EPOCH};

use crate::lcu_ws::LcuEvent;

const CHAMP_SELECT_URI: &str = "/lol-champ-select/v1/session";
/// Latest values written at the start of a recording.
const SEED_URIS: [&str; 3] = [
    "/lol-gameflow/v1/gameflow-phase",
    "/lol-gameflow/v1/session",
    "/lol-lobby/v2/lobby",
];

/// One line of a recording.
#[derive(Serialize)]
struct Line<'a> {
    /// Milliseconds since the recording started.
    t: u64,
    #[serde(flatten)]
    event: &'a LcuEvent,
}

/// What the recorder should do with an event, given whether it is recording.
#[derive(Debug, PartialEq)]
pub enum Step {
    Ignore,
    Start,
    Write,
    WriteAndStop,
}

pub fn step(recording: bool, event: &LcuEvent) -> Step {
    let champ_select = event.uri == CHAMP_SELECT_URI;
    let delete = event.event_type == "Delete";
    match (recording, champ_select, delete) {
        (false, true, false) => Step::Start,
        (false, _, _) => Step::Ignore,
        (true, true, true) => Step::WriteAndStop,
        (true, _, _) => Step::Write,
    }
}

pub struct Recorder {
    dir: PathBuf,
    seed: BTreeMap<String, LcuEvent>,
    current: Option<(BufWriter<File>, Instant)>,
}

impl Recorder {
    /// `None` in release builds and when `LOCKIN_RECORD=0`.
    pub fn from_env() -> Option<Self> {
        if !cfg!(debug_assertions) || std::env::var("LOCKIN_RECORD").as_deref() == Ok("0") {
            return None;
        }
        let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("..")
            .join("dev-recordings");
        Some(Self {
            dir,
            seed: BTreeMap::new(),
            current: None,
        })
    }

    /// Records the event when a champion select is in progress. Errors are
    /// reported once and end the recording; they never stop the bridge.
    pub fn record(&mut self, event: &LcuEvent) {
        if SEED_URIS.contains(&event.uri.as_str()) {
            self.seed.insert(event.uri.clone(), event.clone());
        }
        let result = match step(self.current.is_some(), event) {
            Step::Ignore => Ok(()),
            Step::Start => self.start(event).and_then(|_| self.write(event)),
            Step::Write => self.write(event),
            Step::WriteAndStop => {
                let result = self.write(event);
                self.current = None;
                result
            }
        };
        if let Err(_e) = result {
            #[cfg(debug_assertions)]
            eprintln!("lcu-record: {_e}");
            self.current = None;
        }
    }

    fn start(&mut self, event: &LcuEvent) -> std::io::Result<()> {
        std::fs::create_dir_all(&self.dir)?;
        let secs = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0);
        let game_id = event
            .data
            .get("gameId")
            .and_then(Value::as_u64)
            .unwrap_or(0);
        let path = self
            .dir
            .join(format!("champ-select-{secs}-{game_id}.jsonl"));
        #[cfg(debug_assertions)]
        eprintln!("lcu-record: recording to {}", path.display());
        self.current = Some((BufWriter::new(File::create(path)?), Instant::now()));
        let seed: Vec<LcuEvent> = self.seed.values().cloned().collect();
        seed.iter().try_for_each(|e| self.write(e))
    }

    fn write(&mut self, event: &LcuEvent) -> std::io::Result<()> {
        let Some((file, started)) = self.current.as_mut() else {
            return Ok(());
        };
        let line = Line {
            t: started.elapsed().as_millis() as u64,
            event,
        };
        serde_json::to_writer(&mut *file, &line)?;
        file.write_all(b"\n")?;
        // Flush every line so a crash or a closed app keeps the recording.
        file.flush()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn event(uri: &str, event_type: &str) -> LcuEvent {
        LcuEvent {
            uri: uri.to_owned(),
            event_type: event_type.to_owned(),
            data: json!({}),
        }
    }

    #[test]
    fn starts_on_champ_select_and_stops_on_delete() {
        let session = |t| event(CHAMP_SELECT_URI, t);
        assert_eq!(step(false, &session("Create")), Step::Start);
        assert_eq!(step(false, &session("Update")), Step::Start);
        assert_eq!(step(false, &session("Delete")), Step::Ignore);
        assert_eq!(step(true, &session("Update")), Step::Write);
        assert_eq!(step(true, &session("Delete")), Step::WriteAndStop);
    }

    #[test]
    fn other_events_only_while_recording() {
        let phase = event("/lol-gameflow/v1/gameflow-phase", "Update");
        assert_eq!(step(false, &phase), Step::Ignore);
        assert_eq!(step(true, &phase), Step::Write);
        let timer = event("/lol-champ-select/v1/session/timer", "Update");
        assert_eq!(step(false, &timer), Step::Ignore);
        assert_eq!(step(true, &timer), Step::Write);
    }

    #[test]
    fn line_flattens_event() {
        let e = event(CHAMP_SELECT_URI, "Update");
        let text = serde_json::to_string(&Line { t: 5, event: &e }).unwrap();
        assert_eq!(
            text,
            r#"{"t":5,"uri":"/lol-champ-select/v1/session","eventType":"Update","data":{}}"#
        );
    }
}
