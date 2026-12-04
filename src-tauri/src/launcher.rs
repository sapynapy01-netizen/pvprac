//! Press Play -> game window. A warm launch (everything already installed) touches no network except an expiring login refresh.
use crate::{
    auth, discord, engine, java, profiles, store,
    http::{self, Progress},
};
use serde_json::{json, Value};
use std::{
    collections::{HashMap, HashSet},
    fs,
    path::PathBuf,
    process::Stdio,
    sync::{Arc, Mutex, OnceLock},
    time::Duration,
};
use crate::procstats;
use tauri::{AppHandle, Emitter, Manager};
use tokio::{io::{AsyncBufReadExt, BufReader}, process::Command, sync::Notify};

/// Tuned G1 settings (small, frequent young collections = no big GC hitches) plus startup-friendly flags. Safe on Java 8 to 25.
const PERF_FLAGS: [&str; 21] = [
    "-XX:+UnlockExperimentalVMOptions", "-XX:+UseG1GC", "-XX:MaxGCPauseMillis=37", "-XX:+ParallelRefProcEnabled", "-XX:+DisableExplicitGC",
    "-XX:G1NewSizePercent=30", "-XX:G1MaxNewSizePercent=40", "-XX:G1HeapRegionSize=8M", "-XX:G1ReservePercent=20", "-XX:G1HeapWastePercent=5",
    "-XX:G1MixedGCCountTarget=4", "-XX:InitiatingHeapOccupancyPercent=15", "-XX:G1MixedGCLiveThresholdPercent=90", "-XX:G1RSetUpdatingPauseTimePercent=5",
    "-XX:SurvivorRatio=32", "-XX:MaxTenuringThreshold=1", "-XX:+PerfDisableSharedMem",
    "-Xshare:auto", "-Dorg.lwjgl.util.NoChecks=true", "-Dsun.java2d.d3d=false", "-Dfml.ignoreInvalidMinecraftCertificates=true",
];


fn running() -> &'static Mutex<HashSet<String>> { static R: OnceLock<Mutex<HashSet<String>>> = OnceLock::new(); R.get_or_init(Default::default) }
fn killers() -> &'static Mutex<HashMap<String, Arc<Notify>>> { static R: OnceLock<Mutex<HashMap<String, Arc<Notify>>>> = OnceLock::new(); R.get_or_init(Default::default) }
fn killed() -> &'static Mutex<HashSet<String>> { static R: OnceLock<Mutex<HashSet<String>>> = OnceLock::new(); R.get_or_init(Default::default) }

/// Every running copy of a profile: the first is keyed by the profile id, extra ones by "<id>#2", "<id>#3"...
pub fn alive(id: &str) -> bool { let p = format!("{id}#"); running().lock().unwrap().iter().any(|k| k == id || k.starts_with(&p)) }

pub fn kill_game(id: &str) {
    let prefix = format!("{id}#");
    let hit: Vec<(String, Arc<Notify>)> = killers().lock().unwrap().iter().filter(|(k, _)| k.as_str() == id || k.starts_with(&prefix)).map(|(k, n)| (k.clone(), n.clone())).collect();
    for (k, n) in hit { killed().lock().unwrap().insert(k); n.notify_one(); }
}

/// Instant Launch was switched off: stop every hidden game nobody has claimed yet, so it stops using memory.
pub fn drop_prelaunched() {
    let ids: Vec<String> = prelaunched().lock().unwrap().iter().filter(|(_, e)| !e.claimed.load(std::sync::atomic::Ordering::SeqCst)).map(|(k, _)| k.clone()).collect();
    for id in ids { kill_game(&id); }
}

/// True when this profile's game files, loader and natives were already downloaded by a previous launch or prewarm.
pub fn is_prepared(prof: &profiles::Profile) -> bool {
    let root = store::game_dir();
    let inst = profiles::instance_dir(&prof.id);
    let Some(st) = store::read_json::<Value>(&state_file(&inst)) else { return false };
    st["mc"] == prof.mc_version.as_str() && st["loader"] == prof.loader.as_str() && st["loaderVersion"] == json!(prof.loader_version)
        && root.join("versions").join(&prof.mc_version).join(format!("{}.jar", prof.mc_version)).exists()
}

fn state_file(inst: &std::path::Path) -> PathBuf { inst.join(".blockforge-state.json") }
pub fn clear_state(inst: &std::path::Path) { let _ = fs::write(state_file(inst), "{}"); }

// ---------- live game log (kept in memory even when the log window is closed) ----------
fn buffers() -> &'static Mutex<HashMap<String, Vec<String>>> { static R: OnceLock<Mutex<HashMap<String, Vec<String>>>> = OnceLock::new(); R.get_or_init(Default::default) }
pub fn get_log(id: &str) -> Vec<String> { buffers().lock().unwrap().get(id).cloned().unwrap_or_default() }
fn push_log(app: &AppHandle, id: &str, line: &str) {
    {
        let mut b = buffers().lock().unwrap();
        let v = b.entry(id.to_string()).or_default();
        v.push(line.to_string());
        if v.len() > 30_000 { v.drain(..5000); }
    }
    let _ = app.emit("game:log", json!({ "id": id, "line": line }));
}

pub fn open_log_window(app: &AppHandle, id: &str, title: &str) {
    let label = format!("log-{}", id.chars().map(|c| if c.is_ascii_alphanumeric() { c } else { '-' }).collect::<String>());
    if let Some(w) = app.get_webview_window(&label) { let _ = w.show(); let _ = w.set_focus(); return; }
    let q = format!("index.html?log={}&title={}", enc(id), enc(title));
    let _ = tauri::WebviewWindowBuilder::new(app, label, tauri::WebviewUrl::App(q.into()))
        .title(format!("{title} - PvpRac Console")).inner_size(1100.0, 720.0).min_inner_size(760.0, 480.0).build();
}
fn enc(s: &str) -> String { s.bytes().map(|b| if b.is_ascii_alphanumeric() || b"-_.~".contains(&b) { (b as char).to_string() } else { format!("%{b:02X}") }).collect() }

fn sh(cmd: &str, cwd: &std::path::Path) -> Command {
    let mut c = if cfg!(windows) { let mut c = Command::new("cmd"); c.args(["/C", cmd]); c } else { let mut c = Command::new("sh"); c.args(["-c", cmd]); c };
    c.current_dir(cwd).stdout(Stdio::null()).stderr(Stdio::null());
    no_window(&mut c);
    c
}
/// Game process: no console window, and ABOVE_NORMAL priority on Windows so background apps steal fewer frames.
pub fn game_flags(_c: &mut Command) {
    #[cfg(windows)] { _c.creation_flags(0x0800_0000 | 0x0000_8000); }
}
pub fn no_window(_c: &mut Command) {
    #[cfg(windows)] { _c.creation_flags(0x0800_0000); }
}

