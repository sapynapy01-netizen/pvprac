//! Hosted servers (Paper / Vanilla / Fabric): provisioning, process control, files, backups.
use crate::{engine, http::{self, DlOpts, Hash}, java, launcher, store};
use regex::Regex;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    fs,
    path::{Component, Path, PathBuf},
    process::Stdio,
    sync::{Arc, Mutex, OnceLock},
    time::{Duration, Instant},
};
use tauri::{AppHandle, Emitter};
use tokio::{io::{AsyncBufReadExt, AsyncWriteExt, BufReader}, process::Command, sync::{mpsc, Notify}};

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Hosted {
    pub id: String, pub name: String, pub kind: String, pub mc_version: String, pub ram_mb: u64, pub port: u16, pub jvm_args: String,
    /// Where the server's files are when they are not in the launcher's own servers folder (a shared server lives in a synced folder).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub dir: Option<String>,
}

static APP: OnceLock<AppHandle> = OnceLock::new();
pub fn init(app: AppHandle) { let _ = APP.set(app); }
pub fn emit_pub(ch: &str, v: Value) { emit(ch, v) }
fn emit(ch: &str, v: Value) { if let Some(a) = APP.get() { let _ = a.emit(ch, v); } }

// ------------------------------------------------------------------ storage
fn file() -> PathBuf { store::user_dir().join("servers.json") }
fn root() -> PathBuf { store::game_dir().join("servers") }
pub fn server_dir(id: &str) -> PathBuf { match get(id).ok().and_then(|s| s.dir) { Some(d) => PathBuf::from(d), None => root().join(id) } }
static LOCK: Mutex<()> = Mutex::new(());
pub fn list() -> Vec<Hosted> { store::read_json(&file()).unwrap_or_default() }
fn write_all(l: &[Hosted]) { let _ = store::atomic_write(&file(), serde_json::to_string_pretty(l).unwrap_or_default().as_bytes()); }
fn get(id: &str) -> Result<Hosted, String> { list().into_iter().find(|s| s.id == id).ok_or("That server no longer exists.".into()) }
pub fn get_pub(id: &str) -> Result<Hosted, String> { get(id) }
pub fn state(id: &str) -> String { state_of(id) }
/// A line in the server's console that comes from the launcher itself.
pub fn note(id: &str, line: &str) { push_line(id, line) }
/// Points a server at a different folder (or back at the launcher's own folder with `None`).
pub fn set_dir(id: &str, dir: Option<String>) -> Result<(), String> {
    let _g = LOCK.lock().unwrap();
    let mut all = list();
    let Some(s) = all.iter_mut().find(|s| s.id == id) else { return Err("That server no longer exists.".into()) };
    s.dir = dir;
    write_all(&all);
    Ok(())
}
/// Adds a server that lives in someone else's shared folder to this PC's list.
pub fn register_shared(id: &str, name: &str, kind: &str, mc: &str, ram_mb: u64, port: u16, dir: &str) -> Result<(), String> {
    let _g = LOCK.lock().unwrap();
    let mut all = list();
    if all.iter().any(|s| s.id == id) { return Err("You already added this shared server.".into()); }
    let mut p = if port == 0 { 25565 } else { port };
    while all.iter().any(|s| s.port == p) { p += 1; }
    all.push(Hosted { id: id.into(), name: name.chars().take(32).collect(), kind: kind.into(), mc_version: mc.into(), ram_mb: ram_mb.max(1024), port: p, jvm_args: String::new(), dir: Some(dir.into()) });
    write_all(&all);
    Ok(())
}
/// Takes a server off this PC's list without touching its files.
pub fn unregister(id: &str) -> Result<(), String> {
    let _g = LOCK.lock().unwrap();
    let all: Vec<Hosted> = list().into_iter().filter(|s| s.id != id).collect();
    write_all(&all);
    procs().lock().unwrap().remove(id);
    Ok(())
}

// ------------------------------------------------------------------ process table
#[derive(Default)]
struct Proc {
    state: String, log: Vec<String>, setup: bool, restart: bool, started: Option<Instant>,
    pid: Option<u32>, stdin: Option<mpsc::UnboundedSender<String>>, kill: Option<Arc<Notify>>, java: Option<PathBuf>,
}
fn procs() -> &'static Mutex<HashMap<String, Proc>> { static P: OnceLock<Mutex<HashMap<String, Proc>>> = OnceLock::new(); P.get_or_init(Default::default) }
fn with<R>(id: &str, f: impl FnOnce(&mut Proc) -> R) -> R {
    let mut g = procs().lock().unwrap();
    let p = g.entry(id.to_string()).or_insert_with(|| Proc { state: "stopped".into(), ..Default::default() });
    if p.state.is_empty() { p.state = "stopped".into(); }
    f(p)
}
fn state_of(id: &str) -> String { with(id, |p| p.state.clone()) }
fn push_line(id: &str, line: &str) {
    with(id, |p| { p.log.push(line.to_string()); if p.log.len() > 20_000 { p.log.drain(..3000); } });
    emit("srv:log", json!({ "id": id, "line": line }));
}
fn set_state(id: &str, st: &str) { with(id, |p| p.state = st.into()); emit("srv:status", json!({ "id": id, "state": st })); }

