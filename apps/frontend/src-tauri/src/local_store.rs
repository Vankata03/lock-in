//! Small JSON file store under `<app data dir>/store/`.
//!
//! A store name is `segment` or `folder/segment`, each part matching
//! `[a-z0-9][a-z0-9_-]{0,63}`. Every name maps to one `<name>.json` file.
//! Writes go to a temp file first and are then renamed over the target.

use serde_json::Value;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};

const STORE_DIR: &str = "store";
const EXTENSION: &str = "json";

fn is_valid_segment(segment: &str) -> bool {
    let bytes = segment.as_bytes();
    !bytes.is_empty()
        && bytes.len() <= 64
        && (bytes[0].is_ascii_lowercase() || bytes[0].is_ascii_digit())
        && bytes
            .iter()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || *b == b'_' || *b == b'-')
}

/// True when `name` matches `^[a-z0-9][a-z0-9_-]{0,63}(/[a-z0-9][a-z0-9_-]{0,63})?$`.
pub fn is_valid_store_name(name: &str) -> bool {
    let parts: Vec<&str> = name.split('/').collect();
    (parts.len() == 1 || parts.len() == 2) && parts.iter().all(|p| is_valid_segment(p))
}

/// A list prefix may be empty, a partial name, or a folder followed by `/`.
pub fn is_valid_list_prefix(prefix: &str) -> bool {
    prefix.len() <= 129
        && prefix.matches('/').count() <= 1
        && prefix.bytes().all(|b| {
            b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'_' || b == b'-' || b == b'/'
        })
}

fn store_root(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("No app data dir: {e}"))?;
    Ok(dir.join(STORE_DIR))
}

fn file_path(root: &Path, name: &str) -> PathBuf {
    let mut path = root.to_path_buf();
    for part in name.split('/') {
        path.push(part);
    }
    path.set_extension(EXTENSION);
    path
}

fn read_value(root: &Path, name: &str) -> Result<Value, String> {
    let path = file_path(root, name);
    match std::fs::read_to_string(&path) {
        Ok(text) => serde_json::from_str(&text)
            .map_err(|e| format!("Store entry {name} is not valid JSON: {e}")),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(Value::Null),
        Err(e) => Err(format!("Could not read store entry {name}: {e}")),
    }
}

fn write_value(root: &Path, name: &str, value: &Value) -> Result<(), String> {
    let path = file_path(root, name);
    let dir = path.parent().ok_or("Store path has no parent")?;
    std::fs::create_dir_all(dir).map_err(|e| format!("Could not create store folder: {e}"))?;

    let text = serde_json::to_string(value).map_err(|e| format!("Could not serialize: {e}"))?;
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or_default();
    let tmp = path.with_extension(format!("{EXTENSION}.{}-{nanos}.tmp", std::process::id()));
    std::fs::write(&tmp, text).map_err(|e| format!("Could not write store entry {name}: {e}"))?;
    std::fs::rename(&tmp, &path).map_err(|e| {
        let _ = std::fs::remove_file(&tmp);
        format!("Could not replace store entry {name}: {e}")
    })
}

fn entry_name(path: &Path) -> Option<String> {
    if path.extension()?.to_str()? != EXTENSION {
        return None;
    }
    Some(path.file_stem()?.to_str()?.to_owned())
}

fn list_names(root: &Path, prefix: &str) -> Vec<String> {
    let mut names = Vec::new();
    let Ok(entries) = std::fs::read_dir(root) else {
        return names;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            let Some(folder) = path.file_name().and_then(|f| f.to_str()).map(str::to_owned) else {
                continue;
            };
            let Ok(sub) = std::fs::read_dir(&path) else {
                continue;
            };
            for sub_entry in sub.flatten() {
                if let Some(stem) = entry_name(&sub_entry.path()) {
                    names.push(format!("{folder}/{stem}"));
                }
            }
        } else if let Some(stem) = entry_name(&path) {
            names.push(stem);
        }
    }
    names.retain(|n| is_valid_store_name(n) && n.starts_with(prefix));
    names.sort();
    names
}

/// Read one store entry. `null` when it does not exist.
#[tauri::command]
pub async fn local_store_read(app: AppHandle, name: String) -> Result<Value, String> {
    if !is_valid_store_name(&name) {
        return Err(format!("Invalid store name: {name}"));
    }
    read_value(&store_root(&app)?, &name)
}

/// Write (create or replace) one store entry.
#[tauri::command]
pub async fn local_store_write(app: AppHandle, name: String, value: Value) -> Result<(), String> {
    if !is_valid_store_name(&name) {
        return Err(format!("Invalid store name: {name}"));
    }
    write_value(&store_root(&app)?, &name, &value)
}

/// Names of all entries starting with `prefix` (e.g. `games/`), sorted.
#[tauri::command]
pub async fn local_store_list(app: AppHandle, prefix: String) -> Result<Vec<String>, String> {
    if !is_valid_list_prefix(&prefix) {
        return Err(format!("Invalid store prefix: {prefix}"));
    }
    Ok(list_names(&store_root(&app)?, &prefix))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn validates_names() {
        assert!(is_valid_store_name("decision-log"));
        assert!(is_valid_store_name("games/1234567890"));
        assert!(is_valid_store_name(&"a".repeat(64)));
        assert!(!is_valid_store_name(&"a".repeat(65)));
        assert!(!is_valid_store_name(""));
        assert!(!is_valid_store_name("-x"));
        assert!(!is_valid_store_name("Games"));
        assert!(!is_valid_store_name("a/b/c"));
        assert!(!is_valid_store_name("../x"));
        assert!(!is_valid_store_name("a/"));
        assert!(!is_valid_store_name("a.json"));
    }

    #[test]
    fn round_trips_and_lists() {
        let root = std::env::temp_dir().join(format!(
            "wpa-store-test-{}-{}",
            std::process::id(),
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        assert_eq!(read_value(&root, "games/1").unwrap(), Value::Null);
        write_value(&root, "games/1", &json!({"a": 1})).unwrap();
        write_value(&root, "games/1", &json!({"a": 2})).unwrap();
        write_value(&root, "games/2", &json!([1, 2])).unwrap();
        write_value(&root, "decision-log", &json!("x")).unwrap();
        assert_eq!(read_value(&root, "games/1").unwrap(), json!({"a": 2}));
        assert_eq!(list_names(&root, "games/"), vec!["games/1", "games/2"]);
        assert_eq!(list_names(&root, "").len(), 3);
        std::fs::remove_dir_all(&root).unwrap();
    }
}
