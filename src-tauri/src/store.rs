//! Settings + paths. Everything is read lazily and cached, so launcher startup touches the disk at most once.
use serde_json::{json, Value};
use std::{fs, io, path::{Path, PathBuf}, sync::{Mutex, OnceLock}};

/// Same folder Electron used (`%APPDATA%/pvprac-launcher`) so existing settings and profiles carry over.
pub fn user_dir() -> PathBuf { dirs::config_dir().unwrap_or_else(|| PathBuf::from(".")).join("pvprac-launcher") }
pub fn default_root() -> PathBuf { dirs::config_dir().unwrap_or_else(|| PathBuf::from(".")).join(".blockforge") }

pub fn atomic_write(path: &Path, data: &[u8]) -> io::Result<()> {
    if let Some(p) = path.parent() { fs::create_dir_all(p)?; }
    let tmp = PathBuf::from(format!("{}.tmp", path.display()));
    fs::write(&tmp, data)?;
    fs::rename(&tmp, path)
}

fn defaults() -> Value {
    json!({
        "accent": "#AEB4BC", "ramMb": 4096, "jvmArgs": "", "width": 854, "height": 480, "fullscreen": false,
        "gameDir": default_root().to_string_lossy(),
        "performanceFlags": true, "highPerfGpu": true, "autoUpdate": true, "closeOnLaunch": false, "selectedAccount": null, "profile": "",
        "showGameLog": true, "bgMode": "smooth", "timeOfDay": "cycle", "selectedServer": null,
        "openOnStartup": false, "startupMode": "tray", "discordRpc": true, "language": "en", "sendErrorReports": false,
        "instantLaunch": true, "fpsMods": true,
        "uiScale": 100, "animations": true, "graphicsRenderer": "auto", "backgroundFps": 24,
        "java8": "", "java17": "", "java21": "", "java25": "",
        "javaOverride": { "j8": false, "j17": false, "j21": false, "j25": false },
        "prelaunchHook": "", "postExitHook": "", "wrapperHook": "", "envVars": "",
        "consoleOnLaunch": "secondary", "onGameStart": "keep"
    })
}

static CACHE: OnceLock<Mutex<Value>> = OnceLock::new();
fn file() -> PathBuf { user_dir().join("settings.json") }

fn cell() -> &'static Mutex<Value> {
    CACHE.get_or_init(|| {
        let mut v = defaults();
        if let Ok(text) = fs::read_to_string(file()) {
            if let Ok(Value::Object(saved)) = serde_json::from_str::<Value>(&text) {
                let o = v.as_object_mut().unwrap();
                for (k, val) in saved { o.insert(k, val); }
            }
        }
        Mutex::new(v)
    })
}

pub fn settings() -> Value { cell().lock().unwrap().clone() }

pub fn patch_settings(patch: &Value) -> Value {
    let mut g = cell().lock().unwrap();
    if let (Some(o), Some(p)) = (g.as_object_mut(), patch.as_object()) {
        for (k, v) in p { o.insert(k.clone(), v.clone()); }
    }
    let _ = atomic_write(&file(), serde_json::to_string_pretty(&*g).unwrap_or_default().as_bytes());
    g.clone()
}

pub fn reset_defaults() -> Value {
    let keep = game_dir();
    let mut d = defaults();
    d["gameDir"] = json!(keep.to_string_lossy());
    patch_settings(&d)
}

pub fn s_str(key: &str) -> String { settings().get(key).and_then(|v| v.as_str()).unwrap_or("").to_string() }
pub fn s_bool(key: &str) -> bool { settings().get(key).and_then(|v| v.as_bool()).unwrap_or(false) }
pub fn s_u64(key: &str) -> u64 { settings().get(key).and_then(|v| v.as_u64()).unwrap_or(0) }
pub fn game_dir() -> PathBuf { PathBuf::from(s_str("gameDir")) }

pub fn read_json<T: serde::de::DeserializeOwned>(path: &Path) -> Option<T> {
    serde_json::from_str(&fs::read_to_string(path).ok()?).ok()
}
