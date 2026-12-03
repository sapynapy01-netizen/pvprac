//! The clip library: videos the PvpRac clip recorder mod saves into `<game folder>/clips`. The launcher lists them, plays them (through the
//! asset protocol, which supports seeking), keeps a non-destructive trim next to each one, and deletes them when asked.
use serde_json::{json, Value};
use std::{fs, path::{Path, PathBuf}, time::UNIX_EPOCH};
use tauri::{AppHandle, Manager};

const EXTS: [&str; 5] = ["mp4", "webm", "mkv", "mov", "m4v"];

pub fn dir() -> PathBuf { crate::store::game_dir().join("clips") }
fn side(file: &Path) -> PathBuf { PathBuf::from(format!("{}.pvclip.json", file.display())) }

/// A clip id is a plain file name inside the clips folder: nothing with a path in it is ever accepted.
fn resolve(id: &str) -> Result<PathBuf, String> {
    let ok = !id.is_empty() && Path::new(id).file_name().map(|n| n == std::ffi::OsStr::new(id)).unwrap_or(false);
    if !ok { return Err("That clip does not exist.".into()); }
    let p = dir().join(id);
    if !p.is_file() { return Err("That clip does not exist.".into()); }
    Ok(p)
}

pub fn list(app: &AppHandle) -> Value {
    let d = dir();
    let _ = fs::create_dir_all(&d);
    // Let the window read videos from this folder (the folder can be changed in Settings, so this is done on every listing).
    let _ = app.asset_protocol_scope().allow_directory(&d, true);
    let mut out: Vec<(i64, Value)> = Vec::new();
    if let Ok(rd) = fs::read_dir(&d) {
        for e in rd.flatten() {
            let path = e.path();
            let ext = path.extension().and_then(|x| x.to_str()).unwrap_or("").to_lowercase();
            if !EXTS.contains(&ext.as_str()) { continue; }
            let Ok(md) = e.metadata() else { continue };
            if !md.is_file() { continue; }
            let modified = md.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map(|d| d.as_millis() as i64).unwrap_or(0);
            let name = path.file_name().and_then(|n| n.to_str()).unwrap_or("").to_string();
            let title = path.file_stem().and_then(|n| n.to_str()).unwrap_or("").to_string();
            let trim = crate::store::read_json::<Value>(&side(&path)).unwrap_or(Value::Null);
            out.push((modified, json!({
                "id": name, "title": title, "path": path.to_string_lossy(), "size": md.len(), "modified": modified,
                "trimStart": trim.get("start").and_then(|v| v.as_f64()), "trimEnd": trim.get("end").and_then(|v| v.as_f64())
            })));
        }
    }
    out.sort_by(|a, b| b.0.cmp(&a.0));
    json!({ "dir": d.to_string_lossy(), "clips": out.into_iter().map(|x| x.1).collect::<Vec<_>>() })
}

pub fn delete(id: &str) -> Result<(), String> {
    let p = resolve(id)?;
    fs::remove_file(&p).map_err(|e| e.to_string())?;
    let _ = fs::remove_file(side(&p));
    Ok(())
}

/// Saves which part of a clip plays (seconds). `None` for both removes the trim.
pub fn set_trim(id: &str, start: Option<f64>, end: Option<f64>) -> Result<(), String> {
    let p = resolve(id)?;
    match (start, end) {
        (Some(s), Some(e)) if s.is_finite() && e.is_finite() && s >= 0.0 && e > s => {
            let b = serde_json::to_vec(&json!({ "start": s, "end": e })).map_err(|e| e.to_string())?;
            crate::store::atomic_write(&side(&p), &b).map_err(|e| e.to_string())
        }
        (None, None) => { let _ = fs::remove_file(side(&p)); Ok(()) }
        _ => Err("That is not a valid part of the clip.".into()),
    }
}