pub fn states() -> Value { Value::Object(list().iter().map(|s| (s.id.clone(), json!(state_of(&s.id)))).collect()) }
pub fn log_of(id: &str) -> Vec<String> { with(id, |p| p.log.clone()) }

// ------------------------------------------------------------------ versions
fn label(kind: &str) -> &'static str { match kind { "paper" => "Paper", "fabric" => "Fabric", _ => "Vanilla" } }

fn cmp_version(a: &str, b: &str) -> std::cmp::Ordering {
    let p = |s: &str| s.split('.').map(|x| x.parse::<u64>().unwrap_or(0)).collect::<Vec<_>>();
    p(a).cmp(&p(b))
}

pub async fn versions(kind: &str, snapshots: bool) -> Result<Vec<String>, String> {
    if kind == "paper" {
        if let Ok(v3) = http::get_json::<Value>("https://fill.papermc.io/v3/projects/paper", 8000).await {
            let all: Vec<String> = match &v3["versions"] {
                Value::Array(a) => a.iter().filter_map(|v| v.as_str().map(String::from)).collect(),
                Value::Object(o) => o.values().flat_map(|v| v.as_array().cloned().unwrap_or_default()).filter_map(|v| v.as_str().map(String::from)).collect(),
                _ => vec![],
            };
            let mut list: Vec<String> = all.into_iter().filter(|v| v.chars().next().map(|c| c.is_ascii_digit()).unwrap_or(false) && !v.contains('-')).collect();
            list.sort_by(|a, b| cmp_version(b, a)); list.dedup();
            if !list.is_empty() { return Ok(list); }
        }
        let v2: Value = http::get_json("https://api.papermc.io/v2/projects/paper", 8000).await?;
        return Ok(v2["versions"].as_array().cloned().unwrap_or_default().iter().rev().filter_map(|v| v.as_str()).filter(|v| !v.contains('-')).map(String::from).collect());
    }
    let m: Value = http::get_json("https://piston-meta.mojang.com/mc/game/version_manifest_v2.json", 10_000).await?;
    let mut ids: Vec<String> = m["versions"].as_array().cloned().unwrap_or_default().iter()
        .filter(|v| v["type"] == "release" || (snapshots && v["type"] == "snapshot")).filter_map(|v| v["id"].as_str().map(String::from)).collect();
    if kind == "fabric" {
        let fab: Vec<Value> = http::get_json("https://meta.fabricmc.net/v2/versions/game", 10_000).await.unwrap_or_default();
        let ok: std::collections::HashSet<&str> = fab.iter().filter_map(|f| f["version"].as_str()).collect();
        ids.retain(|i| ok.contains(i.as_str()));
    }
    Ok(ids)
}

/// Known Mojang Java baselines avoid a network manifest lookup on repeat server starts.
fn known_java_major(v: &str) -> Option<u32> {
    let re = Regex::new(r"^(\d+)\.(\d+)(?:\.(\d+))?").unwrap();
    let c = re.captures(v)?;
    let minor: u32 = c[2].parse().ok()?;
    let patch: u32 = c.get(3).and_then(|p| p.as_str().parse().ok()).unwrap_or(0);
    Some(if minor == 21 || (minor == 20 && patch >= 5) { 21 } else if (18..=20).contains(&minor) { 17 } else if minor == 17 { 16 } else if minor <= 16 { 8 } else { return None })
}