fn emit_state(app: &AppHandle, id: &str, stage: &str, label: &str, progress: Option<f64>, detail: Option<String>, error: Option<String>) {
    let mut v = json!({ "profileId": id, "stage": stage, "label": label, "progress": progress });
    if let Some(d) = detail { v["detail"] = json!(d); }
    if let Some(e) = error { v["error"] = json!(e); }
    let _ = app.emit("game:state", v);
}

fn span(from: f64, to: f64, ratio: Option<f64>) -> Option<f64> { ratio.map(|r| from + (to - from) * r.clamp(0.0, 1.0)) }
fn mb(n: u64) -> String { format!("{} MB", (n as f64 / 1_048_576.0).round() as u64) }

pub async fn start_game(app: AppHandle, profile_id: String, another: bool) {
    if !another {
        // A hidden prelaunched instance for this exact profile is already sitting there with its window ready to
        // go - claim it instead of starting a second, real one. Its own task takes it from here (shows the window,
        // restores priority, starts reporting stats) once it notices the claim.
        if let Some(entry) = prelaunched().lock().unwrap().remove(&profile_id) {
            entry.claimed.store(true, std::sync::atomic::Ordering::SeqCst);
            entry.claim.notify_one();
            crate::log(&format!("claiming hidden prelaunch for {profile_id}"));
            return;
        }
    }
    let key = {
        let mut r = running().lock().unwrap();
        if !r.contains(&profile_id) { r.insert(profile_id.clone()); profile_id.clone() }
        else if another { let mut n = 2; loop { let k = format!("{profile_id}#{n}"); if r.insert(k.clone()) { break k; } n += 1; } }
        else { return; }
    };
    if key == profile_id { buffers().lock().unwrap().insert(profile_id.clone(), Vec::new()); }
    let (app2, id2, key2) = (app.clone(), profile_id.clone(), key.clone());
    let fail = move |msg: String| {
        running().lock().unwrap().remove(&key2);
        if !alive(&id2) { on_game_exit(&app2); }
        crate::log(&format!("launch failed: {msg}"));
        push_log(&app2, &id2, &format!("[launcher] launch failed: {msg}"));
        if !alive(&id2) { emit_state(&app2, &id2, "error", "Could not launch", None, None, Some(msg)); }
    };
    if let Err(e) = run(&app, &profile_id, &key, None).await { fail(e); }
}

/// While the game runs, the launcher drops to low CPU priority so it never competes for frames.
#[cfg(windows)]
fn set_launcher_priority(low: bool) {
    extern "system" { fn GetCurrentProcess() -> isize; fn SetPriorityClass(h: isize, c: u32) -> i32; }
    unsafe { SetPriorityClass(GetCurrentProcess(), if low { 0x4000 } else { 0x20 }); }
}
#[cfg(not(windows))]
fn set_launcher_priority(_low: bool) {}

/// Laptops with two GPUs often run Minecraft on the weak one. This asks Windows to use the high-performance GPU for Java.
#[cfg(windows)]
async fn prefer_fast_gpu(java: &std::path::Path) {
    let mut paths = vec![java.to_path_buf()];
    if let Some(dir) = java.parent() { paths.push(dir.join("javaw.exe")); }
    for p in paths {
        let mut c = Command::new("reg");
        c.args(["add", r"HKCU\Software\Microsoft\DirectX\UserGpuPreferences", "/v", &p.to_string_lossy(), "/t", "REG_SZ", "/d", "GpuPreference=2;", "/f"]);
        no_window(&mut c);
        let _ = tokio::time::timeout(Duration::from_secs(3), c.status()).await;
    }
}
#[cfg(not(windows))]
async fn prefer_fast_gpu(_java: &std::path::Path) {}

/// First-run video options for a NEW profile. For existing profiles only two keys are added if missing:
/// the accessibility onboarding screen (it turns on the Windows-style narrator voice on first launch) is switched off.
fn write_default_options(inst: &std::path::Path) {
    let f = inst.join("options.txt");
    if !f.exists() {
        let _ = fs::write(f, "onboardAccessibility:false\nnarrator:0\nrenderDistance:10\nsimulationDistance:8\nmaxFps:260\nenableVsync:false\nentityShadows:false\nparticles:1\nbiomeBlendRadius:2\nmipmapLevels:2\nfancyGraphics:false\ngraphicsMode:0\nentityDistanceScaling:0.8\nfullscreen:false\n");
        return;
    }
    let Ok(txt) = fs::read_to_string(&f) else { return };
    let mut add = String::new();
    if !txt.lines().any(|l| l.starts_with("onboardAccessibility:")) { add.push_str("onboardAccessibility:false\n"); }
    if !txt.lines().any(|l| l.starts_with("narrator:")) { add.push_str("narrator:0\n"); }
    if !add.is_empty() { let sep = if txt.ends_with('\n') { "" } else { "\n" }; let _ = fs::write(&f, format!("{txt}{sep}{add}")); }
}

/// Runs shortly after startup: makes the next Play press faster (Java present, version json + Fabric profile on disk).
/// Does everything a launch needs except actually starting Java: downloads the version, its libraries/assets and
/// Fabric if used, and extracts natives. A launch that finds all of this already done (see `warm` in `run`) skips
/// straight to spawning the JVM, which is most of what makes "Play" feel instant.
/// The PvPrac client: built into the launcher, not into any profile. The jar is compiled into the launcher program itself,
/// written to the launcher's own folder, and handed to Fabric for every launch (`-Dfabric.addMods`), so it never sits in a
/// profile's mods folder, never shows up in its mod list and cannot be removed by accident. Only versions listed here have a client.
static CLIENT_1_21_1: &[u8] = include_bytes!("../../client/PvPractice-1.21.1.jar");
fn builtin_client(mc: &str) -> Option<(&'static str, &'static [u8])> {
    match mc { "1.21.1" => Some(("PvPractice-1.21.1.jar", CLIENT_1_21_1)), _ => None }
}

/// Path of the built-in client for this profile, or None when it does not apply (other versions / loaders, switched off,
/// or the player already has their own PvPractice jar in the profile, e.g. a development build).
fn builtin_client_path(inst: &std::path::Path, prof: &profiles::Profile, s: &Value) -> Option<String> {
    if prof.loader != "fabric" || s["fpsMods"] == false { return None; }
    let (name, bytes) = builtin_client(&prof.mc_version)?;
    // 0.4.14 - 0.4.17 copied the client into the profile's mods folder: take that copy out so the game never loads two.
    let _ = fs::remove_file(inst.join("mods").join("PvPractice-1.1.0.jar"));
    let _ = fs::remove_file(inst.join(".pvprac-defaults"));
    if crate::meta::scan_jars(inst).iter().any(|j| j.id == "pvprac") { return None; }
    let dir = store::user_dir().join("client");
    let file = dir.join(name);
    let same = fs::metadata(&file).map(|m| m.len() == bytes.len() as u64).unwrap_or(false);
    if !same {
        fs::create_dir_all(&dir).ok()?;
        let tmp = dir.join(format!("{name}.tmp"));
        fs::write(&tmp, bytes).ok()?;
        fs::rename(&tmp, &file).ok()?;
    }
    Some(file.to_string_lossy().to_string())
}

