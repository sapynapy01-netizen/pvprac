//! Shared servers. The owner puts a server's folder in a folder that is synced between PCs (OneDrive, Dropbox, Google Drive, Syncthing, a
//! network drive, ...) and lets other players in. Whoever presses Start runs the server on THEIR PC from that folder; a lock file in the
//! folder says who is running it, so two PCs never run it at once. Stop and Restart pressed on another PC are sent to the PC that runs it
//! as small command files, and a Restart moves the server to the PC that pressed it.
//!
//! What is checked, and what is not: the launcher checks the owner's permission list before every action, but the files are ordinary files
//! in a folder, so anyone who can open the folder could change them by hand. Share only with people you would also give that folder to.
use crate::{servers, store};
use serde_json::{json, Value};
use std::{collections::{HashMap, HashSet}, fs, path::{Path, PathBuf}, sync::{Mutex, OnceLock}, time::{Duration, Instant}};

const MANIFEST: &str = "pvprac-share.json";
const LOCKF: &str = "pvprac-lock.json";
const CMDS: &str = "pvprac-commands";
const REQS: &str = "pvprac-requests";
const CONSOLE: &str = "pvprac-console.txt";
/// A lock whose heartbeat is older than this is dead (the PC went off or lost its connection).
const STALE_MS: i64 = 45_000;
pub const PERMS: [&str; 7] = ["start", "stop", "restart", "console", "commands", "files", "backups"];

pub enum Route { Local, Sent }

fn now_ms() -> i64 { chrono::Utc::now().timestamp_millis() }
fn rand_hex(n: usize) -> String { let mut b = vec![0u8; n]; let _ = getrandom::getrandom(&mut b); hex::encode(b) }
fn norm_uid(u: &str) -> String { u.trim().to_lowercase().replace('-', "") }

fn me_cell() -> &'static Mutex<Option<(String, String)>> { static C: OnceLock<Mutex<Option<(String, String)>>> = OnceLock::new(); C.get_or_init(Default::default) }
/// The launcher tells this module who is signed in: the account's UID (its UUID) and name.
pub fn set_me(uid: &str, name: &str) { *me_cell().lock().unwrap() = if uid.trim().is_empty() { None } else { Some((norm_uid(uid), name.trim().to_string())) }; }
fn me() -> Result<(String, String), String> { me_cell().lock().unwrap().clone().ok_or_else(|| "Sign in to an account first.".to_string()) }

fn machine() -> String {
    let f = store::user_dir().join("machine-id");
    if let Ok(s) = fs::read_to_string(&f) { let s = s.trim().to_string(); if !s.is_empty() { return s; } }
    let id = rand_hex(6);
    let _ = store::atomic_write(&f, id.as_bytes());
    id
}

fn read(path: &Path) -> Option<Value> { store::read_json::<Value>(path) }
fn write(path: &Path, v: &Value) -> Result<(), String> { store::atomic_write(path, serde_json::to_string_pretty(v).unwrap_or_default().as_bytes()).map_err(|e| e.to_string()) }
fn dir_of(id: &str) -> PathBuf { servers::server_dir(id) }
pub fn manifest(id: &str) -> Option<Value> { read(&dir_of(id).join(MANIFEST)) }
pub fn is_shared(id: &str) -> bool { dir_of(id).join(MANIFEST).is_file() }

fn can(m: &Value, uid: &str, perm: &str) -> bool {
    if m["owner"]["uid"].as_str() == Some(uid) { return true; }
    m["members"].as_array().map(|l| l.iter().any(|x| x["uid"].as_str() == Some(uid) && x["status"].as_str() == Some("active") && x["perms"][perm].as_bool() == Some(true))).unwrap_or(false)
}
/// Passes when the signed-in player may do `perm` on this server. A server that is not shared has no rules.
pub fn allow(id: &str, perm: &str) -> Result<(), String> { allow_any(id, &[perm]) }
pub fn allow_any(id: &str, perms: &[&str]) -> Result<(), String> {
    let Some(m) = manifest(id) else { return Ok(()) };
    let (uid, _) = me()?;
    if perms.iter().any(|p| can(&m, &uid, p)) { return Ok(()); }
    let owner = m["owner"]["name"].as_str().unwrap_or("the owner");
    Err(format!("You do not have permission to do that on this shared server. Ask {owner} to allow it."))
}
fn owner_check(id: &str) -> Result<(Value, String), String> {
    let m = manifest(id).ok_or("This server is not shared.")?;
    let (uid, _) = me()?;
    if m["owner"]["uid"].as_str() != Some(uid.as_str()) { return Err("Only the owner of the server can do that.".into()); }
    Ok((m, uid))
}