struct Src { url: String, hash: Option<Hash> }
async fn jar_source(s: &Hosted) -> Result<Src, String> {
    let v = &s.mc_version;
    match s.kind.as_str() {
        "paper" => {
            if let Ok(b) = http::get_json::<Value>(&format!("https://fill.papermc.io/v3/projects/paper/versions/{v}/builds/latest"), 10_000).await {
                if let Some(u) = b["downloads"]["server:default"]["url"].as_str() {
                    return Ok(Src { url: u.into(), hash: b["downloads"]["server:default"]["checksums"]["sha256"].as_str().map(|h| Hash { alg: "sha256", hex: h.into() }) });
                }
            }
            let r: Value = http::get_json(&format!("https://api.papermc.io/v2/projects/paper/versions/{v}/builds"), 10_000).await?;
            let last = r["builds"].as_array().and_then(|b| b.last()).ok_or(format!("Paper has no build for {v}."))?;
            let name = last["downloads"]["application"]["name"].as_str().unwrap_or("");
            Ok(Src { url: format!("https://api.papermc.io/v2/projects/paper/versions/{v}/builds/{}/downloads/{name}", last["build"]), hash: last["downloads"]["application"]["sha256"].as_str().map(|h| Hash { alg: "sha256", hex: h.into() }) })
        }
        "fabric" => {
            let (l, i) = tokio::join!(http::get_json::<Vec<Value>>("https://meta.fabricmc.net/v2/versions/loader", 10_000), http::get_json::<Vec<Value>>("https://meta.fabricmc.net/v2/versions/installer", 10_000));
            let stable = |l: Vec<Value>| l.into_iter().find(|x| x["stable"] == true).and_then(|x| x["version"].as_str().map(String::from));
            let (l, i) = (stable(l?), stable(i?));
            match (l, i) { (Some(l), Some(i)) => Ok(Src { url: format!("https://meta.fabricmc.net/v2/versions/loader/{v}/{l}/{i}/server/jar"), hash: None }), _ => Err("Could not find a Fabric loader.".into()) }
        }
        _ => {
            let man = engine::load_vanilla(&store::game_dir(), v).await?;
            let srv = &man["downloads"]["server"];
            let url = srv["url"].as_str().ok_or(format!("Minecraft {v} has no server download."))?;
            Ok(Src { url: url.into(), hash: srv["sha1"].as_str().map(Hash::sha1) })
        }
    }
}

pub fn addon_folder(kind: &str) -> Option<&'static str> { match kind { "paper" => Some("plugins"), "fabric" => Some("mods"), _ => None } }

/// Downloads the jar and Java, and writes first-run files. Safe to run again (it is also how version changes work).
async fn provision(s: Hosted) -> Result<(), String> {
    let dir = server_dir(&s.id);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    with(&s.id, |p| p.setup = true);
    let id = s.id.clone();
    let report = {
        let id = id.clone();
        move |label: &str, progress: Option<f64>| emit("srv:status", json!({ "id": id, "state": state_of(&id), "label": label, "progress": progress }))
    };
    let result: Result<(), String> = async {
        report("Preparing server files and Java", None);
        let root = store::game_dir();
        let (src, man) = tokio::join!(jar_source(&s), engine::load_vanilla(&root, &s.mc_version));
        let (src, man) = (src?, man?);
        let done = Arc::new(std::sync::atomic::AtomicI64::new(0));
        let (r1, r2, kind, ver) = (report.clone(), report.clone(), label(&s.kind), s.mc_version.clone());
        let major = man["javaVersion"]["majorVersion"].as_u64().unwrap_or(8) as u32;
        let jar_path = dir.join("server.jar");
        let jar_opts = DlOpts {
            hash: src.hash.clone(),
            on_bytes: Some(Arc::new(move |d| { let n = done.fetch_add(d, std::sync::atomic::Ordering::Relaxed) + d; r1(&format!("Downloading {kind} {ver} ({} MB)", n.max(0) / 1_048_576), None); })),
            ..Default::default()
        };
        let jar = http::download_file(&src.url, &jar_path, &jar_opts);
        let jv = async { let j = java::ensure_java(&root, major, move |r| r2("Preparing Java runtime", r)).await?; with(&s.id, |p| p.java = Some(j)); Ok::<(), String>(()) };
        let (a, b) = tokio::join!(jar, jv);
        a?; b?;
        let props = dir.join("server.properties");
        if !props.exists() { fs::write(&props, format!("server-port={}\nmotd=A PvpRac server\nonline-mode=true\n", s.port)).map_err(|e| e.to_string())?; }
        if let Some(add) = addon_folder(&s.kind) { let _ = fs::create_dir_all(dir.join(add)); }
        report("", None);
        Ok(())
    }.await;
    with(&s.id, |p| p.setup = false);
    if let Err(e) = &result { emit("srv:status", json!({ "id": s.id, "state": state_of(&s.id), "label": "", "progress": null, "error": e })); }
    result
}