/// Fabric API goes into Fabric 1.21.1 profiles once (a mod the player deletes later is not re-added).
async fn ensure_fps_mods(inst: &std::path::Path, prof: &profiles::Profile, s: &Value) {
    const MARK: &str = ".pvprac-api-v1";
    if prof.loader != "fabric" || builtin_client(&prof.mc_version).is_none() || s["fpsMods"] == false || inst.join(MARK).exists() { return; }
    let old = inst.join(".pvprac-fps-v1");
    if old.exists() {
        for id in ["AANobbMI", "gvQqBUqZ", "uXXizFIs", "5ZwdcRRC", "NNAgCjsB", "nmDcB62a"] { let _ = crate::meta::remove_installed(inst, id); }
        let _ = fs::remove_file(&old);
    }
    let work = crate::meta::install_project(inst, "P7dR8mSH", "mod", &prof.mc_version, "fabric", false, 0, None, true);   // Fabric API
    if let Ok(Ok(_)) = tokio::time::timeout(std::time::Duration::from_secs(90), work).await { let _ = fs::write(inst.join(MARK), b"1"); }
}

async fn prepare_profile(root: &std::path::Path, prof: &profiles::Profile) -> Result<(), String> {
    if alive(&prof.id) { return Ok(()); } // never compete with a launch already using this profile's files
    let vanilla = engine::load_vanilla(root, &prof.mc_version).await?;
    let major = vanilla["javaVersion"]["majorVersion"].as_u64().unwrap_or(8) as u32;
    let jm = java::java_for(major);
    let s = store::settings();
    let custom_key = match jm { 8 => Some(("j8", "java8")), 17 => Some(("j17", "java17")), 21 => Some(("j21", "java21")), 25 => Some(("j25", "java25")), _ => None };
    if custom_key.map(|(o, _)| s["javaOverride"][o] != true).unwrap_or(true) { java::ensure_java(root, major, |_| {}).await?; }

    let inst = profiles::instance_dir(&prof.id);
    fs::create_dir_all(&inst).map_err(|e| e.to_string())?;
    ensure_fps_mods(&inst, prof, &s).await;
    let version_name = if prof.loader == "fabric" {
        let lv = prof.loader_version.as_deref().ok_or("This profile has no Fabric version. Recreate it from the Profiles page.")?;
        ensure_fabric(root, &prof.mc_version, lv).await?
    } else { prof.mc_version.clone() };
    let mut manifest = vanilla.clone();
    if prof.loader == "fabric" {
        let loader: Value = store::read_json(&root.join("versions").join(&version_name).join(format!("{version_name}.json"))).ok_or("The Fabric profile file is unreadable.")?;
        manifest = engine::merge_profiles(&vanilla, &loader);
    }

    let plan = engine::plan_install(&manifest, root, &prof.mc_version, &engine::current_ctx())?;
    let state: Option<Value> = store::read_json(&state_file(&inst));
    let warm = state.as_ref().map(|st| st["mc"] == prof.mc_version.as_str() && st["loader"] == prof.loader.as_str() && st["loaderVersion"] == json!(prof.loader_version)).unwrap_or(false);
    let index_same = state.as_ref().map(|st| st["assetIndex"] == plan.asset_index_id.as_str()).unwrap_or(false);
    if !warm || !index_same || http::needs_download(&plan.asset_index_task) || plan.tasks.iter().any(http::needs_download) {
        if alive(&prof.id) { return Ok(()); } // a real launch started while we were planning; let it take over
        engine::install_game(&plan, root, |_, _| {}).await?;
    }
    let natives_dir = root.join("versions").join(&version_name).join("natives");
    fs::create_dir_all(&natives_dir).map_err(|e| e.to_string())?;
    engine::extract_natives(&plan.natives, &natives_dir)?;
    let _ = fs::write(state_file(&inst), json!({ "mc": prof.mc_version, "loader": prof.loader, "loaderVersion": prof.loader_version, "assetIndex": plan.asset_index_id }).to_string());
    Ok(())
}

/// Gets the selected profile's version, mods and Java fully downloaded and extracted ahead of time, so pressing Play
/// usually only has to start the JVM. Runs once after startup, and again whenever the selected profile changes
/// (`profiles:select`) - including right after the launcher is opened automatically when the PC turns on, if the
/// person has turned that on in Settings ("Open on startup").
pub async fn prewarm(app: AppHandle) {
    let s = store::settings();
    if s["instantLaunch"] != true { return; }   // "Fast Play" switched off: prepare nothing ahead of time
    let sel = s["profile"].as_str().unwrap_or("");
    let Some(p) = profiles::get(sel).or_else(|| profiles::list().into_iter().next()) else { return };
    let root = store::game_dir();
    match prepare_profile(&root, &p).await {
        Ok(()) => {
            crate::log(&format!("prewarm: {} is ready to launch instantly", p.name));
            // Deliberately NO hidden game process: only the files are made ready (done above). Starting Minecraft itself in the
            // background used memory and CPU for people who may never press Play, and a window could flash on screen.
            let _ = (&app, &p);
        }
        Err(e) => crate::log(&format!("prewarm failed for {}: {e}", p.name)),
    }
}

struct PrelaunchEntry { claim: Arc<Notify>, claimed: Arc<std::sync::atomic::AtomicBool> }
fn prelaunched() -> &'static Mutex<HashMap<String, PrelaunchEntry>> { static R: OnceLock<Mutex<HashMap<String, PrelaunchEntry>>> = OnceLock::new(); R.get_or_init(Default::default) }

/// Starts the real game process for `prof` hidden in the background, at idle process priority and with its window
/// minimized the instant it appears, so a later Play press can just reveal it instead of starting one from scratch.
/// This is the only way to get genuinely close to an "instant" launch: `prepare_profile` already removes network/
/// Java/Fabric/asset work from the critical path, but the JVM booting and Minecraft building its renderer and
/// resource manager still takes real seconds that no launcher-side trick can skip - the only way around paying
/// that cost at Play time is to have already paid it before Play is pressed.
///
/// On by default; the Home page has a switch for it. Real trade-offs: a real JVM+Minecraft
/// process sits in memory (at idle priority, but not zero CPU/RAM) for as long as it's hidden and unclaimed; it
/// only covers whichever single profile was prelaunched (switching profiles falls back to a normal launch); and
/// Minecraft has no official "start hidden" flag, so the window can flash briefly before being minimized.
#[allow(dead_code)]
async fn prelaunch_profile(app: AppHandle, prof: profiles::Profile) {
    let id = prof.id.clone();
    if alive(&id) || prelaunched().lock().unwrap().contains_key(&id) { return; }
    let claim = Arc::new(Notify::new());
    let claimed = Arc::new(std::sync::atomic::AtomicBool::new(false));
    prelaunched().lock().unwrap().insert(id.clone(), PrelaunchEntry { claim: claim.clone(), claimed: claimed.clone() });
    crate::log(&format!("hidden prelaunch starting for {}", prof.name));
    let res = run(&app, &id, &id, Some((claim, claimed.clone()))).await;
    let was_claimed = claimed.load(std::sync::atomic::Ordering::SeqCst);
    if !was_claimed {
        prelaunched().lock().unwrap().remove(&id);
        match res {
            Ok(()) => crate::log(&format!("hidden prelaunch for {} ended without ever being played", prof.name)),
            Err(e) => crate::log(&format!("hidden prelaunch failed for {}: {e}", prof.name)),
        }
    } else if let Err(e) = res {
        // Claimed (the user pressed Play) but it still blew up before ever actually running - this is rare (it means
        // the failure happened in the few seconds between the claim and the game actually coming up) but the user
        // is waiting on this, so report it like a normal failed launch instead of only logging it.
        running().lock().unwrap().remove(&id);
        crate::log(&format!("launch failed: {e}"));
        push_log(&app, &id, &format!("[launcher] launch failed: {e}"));
        emit_state(&app, &id, "error", "Could not launch", None, None, Some(e));
    }
}

