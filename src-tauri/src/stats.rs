//! What each account has done in the launcher: launches, how long the game took to open, and how long each session lasted.
//! The launcher records these itself, at the moment the game really opens and the moment it closes, so the numbers never depend on
//! the window being in a particular state. One entry per account id, saved in `<config>/pvprac-launcher/stats.json`.
use serde_json::{json, Value};
use std::{path::PathBuf, sync::{Mutex, OnceLock}};
use tauri::{AppHandle, Emitter};

fn file() -> PathBuf { crate::store::user_dir().join("stats.json") }
fn cell() -> &'static Mutex<Value> {
    static C: OnceLock<Mutex<Value>> = OnceLock::new();
    C.get_or_init(|| Mutex::new(crate::store::read_json::<Value>(&file()).filter(|v| v.is_object()).unwrap_or_else(|| json!({}))))
}
fn now_ms() -> i64 { chrono::Utc::now().timestamp_millis() }
fn fresh() -> Value {
    json!({ "since": now_ms(), "launches": 0, "launchMs": [], "fastest": null, "sessions": 0, "sessionSec": 0, "longestSec": 0, "lastLaunch": 0, "byVersion": {}, "days": {} })
}
fn save(all: &Value) { if let Ok(b) = serde_json::to_vec(all) { let _ = crate::store::atomic_write(&file(), &b); } }
fn entry<'a>(all: &'a mut Value, account: &str) -> &'a mut Value {
    let o = all.as_object_mut().expect("stats object");
    if !o.get(account).map(|v| v.is_object()).unwrap_or(false) { o.insert(account.to_string(), fresh()); }
    o.get_mut(account).expect("stats entry")
}

/// The saved numbers of one account, or `null` when nothing was ever recorded for it.
pub fn get(account: &str) -> Value { cell().lock().unwrap().get(account).cloned().unwrap_or(Value::Null) }

/// Takes the numbers an older launcher kept in the window's own storage, once: only when nothing was recorded for the account yet.
pub fn import(account: &str, v: Value) -> Value {
    if account.is_empty() || !v.is_object() { return get(account); }
    let mut all = cell().lock().unwrap();
    if all.get(account).map(|e| e.is_object()).unwrap_or(false) { return all[account].clone(); }
    let mut e = fresh();
    for k in ["since", "launches", "launchMs", "fastest", "sessions", "sessionSec", "longestSec", "lastLaunch", "byVersion", "days"] { if let Some(x) = v.get(k) { e[k] = x.clone(); } }
    all[account] = e.clone(); save(&all);
    e
}

fn tell(app: &AppHandle, account: &str, e: &Value) { let _ = app.emit("stats:changed", json!({ "account": account, "stats": e })); }

/// The game opened `ms` milliseconds after Play was pressed.
pub fn record_launch(app: &AppHandle, account: &str, ms: u64, mc: &str) {
    if account.is_empty() || ms == 0 { return; }
    let mut all = cell().lock().unwrap();
    let e = entry(&mut all, account);
    let launches = e["launches"].as_u64().unwrap_or(0) + 1;
    let mut list: Vec<Value> = e["launchMs"].as_array().cloned().unwrap_or_default();
    list.push(json!(ms));
    let skip = list.len().saturating_sub(30);
    let list: Vec<Value> = list.into_iter().skip(skip).collect();
    let fastest = e["fastest"].as_u64().map(|f| f.min(ms)).unwrap_or(ms);
    let by = e["byVersion"].as_object().cloned().unwrap_or_default();
    let mut by = by;
    let n = by.get(mc).and_then(|v| v.as_u64()).unwrap_or(0) + 1;
    by.insert(mc.to_string(), json!(n));
    e["launches"] = json!(launches); e["launchMs"] = json!(list); e["fastest"] = json!(fastest);
    e["lastLaunch"] = json!(now_ms()); e["byVersion"] = Value::Object(by);
    let out = e.clone();
    save(&all); drop(all);
    tell(app, account, &out);
}

/// A game session of `sec` seconds ended. Under ten seconds is a start that failed, not a session.
pub fn record_session(app: &AppHandle, account: &str, sec: u64) {
    if account.is_empty() || sec < 10 { return; }
    let mut all = cell().lock().unwrap();
    let e = entry(&mut all, account);
    let day = chrono::Local::now().format("%Y-%m-%d").to_string();
    let mut days = e["days"].as_object().cloned().unwrap_or_default();
    let today = days.get(&day).and_then(|v| v.as_u64()).unwrap_or(0) + sec;
    days.insert(day, json!(today));
    if days.len() > 21 { let mut keys: Vec<String> = days.keys().cloned().collect(); keys.sort(); for k in keys.iter().take(days.len() - 21) { days.remove(k); } }
    e["sessions"] = json!(e["sessions"].as_u64().unwrap_or(0) + 1);
    e["sessionSec"] = json!(e["sessionSec"].as_u64().unwrap_or(0) + sec);
    e["longestSec"] = json!(e["longestSec"].as_u64().unwrap_or(0).max(sec));
    e["days"] = Value::Object(days);
    let out = e.clone();
    save(&all); drop(all);
    tell(app, account, &out);
}