// ------------------------------------------------------------------ CRUD
pub fn create(input: &Value) -> Result<Hosted, String> {
    let _g = LOCK.lock().unwrap();
    let l = list();
    let name = input["name"].as_str().map(|n| n.trim().to_string()).filter(|n| !n.is_empty()).unwrap_or("My Server".into());
    let mut slug: String = name.to_lowercase().chars().map(|c| if c.is_ascii_alphanumeric() { c } else { '-' }).collect();
    slug = slug.split('-').filter(|s| !s.is_empty()).collect::<Vec<_>>().join("-"); slug.truncate(20);
    if slug.is_empty() { slug = "server".into(); }
    let (mut id, mut n) = (slug.clone(), 1);
    while l.iter().any(|s| s.id == id) { n += 1; id = format!("{slug}-{n}"); }
    let mut port = 25565u16;
    while l.iter().any(|s| s.port == port) { port += 1; }
    let s = Hosted { id, name, kind: input["kind"].as_str().unwrap_or("paper").into(), mc_version: input["mcVersion"].as_str().unwrap_or("").into(),
        ram_mb: input["ramMb"].as_u64().unwrap_or(3072).max(1024), port, jvm_args: String::new(), dir: None };
    let mut all = l; all.push(s.clone()); write_all(&all);
    let s2 = s.clone();
    tauri::async_runtime::spawn(async move { if let Err(e) = provision(s2).await { crate::log(&format!("server setup failed: {e}")); } });
    Ok(s)
}

pub fn update(id: &str, patch: &Value) -> Result<Hosted, String> {
    let _g = LOCK.lock().unwrap();
    let cur = get(id)?;
    let mut v = serde_json::to_value(&cur).unwrap();
    for k in ["name", "ramMb", "port", "jvmArgs"] { if let Some(x) = patch.get(k) { v[k] = x.clone(); } }
    let mut next: Hosted = serde_json::from_value(v).map_err(|e| e.to_string())?;
    next.name = next.name.trim().chars().take(32).collect(); if next.name.is_empty() { next.name = cur.name.clone(); }
    let all: Vec<Hosted> = list().into_iter().map(|s| if s.id == id { next.clone() } else { s }).collect();
    write_all(&all);
    Ok(next)
}

pub fn remove(id: &str) -> Result<(), String> {
    if state_of(id) != "stopped" { return Err("Stop the server first.".into()); }
    let _g = LOCK.lock().unwrap();
    let custom = get(id).map(|s| s.dir.is_some()).unwrap_or(false);
    let dir = server_dir(id);
    let all: Vec<Hosted> = list().into_iter().filter(|s| s.id != id).collect();
    write_all(&all);
    procs().lock().unwrap().remove(id);
    // A server that lives in a shared folder is only taken off this PC's list: its files belong to everyone who shares it.
    if !custom { let _ = fs::remove_dir_all(dir); }
    Ok(())
}

pub async fn retry_setup(id: &str) -> Result<(), String> { provision(get(id)?).await }

pub async fn change_version(id: &str, kind: &str, mc: &str) -> Result<(), String> {
    if state_of(id) != "stopped" { return Err("Stop the server first.".into()); }
    let cur = get(id)?;
    let dir = server_dir(id);
    if dir.join("server.jar").exists() { create_backup(id).await?; }
    for d in ["libraries", "versions", "cache"] { let _ = fs::remove_dir_all(dir.join(d)); }
    let next = Hosted { kind: kind.into(), mc_version: mc.into(), ..cur };
    { let _g = LOCK.lock().unwrap(); let all: Vec<Hosted> = list().into_iter().map(|s| if s.id == id { next.clone() } else { s }).collect(); write_all(&all); }
    provision(next).await
}

// ------------------------------------------------------------------ running
fn clean_line(raw: &str) -> String {
    let ansi = Regex::new(r"\x1B\[[0-?]*[ -/]*[@-~]|\x1B\][^\x07]*(?:\x07|\x1B\\)|§[0-9A-FK-ORXa-fk-orx]|[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]").unwrap();
    ansi.replace_all(raw, "").trim_end().to_string()
}

pub async fn start(id: &str) -> Result<(), String> {
    // A shared server first takes the lock that says "this PC runs it now" (and refuses when another PC already does).
    crate::share::before_start(id).await?;
    let r = start_inner(id).await;
    if r.is_err() || state_of(id) == "stopped" { crate::share::release(id); }   // it did not start: give the lock back at once
    r
}

