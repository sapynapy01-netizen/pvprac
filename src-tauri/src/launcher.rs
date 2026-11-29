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
fn alive(id: &str) -> bool { let p = format!("{id}#"); running().lock().unwrap().iter().any(|k| k == id || k.starts_with(&p)) }

pub fn kill_game(id: &str) {
    let prefix = format!("{id}#");
    let hit: Vec<(String, Arc<Notify>)> = killers().lock().unwrap().iter().filter(|(k, _)| k.as_str() == id || k.starts_with(&prefix)).map(|(k, n)| (k.clone(), n.clone())).collect();
    for (k, n) in hit { killed().lock().unwrap().insert(k); n.notify_one(); }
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
    if let Err(e) = run(&app, &profile_id, &key).await { fail(e); }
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
pub async fn prewarm() {
    let s = store::settings();
    let sel = s["profile"].as_str().unwrap_or("");
    let Some(p) = profiles::get(sel).or_else(|| profiles::list().into_iter().next()) else { return };
    let root = store::game_dir();
    match prepare_profile(&root, &p).await {
        Ok(()) => crate::log(&format!("prewarm: {} is ready to launch instantly", p.name)),
        Err(e) => crate::log(&format!("prewarm failed for {}: {e}", p.name)),
    }
}

fn on_game_exit(app: &AppHandle) {
    set_launcher_priority(false);
    discord::set_game(None);
    if let Some(w) = app.get_webview_window("main") { let _ = w.show(); let _ = w.set_focus(); }
}

async fn run(app: &AppHandle, pid: &str, key: &str) -> Result<(), String> {
    let t0 = std::time::Instant::now();
    let quiet = key != pid;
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
        let (app_bg, pid_bg, root_bg, plan_bg) = (app.clone(), pid.to_string(), root.clone(), plan.clone());
        tokio::spawn(async move {
            let res = engine::install_assets(&plan_bg, &root_bg, move |_, p: Progress| {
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
    extra.extend(engine::split_args(&user_jvm));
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
    for kv in s["envVars"].as_str().unwrap_or("").split(|c| c == ';' || c == '\n') {
        if let Some((k, v)) = kv.split_once('=') { if !k.trim().is_empty() { cmd.env(k.trim(), v.trim()); } }
    }
    game_flags(&mut cmd);
    let mut child = cmd.spawn().map_err(|e| format!("Could not start Java: {e}"))?;

    // `ready` fires once the client prints a line that only appears after its window/renderer is up, or after a
    // fallback delay. The fallback is longer on a profile's first launch (see `fresh_files` above), so a slow first
    // boot isn't shown as "running" well before the window actually exists.
    let ready = Arc::new(std::sync::atomic::AtomicBool::new(false));
    let tail = Arc::new(Mutex::new(Vec::<String>::new()));
    let start_ms = Arc::new(std::sync::atomic::AtomicU64::new(0));
    let mark_ready = {
        let (app, pid, name, ready, st, start_ms) = (app.clone(), pid.to_string(), prof.name.clone(), ready.clone(), step.clone(), start_ms.clone());
        Arc::new(move || {
            if ready.swap(true, std::sync::atomic::Ordering::SeqCst) { return; }
            let took = t0.elapsed();
            start_ms.store(took.as_millis() as u64, std::sync::atomic::Ordering::SeqCst);
            push_log(&app, &pid, &format!("[launcher] Game took {:.3} seconds to start", took.as_secs_f64()));
            set_launcher_priority(true);
            let _ = profiles::update(&pid, &json!({ "lastPlayed": chrono::Utc::now().to_rfc3339() }));
            st("running", "Playing", None, None);
            discord::set_game(Some(&name));
            let mode = store::s_str("onGameStart");
            if let Some(w) = app.get_webview_window("main") {
                if mode == "close" || store::s_bool("closeOnLaunch") { let _ = w.hide(); } else if mode == "minimize" { let _ = w.minimize(); }
            }
        })
    };
    let stats_stop = Arc::new(std::sync::atomic::AtomicBool::new(false));
    if let Some(os_pid) = child.id() {
        let (app, id, stop, sm) = (app.clone(), pid.to_string(), stats_stop.clone(), start_ms.clone());
        let began = std::time::Instant::now();
        tokio::spawn(async move {
            let mut sampler = procstats::Sampler::new(os_pid);
            loop {
                tokio::time::sleep(Duration::from_millis(1000)).await;
                let ended = stop.load(std::sync::atomic::Ordering::SeqCst);
                let (cpu, mem) = if ended { (0.0, 0) } else { sampler.sample() };
                let ms = sm.load(std::sync::atomic::Ordering::SeqCst);
                let _ = app.emit("game:stats", json!({ "profileId": id, "osPid": os_pid, "elapsed": began.elapsed().as_secs(), "cpu": cpu, "memMb": mem,
                    "startSecs": if ms > 0 { json!(ms as f64 / 1000.0) } else { Value::Null }, "ended": ended }));
                if ended { break; }
            }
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

    let started_at = std::time::Instant::now();
    let kill = Arc::new(Notify::new());
    killers().lock().unwrap().insert(key.to_string(), kill.clone());
    let status = tokio::select! {
        s = child.wait() => s.ok(),
        _ = kill.notified() => { let _ = child.kill().await; child.wait().await.ok() }
    };
    stats_stop.store(true, std::sync::atomic::Ordering::SeqCst);
    killers().lock().unwrap().remove(key);
    running().lock().unwrap().remove(key);
    if !alive(pid) { on_game_exit(app); }
    if let Some(h) = s["postExitHook"].as_str().filter(|h| !h.trim().is_empty()) {
        let _ = tokio::time::timeout(Duration::from_secs(30), sh(h, &inst).status()).await;
    }
    if let Some(p) = profiles::get(pid) { let _ = profiles::update(pid, &json!({ "playSeconds": p.play_seconds.unwrap_or(0) + started_at.elapsed().as_secs() })); }
    let code = status.and_then(|s| s.code());
    crate::log(&format!("game exited code={code:?}"));
    push_log(app, pid, &format!("[launcher] game exited (code {})", code.map(|c| c.to_string()).unwrap_or("?".into())));
    let was_killed = killed().lock().unwrap().remove(key);
    if alive(pid) {
        // another copy of this profile is still running, so the profile stays "running"
    } else if code == Some(0) || was_killed {
        emit_state(app, pid, "idle", "", None, None, None);
    } else {
        let last: Vec<String> = tail.lock().unwrap().iter().rev().take(3).rev().cloned().collect();
        let msg: String = format!("Exit code {}. {}", code.map(|c| c.to_string()).unwrap_or("?".into()), last.join(" | ")).chars().take(400).collect();
        emit_state(app, pid, "error", "The game closed unexpectedly", None, None, Some(msg));
    }
    Ok(())
}

async fn resolve_account() -> Result<auth::StoredAccount, String> {
    let sel = store::s_str("selectedAccount");
    let acc = auth::get(&sel).ok_or("Add an account to play.")?;
    if acc.kind == "offline" { return Ok(acc); }
    let fresh = auth::refresh_account(acc.clone()).await?;
    if fresh.mc_token != acc.mc_token { auth::upsert(fresh.clone()); }
    Ok(fresh)
}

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