// ---------------------------------------------------------------- the lock: one PC runs the server at a time
fn lock_path(id: &str) -> PathBuf { dir_of(id).join(LOCKF) }
fn read_lock(id: &str) -> Option<Value> { read(&lock_path(id)) }
fn live(l: &Value) -> bool { let age = now_ms() - l["beat"].as_i64().unwrap_or(0); age < STALE_MS }
fn held() -> &'static Mutex<HashMap<String, String>> { static H: OnceLock<Mutex<HashMap<String, String>>> = OnceLock::new(); H.get_or_init(Default::default) }
fn waiting() -> &'static Mutex<HashSet<String>> { static W: OnceLock<Mutex<HashSet<String>>> = OnceLock::new(); W.get_or_init(Default::default) }
fn mine(id: &str, l: &Value) -> bool { held().lock().unwrap().get(id).map(|t| l["token"].as_str() == Some(t.as_str())).unwrap_or(false) }
fn lock_body(uid: &str, name: &str, token: &str, since: i64) -> Value { json!({ "holder": { "uid": uid, "name": name }, "machine": machine(), "token": token, "since": since, "beat": now_ms() }) }

/// Called before a shared server starts: takes the lock, or says who is already running it.
pub async fn before_start(id: &str) -> Result<(), String> {
    if !is_shared(id) { return Ok(()); }
    allow_any(id, &["start", "restart"])?;
    let (uid, name) = me()?;
    if let Some(l) = read_lock(id) {
        if live(&l) && !mine(id, &l) {
            let who = l["holder"]["name"].as_str().unwrap_or("Someone").to_string();
            return Err(format!("{who} is running this server right now. Press Restart to move it to this PC."));
        }
    }
    let token = rand_hex(8);
    write(&lock_path(id), &lock_body(&uid, &name, &token, now_ms()))?;
    held().lock().unwrap().insert(id.to_string(), token.clone());
    tokio::time::sleep(Duration::from_millis(1500)).await;   // a PC that pressed Start at the same moment writes too; the later write wins
    let won = read_lock(id).map(|l| l["token"].as_str() == Some(token.as_str())).unwrap_or(false);
    if !won {
        held().lock().unwrap().remove(id);
        return Err("Another PC started this server at the same moment. Try again in a few seconds.".into());
    }
    let (idc, t2) = (id.to_string(), token);
    tauri::async_runtime::spawn(async move { host_loop(idc, t2).await });
    Ok(())
}

/// Gives the lock back (the server stopped, or never got going).
pub fn release(id: &str) {
    let token = held().lock().unwrap().remove(id);
    if let Some(t) = token {
        if let Some(l) = read_lock(id) { if l["token"].as_str() == Some(t.as_str()) { let _ = fs::remove_file(lock_path(id)); } }
    }
}
/// The launcher is closing: every lock it holds is given back.
pub fn release_all() { let ids: Vec<String> = held().lock().unwrap().keys().cloned().collect(); for i in ids { release(&i); } }

async fn host_loop(id: String, token: String) {
    let began = Instant::now();
    let mut seen = false;
    let mut tick = 0u32;
    loop {
        tokio::time::sleep(Duration::from_secs(3)).await;
        let still = held().lock().unwrap().get(&id).map(|t| *t == token).unwrap_or(false);
        if !still { break; }
        let st = servers::state(&id);
        if st != "stopped" { seen = true; }
        else if seen || began.elapsed() > Duration::from_secs(180) { release(&id); break; }
        match read_lock(&id) {
            Some(l) if l["token"].as_str() != Some(token.as_str()) => {
                // Someone else took the lock (this PC was thought to be gone): do not run the server twice.
                held().lock().unwrap().remove(&id);
                servers::note(&id, "[PvpRac] Another PC took over this server, so it is being stopped here.");
                servers::stop(&id);
                break;
            }
            Some(l) => {
                let (uid, name) = (l["holder"]["uid"].as_str().unwrap_or("").to_string(), l["holder"]["name"].as_str().unwrap_or("").to_string());
                let _ = write(&lock_path(&id), &lock_body(&uid, &name, &token, l["since"].as_i64().unwrap_or_else(now_ms)));
            }
            None => { let (uid, name) = me().unwrap_or_default(); let _ = write(&lock_path(&id), &lock_body(&uid, &name, &token, now_ms())); }
        }
        process_commands(&id);
        tick += 1;
        if tick % 2 == 0 {
            let lines = servers::log_of(&id);
            let skip = lines.len().saturating_sub(200);
            let text = lines[skip..].join("\n");
            let _ = store::atomic_write(&dir_of(&id).join(CONSOLE), text.as_bytes());
        }
    }
}