/// Low-level Windows process priority control for the hidden prelaunched game's own PID (not the launcher's own
/// process - see `set_launcher_priority` for that). Idle while hidden and unclaimed so it never competes with
/// whatever the person is actually doing; restored to the normal "playing" priority the moment it's claimed.
#[cfg(windows)]
fn set_pid_priority(os_pid: u32, idle: bool) {
    extern "system" { fn OpenProcess(access: u32, inherit: i32, pid: u32) -> isize; fn SetPriorityClass(h: isize, c: u32) -> i32; fn CloseHandle(h: isize) -> i32; }
    const PROCESS_SET_INFORMATION: u32 = 0x0200;
    unsafe {
        let h = OpenProcess(PROCESS_SET_INFORMATION, 0, os_pid);
        if h != 0 { SetPriorityClass(h, if idle { 0x0040 } else { 0x8000 }); CloseHandle(h); }
    }
}
#[cfg(not(windows))]
fn set_pid_priority(_os_pid: u32, _idle: bool) {}

/// Hides (or shows + brings to front) the game windows of a process. Used to keep a prelaunched game completely out of
/// sight (no window, no taskbar button) until a real Play press. Only the game's own GLFW window is touched, never the
/// helper windows Windows creates for input methods. Returns true if it found a window to act on.
#[cfg(windows)]
fn set_pid_windows(os_pid: u32, hide: bool) -> bool {
    extern "system" {
        fn EnumWindows(cb: extern "system" fn(isize, isize) -> i32, lparam: isize) -> i32;
        fn GetWindowThreadProcessId(hwnd: isize, pid: *mut u32) -> u32;
        fn GetClassNameW(hwnd: isize, buf: *mut u16, max: i32) -> i32;
        fn IsWindowVisible(hwnd: isize) -> i32;
        fn ShowWindow(hwnd: isize, cmd: i32) -> i32;
        fn SetForegroundWindow(hwnd: isize) -> i32;
    }
    struct Ctx { target: u32, hide: bool, hit: bool }
    extern "system" fn cb(hwnd: isize, lparam: isize) -> i32 {
        let ctx = unsafe { &mut *(lparam as *mut Ctx) };
        let mut pid: u32 = 0;
        unsafe { GetWindowThreadProcessId(hwnd, &mut pid); }
        if pid != ctx.target { return 1; }
        let mut name = [0u16; 16];
        let n = unsafe { GetClassNameW(hwnd, name.as_mut_ptr(), 16) } as usize;
        if String::from_utf16_lossy(&name[..n.min(16)]) != "GLFW30" { return 1; }
        unsafe {
            if ctx.hide {
                if IsWindowVisible(hwnd) != 0 { ShowWindow(hwnd, 0); ctx.hit = true; }   // SW_HIDE
            } else {
                ShowWindow(hwnd, 5);                                                      // SW_SHOW
                ShowWindow(hwnd, 9);                                                      // SW_RESTORE
                SetForegroundWindow(hwnd);
                ctx.hit = true;
            }
        }
        1
    }
    let mut ctx = Ctx { target: os_pid, hide, hit: false };
    unsafe { EnumWindows(cb, &mut ctx as *mut Ctx as isize); }
    ctx.hit
}
#[cfg(not(windows))]
fn set_pid_windows(_os_pid: u32, _hide: bool) -> bool { false }

/// Freezes (or thaws) every thread of a process. A prelaunched game that has finished loading is frozen: it keeps
/// its memory but uses no CPU or GPU at all until Play, and thawing it is instant.
#[cfg(windows)]
fn suspend_pid(os_pid: u32, suspend: bool) {
    #[link(name = "ntdll")]
    extern "system" { fn NtSuspendProcess(h: isize) -> i32; fn NtResumeProcess(h: isize) -> i32; }
    extern "system" { fn OpenProcess(access: u32, inherit: i32, pid: u32) -> isize; fn CloseHandle(h: isize) -> i32; }
    unsafe {
        let h = OpenProcess(0x0800, 0, os_pid);   // PROCESS_SUSPEND_RESUME
        if h != 0 { if suspend { NtSuspendProcess(h); } else { NtResumeProcess(h); } CloseHandle(h); }
    }
}
#[cfg(not(windows))]
fn suspend_pid(_os_pid: u32, _suspend: bool) {}

fn on_game_exit(app: &AppHandle) {
    set_launcher_priority(false);
    discord::set_game(None);
    if let Some(w) = app.get_webview_window("main") { let _ = w.show(); let _ = w.set_focus(); }
}