async fn start_inner(id: &str) -> Result<(), String> {
    let s = get(id)?;
    let skip = with(id, |p| p.state != "stopped" || p.setup);
    if skip { return Ok(()); }
    let dir = server_dir(id);
    if !dir.join("server.jar").exists() { return Err("The server files are not installed yet. Finish server setup first.".into()); }
    let game_dir = store::game_dir();
    let mut java = with(id, |p| p.java.clone()).filter(|j| j.exists());
    if java.is_none() {
        let major = match known_java_major(&s.mc_version) { Some(m) => m, None => engine::load_vanilla(&game_dir, &s.mc_version).await?["javaVersion"]["majorVersion"].as_u64().unwrap_or(8) as u32 };
        let j = java::ensure_java(&game_dir, major, |_| {}).await?;
        with(id, |p| p.java = Some(j.clone()));
        java = Some(j);
    }
    fs::write(dir.join("eula.txt"), "eula=true\n").map_err(|e| e.to_string())?;
    set_prop(&dir.join("server.properties"), "server-port", &s.port.to_string())?;
    with(id, |p| p.log.clear());
    set_state(id, "starting");
    push_line(id, &format!("[PvpRac] Starting {} {} on port {}", label(&s.kind), s.mc_version, s.port));

    let mut args: Vec<String> = vec![format!("-Xmx{}M", s.ram_mb), format!("-Xms{}M", s.ram_mb.min(512))];
    args.extend(["-XX:+UseG1GC", "-XX:+ParallelRefProcEnabled", "-XX:MaxGCPauseMillis=200", "-XX:+DisableExplicitGC", "-Dfile.encoding=UTF-8"].map(String::from));
    args.extend(engine::split_args(&s.jvm_args));
    args.extend(["-jar", "server.jar", "nogui"].map(String::from));
    let mut cmd = Command::new(java.unwrap());
    cmd.args(&args).current_dir(&dir).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped());
    launcher::no_window(&mut cmd);
    let mut child = match cmd.spawn() { Ok(c) => c, Err(e) => { push_line(id, &format!("[PvpRac] Could not start Java: {e}")); set_state(id, "stopped"); return Ok(()); } };

    let (tx, mut rx) = mpsc::unbounded_channel::<String>();
    let mut stdin = child.stdin.take().unwrap();
    tokio::spawn(async move { while let Some(l) = rx.recv().await { if stdin.write_all(l.as_bytes()).await.is_err() { break; } let _ = stdin.flush().await; } });
    let kill = Arc::new(Notify::new());
    with(id, |p| { p.stdin = Some(tx); p.kill = Some(kill.clone()); p.pid = child.id(); p.started = Some(Instant::now()); });

    let mut pumps = Vec::new();
    for r in [child.stdout.take().map(|r| Box::new(r) as Box<dyn tokio::io::AsyncRead + Send + Unpin>), child.stderr.take().map(|r| Box::new(r) as Box<dyn tokio::io::AsyncRead + Send + Unpin>)].into_iter().flatten() {
        let id = id.to_string();
        pumps.push(tokio::spawn(async move {
            let mut rd = BufReader::new(r);
            let mut buf = Vec::new();
            let done_re = Regex::new(r"Done \(.*\)! For help").unwrap();
            loop {
                buf.clear();
                match rd.read_until(b'\n', &mut buf).await { Ok(0) | Err(_) => break, Ok(_) => {} }
                let line = clean_line(&String::from_utf8_lossy(&buf));
                if line.is_empty() { continue; }
                push_line(&id, &line);
                if done_re.is_match(&line) && state_of(&id) == "starting" { set_state(&id, "running"); }
            }
        }));
    }
    let id = id.to_string();
    tokio::spawn(async move {
        let code = tokio::select! {
            s = child.wait() => s.ok().and_then(|s| s.code()),
            _ = kill.notified() => { let _ = child.kill().await; child.wait().await.ok().and_then(|s| s.code()) }
        };
        for p in pumps { let _ = p.await; }
        let restart = with(&id, |p| { p.stdin = None; p.kill = None; p.pid = None; p.started = None; std::mem::take(&mut p.restart) });
        push_line(&id, &format!("[PvpRac] Server stopped (code {})", code.map(|c| c.to_string()).unwrap_or("?".into())));
        set_state(&id, "stopped");
        if !restart { crate::share::release(&id); }
        if restart { if let Err(e) = start_boxed(id.clone()).await { push_line(&id, &format!("[PvpRac] {e}")); } }
    });
    Ok(())
}

/// Boxed indirection so `start` can re-enter itself (restart) without an infinitely sized future.
fn start_boxed(id: String) -> std::pin::Pin<Box<dyn std::future::Future<Output = Result<(), String>> + Send>> { Box::pin(async move { start(&id).await }) }

fn write_stdin(id: &str, text: String) { with(id, |p| { if let Some(tx) = &p.stdin { let _ = tx.send(text); } }); }

pub fn stop(id: &str) {
    let ok = with(id, |p| p.stdin.is_some() && (p.state == "running" || p.state == "starting"));
    if !ok { return; }
    set_state(id, "stopping");
    write_stdin(id, "stop\n".into());
}
pub async fn restart(id: &str) -> Result<(), String> {
    if state_of(id) == "stopped" { return start(id).await; }
    with(id, |p| p.restart = true);
    stop(id);
    Ok(())
}
pub fn kill(id: &str) { with(id, |p| { p.restart = false; if let Some(k) = &p.kill { k.notify_one(); } }); }
pub fn command(id: &str, cmd: &str) {
    let c = cmd.trim();
    if c.is_empty() || with(id, |p| p.stdin.is_none()) { return; }
    push_line(id, &format!("> {c}"));
    write_stdin(id, format!("{c}\n"));
}