/// Commands other players left in the folder (stop, move, console line). Each is checked against the permission list first.
fn process_commands(id: &str) {
    let dir = dir_of(id).join(CMDS);
    let Ok(rd) = fs::read_dir(&dir) else { return };
    let Some(m) = manifest(id) else { return };
    for e in rd.flatten() {
        let p = e.path();
        let c = read(&p);
        let _ = fs::remove_file(&p);
        let Some(c) = c else { continue };
        if now_ms() - c["at"].as_i64().unwrap_or(0) > 600_000 { continue; }
        let (uid, who) = (norm_uid(c["by"]["uid"].as_str().unwrap_or("")), c["by"]["name"].as_str().unwrap_or("Someone").to_string());
        let action = c["action"].as_str().unwrap_or("");
        let perm = match action { "stop" => "stop", "handoff" => "restart", "cmd" => "commands", _ => continue };
        if !can(&m, &uid, perm) { continue; }
        match action {
            "stop" => { servers::note(id, &format!("[PvpRac] {who} stopped the server.")); servers::stop(id); }
            "handoff" => { servers::note(id, &format!("[PvpRac] {who} is moving the server to their PC.")); servers::stop(id); }
            _ => { if let Some(t) = c["text"].as_str() { servers::note(id, &format!("[PvpRac] {who} ran a command.")); servers::command(id, t); } }
        }
    }
}

fn request(id: &str, action: &str, extra: Value) -> Result<(), String> {
    let (uid, name) = me()?;
    let dir = dir_of(id).join(CMDS);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let mut v = json!({ "action": action, "by": { "uid": uid, "name": name }, "at": now_ms() });
    if let (Some(o), Some(x)) = (v.as_object_mut(), extra.as_object()) { for (k, val) in x { o.insert(k.clone(), val.clone()); } }
    write(&dir.join(format!("{}-{}.json", now_ms(), rand_hex(3))), &v)
}

/// Decides where Stop, Restart and a console line go: this PC (the server runs here, or nowhere) or the PC that runs it.
pub fn route(id: &str, action: &str, text: &str) -> Result<Route, String> {
    if !is_shared(id) { return Ok(Route::Local); }
    allow(id, match action { "stop" => "stop", "restart" => "restart", "cmd" => "commands", _ => "start" })?;
    if servers::state(id) != "stopped" { return Ok(Route::Local); }
    let Some(l) = read_lock(id) else { return Ok(Route::Local) };
    if !live(&l) || mine(id, &l) { return Ok(Route::Local); }
    match action {
        "stop" => request(id, "stop", json!({}))?,
        "cmd" => request(id, "cmd", json!({ "text": text }))?,
        "restart" => {
            request(id, "handoff", json!({}))?;
            waiting().lock().unwrap().insert(id.to_string());
            let idc = id.to_string();
            tauri::async_runtime::spawn(async move {
                let begun = Instant::now();
                loop {
                    tokio::time::sleep(Duration::from_secs(2)).await;
                    let free = read_lock(&idc).map(|l| !live(&l)).unwrap_or(true);
                    if free || begun.elapsed() > Duration::from_secs(180) { break; }
                }
                let free = read_lock(&idc).map(|l| !live(&l)).unwrap_or(true);
                if free { if let Err(e) = servers::start(&idc).await { servers::note(&idc, &format!("[PvpRac] {e}")); } }
                else { servers::note(&idc, "[PvpRac] The other PC did not give the server up, so it was not moved."); }
                waiting().lock().unwrap().remove(&idc);
            });
        }
        _ => {}
    }
    Ok(Route::Sent)
}

/// The console of a server that runs on another PC (the last lines it wrote into the folder).
pub fn console(id: &str) -> Result<Vec<String>, String> {
    allow(id, "console")?;
    let t = fs::read_to_string(dir_of(id).join(CONSOLE)).unwrap_or_default();
    Ok(t.lines().map(String::from).collect())
}