/// `claim_info` is `Some((claim, claimed))` only for a hidden hidden prelaunch (see `prelaunch_profile`): the game
/// is still started and prepared exactly as normal, but progress stays off the UI and "running"/stats/Discord/etc.
/// are held back until `claim` is notified, at which point this looks and behaves like a normal launch that just
/// happened to start unusually fast.
async fn run(app: &AppHandle, pid: &str, key: &str, claim_info: Option<(Arc<Notify>, Arc<std::sync::atomic::AtomicBool>)>) -> Result<(), String> {
    let t0 = std::time::Instant::now();
    let hidden = claim_info.is_some();
    let quiet = (key != pid) || hidden;
    let s = store::settings();
    let root = store::game_dir();
    let step = {
        let app = app.clone(); let pid = pid.to_string();
        let last = Arc::new(Mutex::new(String::new()));
        move |stage: &str, label: &str, progress: Option<f64>, detail: Option<String>| {
            let mut l = last.lock().unwrap();
            if *l != label { *l = label.to_string(); push_log(&app, &pid, &format!("[launcher] {label}")); }
            if !quiet || stage == "running" { emit_state(&app, &pid, stage, label, progress, detail, None); }
        }
    };

    let prof = profiles::get(pid).ok_or("That profile no longer exists.")?;
    let inst = profiles::instance_dir(&prof.id);
    fs::create_dir_all(&inst).map_err(|e| e.to_string())?;
    crate::log(&format!("=== launch {} ({} {}) root={}", prof.name, prof.mc_version, prof.loader, root.display()));
    // Cheat clients in the mods folder are switched off before the game is built, so it starts without them (the window shows a notice).
    { let (app2, pid2, inst2) = (app.clone(), prof.id.clone(), inst.clone()); let _ = tokio::task::spawn_blocking(move || crate::modscan::enforce(&app2, &pid2, &inst2)).await; }

    step("account", "Checking your account", Some(0.03), None);
    // Account refresh and version metadata are independent; run them together to shorten cold starts.
    let (acc, vanilla) = tokio::join!(resolve_account(), engine::load_vanilla(&root, &prof.mc_version));
    let (acc, vanilla) = (acc?, vanilla?);
    let state: Option<Value> = store::read_json(&state_file(&inst));
    let warm = state.as_ref().map(|st| st["mc"] == prof.mc_version.as_str() && st["loader"] == prof.loader.as_str() && st["loaderVersion"] == json!(prof.loader_version)).unwrap_or(false);

    step("game", "Preparing Minecraft", Some(0.06), None);
    let java_major = vanilla["javaVersion"]["majorVersion"].as_u64().unwrap_or(8) as u32;
    let jm = java::java_for(java_major);
    step("java", &format!("Preparing Java {jm}"), Some(0.08), None);
    let custom_key = match jm { 8 => Some(("j8", "java8")), 17 => Some(("j17", "java17")), 21 => Some(("j21", "java21")), 25 => Some(("j25", "java25")), _ => None };
    let custom_java = custom_key.and_then(|(o, p)| if s["javaOverride"][o] == true && !s[p].as_str().unwrap_or("").trim().is_empty() { Some(s[p].as_str().unwrap().trim().to_string()) } else { None });

    // Java setup and Fabric profile setup are independent; overlap their downloads on first launch.
    let java_fut = async {
        match custom_java { Some(p) => Ok(PathBuf::from(p)), None => {
            let st = step.clone();
            java::ensure_java(&root, java_major, move |r| st("java", &format!("Downloading Java {jm}"), span(0.08, 0.3, r), None)).await
        } }
    };
    let fabric_fut = async {
        if prof.loader == "fabric" {
            let lv = prof.loader_version.clone().ok_or("This profile has no Fabric version. Recreate it from the Profiles page.")?;
            step("mods", "Preparing Fabric", Some(0.3), None);
            ensure_fabric(&root, &prof.mc_version, &lv).await
        } else { Ok(prof.mc_version.clone()) }
    };
    let (java_exe, version_name) = tokio::join!(java_fut, fabric_fut);
    let (java_exe, version_name) = (java_exe?, version_name?);

    let mut manifest = vanilla.clone();
    if prof.loader == "fabric" {
        let loader: Value = store::read_json(&root.join("versions").join(&version_name).join(format!("{version_name}.json"))).ok_or("The Fabric profile file is unreadable.")?;
        manifest = engine::merge_profiles(&vanilla, &loader);
    }

    let rule = engine::current_ctx();
    let plan = engine::plan_install(&manifest, &root, &prof.mc_version, &rule)?;
    let index_same = state.as_ref().map(|st| st["assetIndex"] == plan.asset_index_id.as_str()).unwrap_or(false);
    let needs_install = !warm || !index_same || http::needs_download(&plan.asset_index_task) || plan.tasks.iter().any(http::needs_download);
    if needs_install {
        // Only the jar/libraries/natives have to be on disk before Java can start - block on those. Sound and
        // texture assets are downloaded in the background below, overlapping with the game actually starting up,
        // instead of holding up the "Play" press. Missing assets don't crash the JVM; Minecraft just loads them
        // in as they arrive (you may briefly see/hear placeholders on a brand-new install).
        let st = step.clone();
        engine::install_critical(&plan, &root, move |phase, p: Progress| {
            let ratio = if p.total_bytes > 0 { Some(p.done_bytes as f64 / p.total_bytes as f64) } else if p.total_files > 0 { Some(p.done_files as f64 / p.total_files as f64) } else { Some(1.0) };
            let detail = (p.total_files > 0).then(|| format!("{} of {} files, {} of {}", p.done_files, p.total_files, mb(p.done_bytes), mb(p.total_bytes)));
            st("game", "Downloading game files", span(0.35, 0.65, ratio), detail);
            let _ = phase;
        }).await?;
    }
    // A profile's very first launch writes hundreds of fresh jars/natives to disk and has no AppCDS archive yet,
    // so it is normally slower to actually open its window than every later launch of the same profile.
    let fresh_files = needs_install;
    let natives_dir = root.join("versions").join(&version_name).join("natives");
    fs::create_dir_all(&natives_dir).map_err(|e| e.to_string())?;
    engine::extract_natives(&plan.natives, &natives_dir)?;
    let _ = fs::write(state_file(&inst), json!({ "mc": prof.mc_version, "loader": prof.loader, "loaderVersion": prof.loader_version, "assetIndex": plan.asset_index_id }).to_string());
    if needs_install {
        // Sounds/textures: fetched after the files Java actually needs to start, so they never delay the spawn below.
        // While hidden and unclaimed, skip the UI event entirely - a progress bar for a launch nobody asked for yet
        // would be confusing; `claimed_bg` is checked live (not just once) since claiming can happen mid-download.
        let (app_bg, pid_bg, root_bg, plan_bg, claimed_bg) = (app.clone(), pid.to_string(), root.clone(), plan.clone(), claim_info.as_ref().map(|(_, c)| c.clone()));
        tokio::spawn(async move {
            let res = engine::install_assets(&plan_bg, &root_bg, move |_, p: Progress| {
                if claimed_bg.as_ref().map(|c| !c.load(std::sync::atomic::Ordering::SeqCst)).unwrap_or(false) { return; }
                let ratio = if p.total_bytes > 0 { Some(p.done_bytes as f64 / p.total_bytes as f64) } else if p.total_files > 0 { Some(p.done_files as f64 / p.total_files as f64) } else { Some(1.0) };
                let detail = (p.total_files > 0).then(|| format!("{} of {} files, {} of {}", p.done_files, p.total_files, mb(p.done_bytes), mb(p.total_bytes)));
                let _ = app_bg.emit("game:state", json!({ "profileId": pid_bg, "stage": "assets", "label": "Loading sounds and textures", "progress": ratio, "detail": detail }));
            }).await;
            if let Err(e) = res { crate::log(&format!("background asset download failed: {e}")); }
        });
    }

    let user_jvm = prof.jvm_args.clone().filter(|j| !j.trim().is_empty()).unwrap_or_else(|| s["jvmArgs"].as_str().unwrap_or("").to_string());
    let mut extra: Vec<String> = Vec::new();
    if s["performanceFlags"] == true { extra.extend(PERF_FLAGS.iter().map(|f| f.to_string())); }
    if jm >= 19 {
        // Class-data-sharing archive: the JVM saves loaded classes on exit and reuses them, cutting game start time on later launches.
        extra.push("-XX:+AutoCreateSharedArchive".into());
        extra.push(format!("-XX:SharedArchiveFile={}", inst.join(".pvprac.jsa").to_string_lossy()));
    }
    let (user_args, removed_args) = crate::modscan::guard_jvm_args(engine::split_args(&user_jvm));
    crate::modscan::notice_args(&app, pid, &removed_args);
    extra.extend(user_args);
    // No program may attach itself to the running game later (Java 21+): a cheat that is not in the mods folder cannot inject through the agent route.
    if jm >= 21 { extra.push("-XX:-EnableDynamicAgentLoading".into()); }
    if let Some(c) = builtin_client_path(&inst, &prof, &s) { extra.push(format!("-Dfabric.addMods={c}")); }
    write_default_options(&inst);
    if s["highPerfGpu"] != false {
        // Windows remembers this per program, so it only needs to be written once, and it never holds up the launch.
        let mark = inst.parent().and_then(|p| p.parent()).map(|p| p.join(".gpu-pref-done")).unwrap_or_default();
        let key = java_exe.to_string_lossy().to_string();
        if fs::read_to_string(&mark).map(|t| t != key).unwrap_or(true) {
            let _ = fs::write(&mark, &key);
            let je = java_exe.clone();
            tokio::spawn(async move { prefer_fast_gpu(&je).await; });
        }
    }
    let (token, utype) = if acc.kind == "msa" { (acc.mc_token.clone().unwrap_or_default(), "msa") } else { ("0".to_string(), "legacy") };
    let assets_dir = root.join("assets");
    let lib_dir = root.join("libraries");
    let args = engine::build_args(&engine::LaunchCtx {
        manifest: &manifest, classpath: &plan.classpath, game_dir: &inst, assets_dir: &assets_dir, asset_index_id: &plan.asset_index_id,
        natives_dir: &natives_dir, library_dir: &lib_dir, version_name: &version_name,
        account: engine::Account { name: acc.name.clone(), uuid: acc.uuid.clone(), token, user_type: utype },
        memory_mb: prof.ram_mb.unwrap_or_else(|| s["ramMb"].as_u64().unwrap_or(4096)), extra_jvm: extra,
        width: s["width"].as_u64().unwrap_or(0), height: s["height"].as_u64().unwrap_or(0), fullscreen: s["fullscreen"] == true,
        server: None, log_config_arg: plan.log_config.as_ref().map(|(p, a)| a.replace("${path}", &p.to_string_lossy())), rule,
    });

    step("starting", &format!("Starting {}", prof.name), Some(0.98), None);
    // Downloads can take minutes; a jar dropped into mods meanwhile is checked again right before the game starts (unchanged files cost nothing).
    { let (app2, pid2, inst2) = (app.clone(), prof.id.clone(), inst.clone()); let _ = tokio::task::spawn_blocking(move || crate::modscan::enforce(&app2, &pid2, &inst2)).await; }
    if let Some(h) = s["prelaunchHook"].as_str().filter(|h| !h.trim().is_empty()) {
        match tokio::time::timeout(Duration::from_secs(30), sh(h, &inst).status()).await { Ok(Err(e)) => crate::log(&format!("prelaunch hook failed: {e}")), Err(_) => crate::log("prelaunch hook timed out"), _ => {} }
    }
    let (exe, exe_args) = match s["wrapperHook"].as_str().filter(|w| !w.trim().is_empty()) {
        Some(w) => { let mut parts = engine::split_args(w); let first = parts.remove(0); parts.push(java_exe.to_string_lossy().to_string()); parts.extend(args); (first, parts) }
        None => (java_exe.to_string_lossy().to_string(), args),
    };
    crate::log(&format!("spawn {exe} {}", exe_args.iter().map(|a| if a.len() > 120 { format!("{}...", &a[..a.char_indices().nth(120).map(|x| x.0).unwrap_or(a.len())]) } else { a.clone() }).collect::<Vec<_>>().join(" ")));

    let mut exe_args = exe_args;
    if let Some(sv) = prof.quick_server.as_deref().filter(|x| !x.trim().is_empty()) {
        let minor = prof.mc_version.split('.').nth(1).and_then(|x| x.parse::<u32>().ok()).unwrap_or(0);
        if minor >= 20 && !prof.mc_version.starts_with("1.20.0") && !prof.mc_version.starts_with("1.20.1") && !prof.mc_version.starts_with("1.20.2") {
            exe_args.push("--quickPlayMultiplayer".into()); exe_args.push(sv.trim().to_string());
        }
    }
    let mut cmd = Command::new(&exe);
    // Driver-level speedups for NVIDIA/Mesa; harmless elsewhere.
    cmd.env("__GL_THREADED_OPTIMIZATIONS", "1").env("__GL_SYNC_TO_VBLANK", "0").env("vblank_mode", "0").env("mesa_glthread", "true");
    cmd.args(&exe_args).current_dir(&inst).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
    // Variables the JVM reads on its own and that can load an agent: removed from the game's environment, and refused from the custom list.
    const JVM_ENV: &[&str] = &["JAVA_TOOL_OPTIONS", "_JAVA_OPTIONS", "JDK_JAVA_OPTIONS", "JAVA_OPTS"];
    for k in JVM_ENV { cmd.env_remove(k); }
    for kv in s["envVars"].as_str().unwrap_or("").split(|c| c == ';' || c == '\n') {
        if let Some((k, v)) = kv.split_once('=') { if !k.trim().is_empty() && !JVM_ENV.iter().any(|j| j.eq_ignore_ascii_case(k.trim())) { cmd.env(k.trim(), v.trim()); } }
    }
    game_flags(&mut cmd);
    let mut child = cmd.spawn().map_err(|e| format!("Could not start Java: {e}"))?;
    let os_pid = child.id();
    if hidden { if let Some(p) = os_pid { set_pid_priority(p, true); } } // idle priority from the moment it exists, not just once the window shows up

    // `ready` fires once the client prints a line that only appears after its window/renderer is up, or after a
    // fallback delay. The fallback is longer on a profile's first launch (see `fresh_files` above), so a slow first
    // boot isn't shown as "running" well before the window actually exists. For a hidden prelaunch, `ready` just
    // means "the window exists and can be minimized" - `announced` (below) is the one that actually means "the
    // UI/Discord/stats/etc. should now treat this as a real, visible, playing instance".
    let ready = Arc::new(std::sync::atomic::AtomicBool::new(false));
    let tail = Arc::new(Mutex::new(Vec::<String>::new()));
    let start_ms = Arc::new(std::sync::atomic::AtomicU64::new(0));
    let announced = Arc::new(std::sync::atomic::AtomicBool::new(!hidden));
    // `announced` also answers "was this ever shown to the player" at exit. `announcing` is the one-shot guard of the announce step itself:
    // it must start false even for a normal (not hidden) launch, or the step is skipped and the game never turns into "Playing".
    let announcing = Arc::new(std::sync::atomic::AtomicBool::new(false));
    let stats_stop = Arc::new(std::sync::atomic::AtomicBool::new(false));
    let suspended = Arc::new(std::sync::atomic::AtomicBool::new(false));
    // When the player really started playing (Play pressed -> window shown) and who for: play time and the profile numbers count from here,
    // not from when a hidden prelaunch started waiting.
    let shown: Arc<Mutex<Option<(std::time::Instant, String)>>> = Arc::new(Mutex::new(None));
    let press_ms = Arc::new(std::sync::atomic::AtomicU64::new(0));   // for a claimed prelaunch: how long after the start the Play press came
    // A hidden prelaunch: hide the game window the moment it exists (polled every few ms), and keep it hidden until Play.
    if let (true, Some(p), Some((_, claimed))) = (hidden, os_pid, claim_info.as_ref()) {
        let (stop, claimed, susp) = (stats_stop.clone(), claimed.clone(), suspended.clone());
        tokio::spawn(async move {
            use std::sync::atomic::Ordering::SeqCst;
            let (mut found, t) = (false, std::time::Instant::now());
            loop {
                if stop.load(SeqCst) || claimed.load(SeqCst) || susp.load(SeqCst) { break; }   // a frozen game cannot show anything
                if set_pid_windows(p, true) { found = true; }
                if !found && t.elapsed() > Duration::from_secs(120) { break; }
                // Minecraft shows its window again during start-up (after loading, on resize), so this keeps hiding it every few
                // milliseconds - a slower check let it stay visible for most of a second.
                tokio::time::sleep(Duration::from_millis(if found { 10 } else { 3 })).await;
            }
        });
    }
    let announce = {
        let (app, pid, name, st, start_ms, announced, announcing, stats_stop) = (app.clone(), pid.to_string(), prof.name.clone(), step.clone(), start_ms.clone(), announced.clone(), announcing.clone(), stats_stop.clone());
        let (shown, press_ms, mc_version) = (shown.clone(), press_ms.clone(), prof.mc_version.clone());
        Arc::new(move || {
            if announcing.swap(true, std::sync::atomic::Ordering::SeqCst) { return; }
            announced.store(true, std::sync::atomic::Ordering::SeqCst);
            let took_ms = start_ms.load(std::sync::atomic::Ordering::SeqCst);
            // The profile numbers: this launch, and the time Play was pressed until the game was up (for a claimed prelaunch, from the press).
            let account = store::s_str("selectedAccount");
            let felt = (t0.elapsed().as_millis() as u64).saturating_sub(if hidden { press_ms.load(std::sync::atomic::Ordering::SeqCst) } else { 0 }).max(1);
            *shown.lock().unwrap() = Some((std::time::Instant::now(), account.clone()));
            crate::stats::record_launch(&app, &account, felt, &mc_version);
            push_log(&app, &pid, &format!("[launcher] Game took {:.3} seconds to start", took_ms as f64 / 1000.0));
            if hidden { if let Some(p) = os_pid { set_pid_priority(p, false); set_pid_windows(p, false); } running().lock().unwrap().insert(pid.clone()); }
            set_launcher_priority(true);
            let _ = profiles::update(&pid, &json!({ "lastPlayed": chrono::Utc::now().to_rfc3339() }));
            st("running", "Playing", None, None);
            discord::set_game(Some(&name));
            let mode = store::s_str("onGameStart");
            if let Some(w) = app.get_webview_window("main") {
                if mode == "close" || store::s_bool("closeOnLaunch") { let _ = w.hide(); } else if mode == "minimize" { let _ = w.minimize(); }
            }
            if let Some(os_pid) = os_pid {
                let (app, id, stop) = (app.clone(), pid.clone(), stats_stop.clone());
                let began = std::time::Instant::now();
                tokio::spawn(async move {
                    let mut sampler = procstats::Sampler::new(os_pid);
                    loop {
                        tokio::time::sleep(Duration::from_millis(1000)).await;
                        let ended = stop.load(std::sync::atomic::Ordering::SeqCst);
                        let (cpu, mem) = if ended { (0.0, 0) } else { sampler.sample() };
                        let _ = app.emit("game:stats", json!({ "profileId": id, "osPid": os_pid, "elapsed": began.elapsed().as_secs(), "cpu": cpu, "memMb": mem,
                            "startSecs": json!(took_ms as f64 / 1000.0), "ended": ended }));
                        if ended { break; }
                    }
                });
            }
        })
    };
    let mark_ready = {
        let (name, ready, start_ms, announce, stats_stop, suspended) = (prof.name.clone(), ready.clone(), start_ms.clone(), announce.clone(), stats_stop.clone(), suspended.clone());
        let claimed_flag = claim_info.as_ref().map(|(_, c)| c.clone());
        Arc::new(move || {
            if ready.swap(true, std::sync::atomic::Ordering::SeqCst) { return; }
            start_ms.store(t0.elapsed().as_millis() as u64, std::sync::atomic::Ordering::SeqCst);
            if hidden {
                if let Some(p) = os_pid {
                    set_pid_windows(p, true);
                    // Once the game has finished loading (its CPU use settles), freeze it: no CPU or GPU use while it waits.
                    if let Some(claimed) = claimed_flag.clone() {
                        let (stop, susp) = (stats_stop.clone(), suspended.clone());
                        tokio::spawn(async move {
                            use std::sync::atomic::Ordering::SeqCst;
                            tokio::time::sleep(Duration::from_secs(6)).await;
                            let mut sampler = procstats::Sampler::new(p);
                            sampler.sample();
                            let (mut calm, began) = (0, std::time::Instant::now());
                            loop {
                                if stop.load(SeqCst) || claimed.load(SeqCst) { return; }
                                tokio::time::sleep(Duration::from_secs(1)).await;
                                let (cpu, _) = sampler.sample();
                                if cpu < 8.0 { calm += 1; } else { calm = 0; }
                                if calm >= 3 || began.elapsed() > Duration::from_secs(45) { break; }
                            }
                            if stop.load(SeqCst) || claimed.load(SeqCst) { return; }
                            suspend_pid(p, true);
                            susp.store(true, SeqCst);
                            crate::log("prelaunched game finished loading and is frozen until Play");
                            if claimed.load(SeqCst) && susp.swap(false, SeqCst) { suspend_pid(p, false); }   // Play was pressed in the same instant
                        });
                    }
                }
                crate::log(&format!("{name} is prelaunched and ready, waiting to be played"));
            }
            if !hidden || claimed_flag.as_ref().map(|c| c.load(std::sync::atomic::Ordering::SeqCst)).unwrap_or(false) { announce(); }
        })
    };
    // Only for a hidden prelaunch: wait for the Play press (`claim`) and reveal the already-running game instead of
    // starting a new one. If the claim arrives before the game has actually finished starting, give it a little
    // longer (it's already on its way - no slower than a normal launch at that point) rather than announcing early.
    if let Some((claim, claimed)) = claim_info.clone() {
        let (ready, announce, suspended, press_ms) = (ready.clone(), announce.clone(), suspended.clone(), press_ms.clone());
        tokio::spawn(async move {
            claim.notified().await;
            press_ms.store(t0.elapsed().as_millis() as u64, std::sync::atomic::Ordering::SeqCst);
            claimed.store(true, std::sync::atomic::Ordering::SeqCst);
            if let Some(p) = os_pid { if suspended.swap(false, std::sync::atomic::Ordering::SeqCst) { suspend_pid(p, false); } }   // thaw first: Play must feel instant
            for _ in 0..600 { if ready.load(std::sync::atomic::Ordering::SeqCst) { break; } tokio::time::sleep(Duration::from_millis(50)).await; }
            announce();
        });
    }
    for reader in [child.stdout.take().map(|r| Box::new(r) as Box<dyn tokio::io::AsyncRead + Send + Unpin>), child.stderr.take().map(|r| Box::new(r) as Box<dyn tokio::io::AsyncRead + Send + Unpin>)].into_iter().flatten() {
        let (app, pid, tail, mr) = (app.clone(), pid.to_string(), tail.clone(), mark_ready.clone());
        tokio::spawn(async move {
            let mut r = BufReader::new(reader);
            let mut buf = Vec::new();
            loop {
                buf.clear();
                match r.read_until(b'\n', &mut buf).await { Ok(0) | Err(_) => break, Ok(_) => {} }
                let text = String::from_utf8_lossy(&buf);
                let line = text.trim_end_matches(['\r', '\n']);
                if line.is_empty() { continue; }
                { let mut t = tail.lock().unwrap(); t.push(line.to_string()); if t.len() > 40 { t.remove(0); } }
                crate::log(&format!("[game] {line}"));
                push_log(&app, &pid, line);
                // These lines only print once LWJGL has created the game window and started loading into it.
                // "Setting user:" used to be matched here too, but it prints during argument parsing, well before
                // any window exists - that was marking the game "running" long before it actually was.
                if line.contains("Backend library:") || line.contains("LWJGL Version") || line.contains("OpenAL initialized") || line.contains("Reloading ResourceManager") { mr(); }
            }
        });
    }
    { let mr = mark_ready.clone(); let wait = if fresh_files { 90 } else { 25 }; tokio::spawn(async move { tokio::time::sleep(Duration::from_secs(wait)).await; mr(); }); }

    let kill = Arc::new(Notify::new());
    killers().lock().unwrap().insert(key.to_string(), kill.clone());
    let status = tokio::select! {
        s = child.wait() => s.ok(),
        _ = kill.notified() => { let _ = child.kill().await; child.wait().await.ok() }
    };
    stats_stop.store(true, std::sync::atomic::Ordering::SeqCst);
    killers().lock().unwrap().remove(key);
    running().lock().unwrap().remove(key);
    if !announced.load(std::sync::atomic::Ordering::SeqCst) {
        // Hidden prelaunch that exited (or crashed) before anyone ever pressed Play: nothing was ever shown as
        // running, so there's nothing to report, no window to restore, and no playtime to record.
        return Ok(());
    }
    if !alive(pid) { on_game_exit(app); }
    if let Some(h) = s["postExitHook"].as_str().filter(|h| !h.trim().is_empty()) {
        let _ = tokio::time::timeout(Duration::from_secs(30), sh(h, &inst).status()).await;
    }
    // Play time counts from the moment the game was shown to the player (a hidden prelaunch that waited for Play does not count as playing).
    let played = shown.lock().unwrap().take();
    if let Some((since, account)) = &played {
        let secs = since.elapsed().as_secs();
        if let Some(p) = profiles::get(pid) { let _ = profiles::update(pid, &json!({ "playSeconds": p.play_seconds.unwrap_or(0) + secs })); }
        crate::stats::record_session(app, account, secs);
    }
    let code = status.and_then(|s| s.code());
    crate::log(&format!("game exited code={code:?}"));
    push_log(app, pid, &format!("[launcher] game exited (code {})", code.map(|c| c.to_string()).unwrap_or("?".into())));
    let was_killed = killed().lock().unwrap().remove(key);
    if alive(pid) {
        // another copy of this profile is still running, so the profile stays "running"
    } else if code == Some(0) || was_killed {
        emit_state(app, pid, "idle", "", None, None, None);
        // The game was closed: load the next one in the background so the next Play is instant again.
        if store::s_bool("instantLaunch") {
            let a = app.clone();
            // (an event, handled in main.rs, rather than calling prewarm from here: prewarm starts a launch, so a direct call would be a cycle)
            tauri::async_runtime::spawn(async move { tokio::time::sleep(Duration::from_secs(4)).await; let _ = a.emit("launcher:reprewarm", ()); });
        }
    } else {
        let last: Vec<String> = tail.lock().unwrap().iter().rev().take(3).rev().cloned().collect();
        let msg: String = format!("Exit code {}. {}", code.map(|c| c.to_string()).unwrap_or("?".into()), last.join(" | ")).chars().take(400).collect();
        emit_state(app, pid, "error", "The game closed unexpectedly", None, None, Some(msg));
        // Work out why it crashed and offer fixes (the window shows them; nothing is changed until the player picks one).
        let (app2, id2) = (app.clone(), pid.to_string());
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(Duration::from_millis(600)).await;   // let the last log lines and the crash report finish writing
            if let Ok(a) = crate::crash::analyze(&id2, true).await { let _ = app2.emit("game:crash", a); }
        });
    }
    Ok(())
}