/// Called when the launcher quits: ask every server to save and stop, then force-kill after a grace period.
pub async fn stop_all() {
    let ids: Vec<String> = procs().lock().unwrap().iter().filter(|(_, p)| p.stdin.is_some()).map(|(k, _)| k.clone()).collect();
    if ids.is_empty() { return; }
    for id in &ids { stop(id); }
    let deadline = Instant::now() + Duration::from_secs(20);
    while Instant::now() < deadline && ids.iter().any(|i| with(i, |p| p.stdin.is_some())) { tokio::time::sleep(Duration::from_millis(200)).await; }
    for id in &ids { kill(id); }
    crate::share::release_all();
}

// ------------------------------------------------------------------ metrics
fn dir_size(dir: &Path, budget: &mut i64) -> u64 {
    let Ok(rd) = fs::read_dir(dir) else { return 0 };
    let mut total = 0;
    for e in rd.flatten() {
        *budget -= 1; if *budget <= 0 { break; }
        if let Ok(m) = e.metadata() { total += if m.is_dir() { dir_size(&e.path(), budget) } else { m.len() }; }
    }
    total
}

fn storage_cache() -> &'static Mutex<HashMap<String, (u64, Instant)>> { static C: OnceLock<Mutex<HashMap<String, (u64, Instant)>>> = OnceLock::new(); C.get_or_init(Default::default) }

pub async fn metrics(id: &str) -> Result<Value, String> {
    let s = get(id)?;
    let (pid, uptime) = with(id, |p| (p.pid, p.started.map(|t| t.elapsed().as_secs()).unwrap_or(0)));
    let (mut cpu, mut ram): (Option<f64>, Option<u64>) = (None, None);
    if let Some(pid) = pid {
        let mut c = Command::new("ps"); c.args(["-o", "%cpu=", "-o", "rss=", "-p", &pid.to_string()]);
        #[cfg(windows)]
        { c = Command::new("powershell.exe"); c.args(["-NoProfile", "-NonInteractive", "-Command", &format!("$p=Get-Process -Id {pid} -ErrorAction Stop; \"$($p.CPU) $($p.WorkingSet64)\"")]); launcher::no_window(&mut c); }
        c.stdin(Stdio::null());
        if let Ok(Ok(out)) = tokio::time::timeout(Duration::from_millis(2500), c.output()).await {
            let text = String::from_utf8_lossy(&out.stdout).to_string();
            let parts: Vec<&str> = text.split_whitespace().collect();
            if parts.len() >= 2 {
                #[cfg(windows)] { ram = parts[1].parse::<f64>().ok().map(|b| b as u64); cpu = Some(0.0); }
                #[cfg(not(windows))] { cpu = parts[0].parse::<f64>().ok().map(|c| c.clamp(0.0, 100.0)); ram = parts[1].parse::<u64>().ok().map(|k| k * 1024); }
            }
        }
    }
    let cached = storage_cache().lock().unwrap().get(id).cloned();
    let storage = match cached { Some((b, at)) if at.elapsed() < Duration::from_secs(20) => b, _ => {
        let dir = server_dir(id);
        let b = tokio::task::spawn_blocking(move || dir_size(&dir, &mut 30_000)).await.unwrap_or(0);
        storage_cache().lock().unwrap().insert(id.to_string(), (b, Instant::now())); b
    } };
    Ok(json!({ "cpuPercent": cpu, "ramBytes": ram, "ramLimitBytes": s.ram_mb * 1024 * 1024, "storageBytes": storage, "diskFreeBytes": 0, "uptimeSeconds": uptime }))
}

// ------------------------------------------------------------------ files
/// Resolves a path inside the server folder and refuses anything that escapes it.
fn safe(id: &str, rel: &str) -> Result<PathBuf, String> {
    let base = server_dir(id);
    let mut out = base.clone();
    for c in Path::new(rel).components() {
        match c { Component::Normal(p) => out.push(p), Component::CurDir => {}, _ => return Err("That path is outside the server folder.".into()) }
    }
    Ok(out)
}