// ---------------------------------------------------------------- status
fn requests(id: &str) -> Vec<Value> {
    let mut out = Vec::new();
    if let Ok(rd) = fs::read_dir(dir_of(id).join(REQS)) { for e in rd.flatten() { if let Some(v) = read(&e.path()) { out.push(v); } } }
    out
}
pub fn status(id: &str) -> Value {
    let Some(m) = manifest(id) else { return json!({ "shared": false }) };
    let (uid, name) = me().unwrap_or_default();
    let owner_uid = m["owner"]["uid"].as_str().unwrap_or("").to_string();
    let is_owner = !uid.is_empty() && uid == owner_uid;
    let member = m["members"].as_array().and_then(|l| l.iter().find(|x| x["uid"].as_str() == Some(uid.as_str())).cloned());
    let pending = requests(id).iter().any(|r| r["uid"].as_str() == Some(uid.as_str()));
    let membership = if is_owner { "owner" } else if member.as_ref().map(|x| x["status"] == "active").unwrap_or(false) { "member" } else if pending { "pending" } else { "none" };
    let mut perms = serde_json::Map::new();
    for p in PERMS { perms.insert(p.to_string(), json!(!uid.is_empty() && can(&m, &uid, p))); }
    let lock = read_lock(id).map(|l| json!({ "holder": l["holder"]["name"], "uid": l["holder"]["uid"], "live": live(&l), "mine": mine(id, &l), "since": l["since"] }));
    let reqs = if is_owner { Value::Array(requests(id)) } else { json!([]) };
    json!({
        "shared": true, "membership": membership, "isOwner": is_owner, "me": { "uid": uid, "name": name }, "perms": perms,
        "owner": m["owner"], "name": m["name"], "members": m["members"], "requests": reqs,
        "lock": lock, "waiting": waiting().lock().unwrap().contains(id), "folder": dir_of(id).to_string_lossy()
    })
}

// ---------------------------------------------------------------- owner and member actions
fn copy_dir(src: &Path, dest: &Path) -> std::io::Result<()> {
    fs::create_dir_all(dest)?;
    for e in fs::read_dir(src)? {
        let e = e?;
        let (from, to) = (e.path(), dest.join(e.file_name()));
        let name = e.file_name().to_string_lossy().to_string();
        if name == "session.lock" { continue; }
        if e.file_type()?.is_dir() { copy_dir(&from, &to)?; } else { fs::copy(&from, &to)?; }
    }
    Ok(())
}

/// The owner shares a server: its folder is copied into `parent` (a synced folder) and the copy is the one the launcher uses from now on.
pub async fn enable(id: &str, parent: &str) -> Result<Value, String> {
    let (uid, name) = me()?;
    if is_shared(id) { return Err("This server is already shared.".into()); }
    if servers::state(id) != "stopped" { return Err("Stop the server before sharing it.".into()); }
    let h = servers::get_pub(id)?;
    let parent = PathBuf::from(parent);
    if !parent.is_dir() { return Err("Pick a folder that exists.".into()); }
    let safe: String = h.name.chars().map(|c| if c.is_alphanumeric() || c == ' ' || c == '-' { c } else { '_' }).collect();
    let base = format!("PvpRac Server - {}", safe.trim());
    let mut dest = parent.join(&base);
    let mut n = 1;
    while dest.exists() { n += 1; dest = parent.join(format!("{base} ({n})")); }
    let (src, d2) = (dir_of(id), dest.clone());
    let had_custom = h.dir.is_some();
    tokio::task::spawn_blocking(move || copy_dir(&src, &d2)).await.map_err(|e| e.to_string())?.map_err(|e| format!("Could not copy the server: {e}"))?;
    let m = json!({ "version": 1, "shareId": rand_hex(6), "name": h.name, "owner": { "uid": uid, "name": name },
        "server": { "kind": h.kind, "mcVersion": h.mc_version, "ramMb": h.ram_mb, "port": h.port }, "members": [] });
    write(&dest.join(MANIFEST), &m)?;
    let old = dir_of(id);
    servers::set_dir(id, Some(dest.to_string_lossy().to_string()))?;
    if !had_custom { let _ = fs::remove_dir_all(old); }
    Ok(status(id))
}