async fn resolve_account() -> Result<auth::StoredAccount, String> {
    // One refresh at a time: the start-up warm-up and a Play press must not both spend the same refresh token.
    static LOCK: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());
    let _guard = LOCK.lock().await;
    let sel = store::s_str("selectedAccount");
    let acc = auth::get(&sel).ok_or("Add an account to play.")?;
    if acc.kind == "offline" { return Ok(acc); }
    let fresh = auth::refresh_account(acc.clone()).await?;
    if fresh.mc_token != acc.mc_token { auth::upsert(fresh.clone()); }
    Ok(fresh)
}

/// Renews the selected Microsoft login in the background (at start-up and when the account changes), so pressing Play does not
/// have to wait for the sign-in round trips. Does nothing for offline accounts or a login that is still valid, and any error is
/// ignored here: Play reports it if it still applies.
pub async fn warm_account() { let _ = resolve_account().await; }

/// Writes Fabric's version profile into <root>/versions. Returns the version id.
pub async fn ensure_fabric(root: &std::path::Path, mc: &str, loader: &str) -> Result<String, String> {
    let id = format!("fabric-loader-{loader}-{mc}");
    let file = root.join("versions").join(&id).join(format!("{id}.json"));
    if !file.exists() {
        let json = http::get_text(&format!("https://meta.fabricmc.net/v2/versions/loader/{mc}/{loader}/profile/json"), 15_000).await?;
        serde_json::from_str::<Value>(&json).map_err(|e| e.to_string())?;   // fail early on a bad response
        fs::create_dir_all(file.parent().unwrap()).map_err(|e| e.to_string())?;
        fs::write(&file, json).map_err(|e| e.to_string())?;
    }
    Ok(id)
}