pub fn list_dir(id: &str, rel: &str) -> Result<Value, String> {
    let dir = safe(id, rel)?;
    let Ok(rd) = fs::read_dir(&dir) else { return Ok(json!([])) };
    let mut v: Vec<(String, bool, u64)> = rd.flatten().map(|e| { let m = e.metadata().ok(); let d = m.as_ref().map(|m| m.is_dir()).unwrap_or(false); (e.file_name().to_string_lossy().to_string(), d, if d { 0 } else { m.map(|m| m.len()).unwrap_or(0) }) }).collect();
    v.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.to_lowercase().cmp(&b.0.to_lowercase())));
    Ok(Value::Array(v.into_iter().map(|(name, dir, size)| json!({ "name": name, "dir": dir, "size": size })).collect()))
}
pub fn read_text(id: &str, rel: &str) -> Result<String, String> {
    let f = safe(id, rel)?;
    if fs::metadata(&f).map_err(|e| e.to_string())?.len() > 1_000_000 { return Err("That file is too large to edit here.".into()); }
    fs::read_to_string(f).map_err(|e| e.to_string())
}
pub fn write_text(id: &str, rel: &str, text: &str) -> Result<(), String> { fs::write(safe(id, rel)?, text).map_err(|e| e.to_string()) }
pub fn delete_entry(id: &str, rel: &str) -> Result<(), String> {
    let f = safe(id, rel)?;
    if f == server_dir(id) { return Err("Cannot delete the server folder itself.".into()); }
    (if f.is_dir() { fs::remove_dir_all(&f) } else { fs::remove_file(&f) }).map_err(|e| e.to_string())
}
pub fn rename_entry(id: &str, rel: &str, new_name: &str) -> Result<(), String> {
    let old = safe(id, rel)?;
    let name = new_name.trim();
    if name.is_empty() || name == "." || name == ".." || name.chars().any(|c| "\\/<>:\"|?*".contains(c) || (c as u32) < 32) { return Err("Enter a valid file name.".into()); }
    if old == server_dir(id) { return Err("Cannot rename the server folder itself.".into()); }
    if !old.exists() { return Err("That file no longer exists.".into()); }
    let target = old.with_file_name(name);
    if target.exists() { return Err("A file with that name already exists.".into()); }
    fs::rename(old, target).map_err(|e| e.to_string())
}
pub fn add_files(id: &str, rel: &str, sources: &[PathBuf]) -> Result<(), String> {
    let dir = safe(id, rel)?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    for s in sources { if let Some(n) = s.file_name() { fs::copy(s, dir.join(n)).map_err(|e| e.to_string())?; } }
    Ok(())
}
pub async fn download_into(id: &str, rel: &str, url: &str) -> Result<String, String> {
    if !url.to_lowercase().starts_with("https://") { return Err("Only https links are allowed.".into()); }
    let parsed = reqwest::Url::parse(url).map_err(|e| e.to_string())?;
    let name = parsed.path_segments().and_then(|s| s.last()).unwrap_or("").to_string();
    if !name.to_lowercase().ends_with(".jar") || name.contains("..") || name.contains('/') || name.contains('\\') { return Err("The link must point to a .jar file.".into()); }
    http::download_file(url, &safe(id, rel)?.join(&name), &DlOpts::default()).await?;
    Ok(name)
}

// ------------------------------------------------------------------ server.properties
pub fn read_props(file: &Path) -> HashMap<String, String> {
    let mut out = HashMap::new();
    let Ok(text) = fs::read_to_string(file) else { return out };
    for line in text.lines() {
        let t = line.trim();
        if t.is_empty() || t.starts_with('#') || t.starts_with('!') { continue; }
        if let Some(i) = t.find(|c| c == '=' || c == ':') { out.insert(t[..i].trim().to_string(), t[i + 1..].trim().to_string()); }
    }
    out
}
/// Changes one key and keeps every other line (comments, order, unknown keys) exactly as it was.
pub fn set_prop(file: &Path, key: &str, value: &str) -> Result<(), String> {
    if key.is_empty() || !key.chars().all(|c| c.is_ascii_alphanumeric() || "_.-".contains(c)) || value.contains(['\r', '\n']) { return Err("Invalid setting.".into()); }
    let text = fs::read_to_string(file).unwrap_or_default();
    let mut found = false;
    let mut lines: Vec<String> = text.lines().map(|l| {
        let t = l.trim_start();
        if !t.starts_with('#') && !t.starts_with('!') {
            if let Some(i) = t.find(|c| c == '=' || c == ':') { if t[..i].trim() == key { found = true; return format!("{key}={value}"); } }
        }
        l.to_string()
    }).collect();
    if !found { lines.push(format!("{key}={value}")); }
    if let Some(p) = file.parent() { let _ = fs::create_dir_all(p); }
    fs::write(file, lines.join("\n") + "\n").map_err(|e| e.to_string())
}
pub fn get_props(id: &str) -> HashMap<String, String> { read_props(&server_dir(id).join("server.properties")) }
pub fn set_server_prop(id: &str, key: &str, value: &str) -> Result<HashMap<String, String>, String> {
    set_prop(&server_dir(id).join("server.properties"), key, value)?;
    if key == "server-port" { if let Ok(p) = value.parse::<u16>() { update(id, &json!({ "port": p }))?; } }
    Ok(get_props(id))
}