/// A player joins a shared server: they pick the shared folder (already synced to this PC). The owner has to accept them.
pub fn join(folder: &str) -> Result<Value, String> {
    let (uid, name) = me()?;
    let dir = PathBuf::from(folder);
    let m = read(&dir.join(MANIFEST)).ok_or("That folder is not a shared PvpRac server. Pick the folder that contains pvprac-share.json.")?;
    let share_id = m["shareId"].as_str().unwrap_or("").to_string();
    if share_id.is_empty() { return Err("That shared server is damaged.".into()); }
    let id = format!("shared-{share_id}");
    if servers::list().iter().any(|s| s.id == id) { return Err("You already added this shared server.".into()); }
    // Every player in a server has their own name.
    let lower = name.to_lowercase();
    let mut clash = m["owner"]["name"].as_str().map(|n| n.to_lowercase() == lower && m["owner"]["uid"].as_str() != Some(uid.as_str())).unwrap_or(false);
    if let Some(l) = m["members"].as_array() { for x in l { if x["name"].as_str().map(|n| n.to_lowercase() == lower).unwrap_or(false) && x["uid"].as_str() != Some(uid.as_str()) { clash = true; } } }
    if let Ok(rd) = fs::read_dir(dir.join(REQS)) { for e in rd.flatten() { if let Some(r) = read(&e.path()) { if r["name"].as_str().map(|n| n.to_lowercase() == lower).unwrap_or(false) && r["uid"].as_str() != Some(uid.as_str()) { clash = true; } } } }
    if clash { return Err(format!("The name \"{name}\" is already used by another player in this server. Change your account name, or ask the owner to remove the other one.")); }
    let is_member = m["owner"]["uid"].as_str() == Some(uid.as_str()) || m["members"].as_array().map(|l| l.iter().any(|x| x["uid"].as_str() == Some(uid.as_str()))).unwrap_or(false);
    if !is_member {
        let rd = dir.join(REQS);
        fs::create_dir_all(&rd).map_err(|e| e.to_string())?;
        write(&rd.join(format!("{uid}.json")), &json!({ "uid": uid, "name": name, "at": now_ms() }))?;
    }
    let s = &m["server"];
    servers::register_shared(&id, m["name"].as_str().unwrap_or("Shared server"), s["kind"].as_str().unwrap_or("paper"), s["mcVersion"].as_str().unwrap_or(""),
        s["ramMb"].as_u64().unwrap_or(3072), s["port"].as_u64().unwrap_or(25565) as u16, folder)?;
    Ok(status(&id))
}

/// The owner accepts a request (or changes what a member may do).
pub fn set_member(id: &str, uid: &str, perms: &Value) -> Result<Value, String> {
    let (mut m, _) = owner_check(id)?;
    let uid = norm_uid(uid);
    let mut clean = serde_json::Map::new();
    for p in PERMS { clean.insert(p.to_string(), json!(perms[p].as_bool().unwrap_or(false))); }
    let mut list: Vec<Value> = m["members"].as_array().cloned().unwrap_or_default();
    let at = list.iter().position(|x| x["uid"].as_str() == Some(uid.as_str()));
    if let Some(i) = at { list[i]["perms"] = Value::Object(clean); list[i]["status"] = json!("active"); }
    else {
        let req = read(&dir_of(id).join(REQS).join(format!("{uid}.json"))).ok_or("That request is gone.")?;
        list.push(json!({ "uid": uid, "name": req["name"], "status": "active", "perms": Value::Object(clean), "joined": now_ms() }));
        let _ = fs::remove_file(dir_of(id).join(REQS).join(format!("{uid}.json")));
    }
    m["members"] = Value::Array(list);
    write(&dir_of(id).join(MANIFEST), &m)?;
    Ok(status(id))
}
/// The owner removes a member or turns a request down.
pub fn remove_member(id: &str, uid: &str) -> Result<Value, String> {
    let (mut m, _) = owner_check(id)?;
    let uid = norm_uid(uid);
    let list: Vec<Value> = m["members"].as_array().cloned().unwrap_or_default().into_iter().filter(|x| x["uid"].as_str() != Some(uid.as_str())).collect();
    m["members"] = Value::Array(list);
    let _ = fs::remove_file(dir_of(id).join(REQS).join(format!("{uid}.json")));
    write(&dir_of(id).join(MANIFEST), &m)?;
    Ok(status(id))
}
/// A member leaves: the server is taken off this PC's list and the folder is left alone.
pub fn leave(id: &str) -> Result<(), String> {
    if servers::state(id) != "stopped" { return Err("Stop the server first.".into()); }
    if let Ok((uid, _)) = me() { let _ = fs::remove_file(dir_of(id).join(REQS).join(format!("{uid}.json"))); }
    servers::unregister(id)
}
/// The owner stops sharing: the rules and lock files go, the server and its worlds stay where they are.
pub fn unshare(id: &str) -> Result<Value, String> {
    owner_check(id)?;
    if servers::state(id) != "stopped" { return Err("Stop the server first.".into()); }
    let d = dir_of(id);
    for f in [MANIFEST, LOCKF, CONSOLE] { let _ = fs::remove_file(d.join(f)); }
    for f in [CMDS, REQS] { let _ = fs::remove_dir_all(d.join(f)); }
    Ok(status(id))
}