// ------------------------------------------------------------------ backups
const SKIP: [&str; 8] = ["backups", "logs", "cache", "libraries", "versions", "server.jar", "crash-reports", "session.lock"];
fn backups_dir(id: &str) -> PathBuf { server_dir(id).join("backups") }

pub fn list_backups(id: &str) -> Value {
    let Ok(rd) = fs::read_dir(backups_dir(id)) else { return json!([]) };
    let mut v: Vec<(String, u64, String)> = rd.flatten().filter(|e| e.file_name().to_string_lossy().ends_with(".tar.gz")).filter_map(|e| {
        let m = e.metadata().ok()?;
        let t: chrono::DateTime<chrono::Utc> = m.modified().ok()?.into();
        Some((e.file_name().to_string_lossy().to_string(), m.len(), t.to_rfc3339()))
    }).collect();
    v.sort_by(|a, b| b.0.cmp(&a.0));
    Value::Array(v.into_iter().map(|(name, size, time)| json!({ "name": name, "size": size, "time": time })).collect())
}

fn add_tree<W: std::io::Write>(b: &mut tar::Builder<W>, base: &Path, rel: &Path) -> std::io::Result<()> {
    let full = base.join(rel);
    if full.is_dir() {
        b.append_dir(rel, &full)?;
        for e in fs::read_dir(&full)?.flatten() {
            if e.file_name() == "session.lock" { continue; }
            let _ = add_tree(b, base, &rel.join(e.file_name()));   // a file that vanishes mid-backup is skipped
        }
        Ok(())
    } else { b.append_path_with_name(&full, rel) }
}

pub async fn create_backup(id: &str) -> Result<String, String> {
    let running = state_of(id) == "running";
    if running { write_stdin(id, "save-off\nsave-all flush\n".into()); tokio::time::sleep(Duration::from_secs(3)).await; }
    let (dir, out_dir) = (server_dir(id), backups_dir(id));
    let name = format!("backup-{}.tar.gz", chrono::Utc::now().format("%Y-%m-%d-%H-%M-%S"));
    let n2 = name.clone();
    let res = tokio::task::spawn_blocking(move || -> Result<(), String> {
        fs::create_dir_all(&out_dir).map_err(|e| e.to_string())?;
        let f = fs::File::create(out_dir.join(&n2)).map_err(|e| e.to_string())?;
        let mut b = tar::Builder::new(flate2::write::GzEncoder::new(f, flate2::Compression::default()));
        for e in fs::read_dir(&dir).map_err(|e| e.to_string())?.flatten() {
            let n = e.file_name().to_string_lossy().to_string();
            if SKIP.contains(&n.as_str()) { continue; }
            add_tree(&mut b, &dir, Path::new(&n)).map_err(|e| e.to_string())?;
        }
        b.into_inner().and_then(|g| g.finish()).map_err(|e| e.to_string())?;
        Ok(())
    }).await.map_err(|e| e.to_string())?;
    if running { write_stdin(id, "save-on\n".into()); }
    res.map(|_| name)
}

fn check_name(name: &str) -> Result<(), String> { if name.contains('/') || name.contains('\\') || name.contains("..") { Err("Invalid backup name.".into()) } else { Ok(()) } }

pub async fn restore_backup(id: &str, name: &str) -> Result<(), String> {
    if state_of(id) != "stopped" { return Err("Stop the server first.".into()); }
    check_name(name)?;
    let (archive, dir) = (backups_dir(id).join(name), server_dir(id));
    tokio::task::spawn_blocking(move || -> Result<(), String> {
        // Replace whole top-level folders (worlds, plugins) instead of mixing old and new files.
        let mut tops = std::collections::HashSet::new();
        let mut ar = tar::Archive::new(flate2::read::GzDecoder::new(fs::File::open(&archive).map_err(|e| e.to_string())?));
        for e in ar.entries().map_err(|e| e.to_string())?.flatten() {
            let p = e.path().map_err(|e| e.to_string())?.to_path_buf();
            if p.components().count() > 1 { if let Some(Component::Normal(t)) = p.components().next() { tops.insert(t.to_os_string()); } }
        }
        for t in tops { let _ = fs::remove_dir_all(dir.join(t)); }
        tar::Archive::new(flate2::read::GzDecoder::new(fs::File::open(&archive).map_err(|e| e.to_string())?)).unpack(&dir).map_err(|e| e.to_string())
    }).await.map_err(|e| e.to_string())?
}
pub fn delete_backup(id: &str, name: &str) -> Result<(), String> { check_name(name)?; let _ = fs::remove_file(backups_dir(id).join(name)); Ok(()) }
