//! Mojang version json handling: rules, download plan, launch arguments, natives.
//! Note: there is deliberately NO demo-mode feature flag here. `--demo` is never produced (see `build_args`).
use crate::http::{self, Task};
use regex::Regex;
use serde_json::Value;
use std::{collections::{HashMap, HashSet}, fs, path::{Path, PathBuf}};

const META: &str = "https://piston-meta.mojang.com";
const RESOURCES: &str = "https://resources.download.minecraft.net";

#[cfg(windows)] pub const CP_SEP: &str = ";";
#[cfg(not(windows))] pub const CP_SEP: &str = ":";

// ---------- rules (os / arch / features) ----------
#[derive(Clone)]
pub struct RuleCtx { pub os: &'static str, pub arch: &'static str, pub os_version: String, pub features: HashMap<String, bool> }

pub fn current_ctx() -> RuleCtx {
    let os = if cfg!(windows) { "windows" } else if cfg!(target_os = "macos") { "osx" } else { "linux" };
    let arch = match std::env::consts::ARCH { "x86" => "x86", "aarch64" => "arm64", _ => "x86_64" };
    RuleCtx { os, arch, os_version: if cfg!(windows) { "10.0".into() } else { String::new() }, features: HashMap::new() }
}

fn rule_matches(r: &Value, ctx: &RuleCtx) -> bool {
    if let Some(os) = r.get("os") {
        if let Some(n) = os.get("name").and_then(|v| v.as_str()) { if n != ctx.os { return false; } }
        if let Some(a) = os.get("arch").and_then(|v| v.as_str()) { if a != ctx.arch { return false; } }
        if let Some(v) = os.get("version").and_then(|v| v.as_str()) {
            if !Regex::new(v).map(|re| re.is_match(&ctx.os_version)).unwrap_or(false) { return false; }
        }
    }
    if let Some(f) = r.get("features").and_then(|v| v.as_object()) {
        for (k, v) in f {
            if ctx.features.get(k).copied().unwrap_or(false) != v.as_bool().unwrap_or(false) { return false; }
        }
    }
    true
}

/// Mojang semantics: with rules present nothing is allowed until a rule matches; the last matching rule wins.
pub fn rule_allows(rules: Option<&Value>, ctx: &RuleCtx) -> bool {
    let Some(list) = rules.and_then(|r| r.as_array()) else { return true };
    if list.is_empty() { return true; }
    let mut allowed = false;
    for r in list {
        if rule_matches(r, ctx) { allowed = r.get("action").and_then(|a| a.as_str()) == Some("allow"); }
    }
    allowed
}

// ---------- version json ----------
pub fn maven_path(name: &str) -> String {
    let p: Vec<&str> = name.split(':').collect();
    let (g, a, v) = (p.first().copied().unwrap_or(""), p.get(1).copied().unwrap_or(""), p.get(2).copied().unwrap_or(""));
    let c = p.get(3).map(|c| format!("-{c}")).unwrap_or_default();
    format!("{}/{a}/{v}/{a}-{v}{c}.jar", g.replace('.', "/"))
}

/// Vanilla version json: used from disk when present (released versions never change), else fetched via Mojang's manifest.
pub async fn load_vanilla(root: &Path, mc: &str) -> Result<Value, String> {
    let file = root.join("versions").join(mc).join(format!("{mc}.json"));
    if let Ok(text) = fs::read_to_string(&file) {
        if let Ok(v) = serde_json::from_str::<Value>(&text) { return Ok(v); }
        crate::log("cached version json was corrupt, refetching");
    }
    let manifest: Value = http::get_json(&format!("{META}/mc/game/version_manifest_v2.json"), 10_000).await?;
    let entry = manifest["versions"].as_array().and_then(|a| a.iter().find(|v| v["id"] == mc)).ok_or_else(|| format!("Minecraft {mc} is not in Mojang's version list."))?;
    let sha1 = entry["sha1"].as_str().unwrap_or("");
    http::download_file(entry["url"].as_str().unwrap_or(""), &file, &http::DlOpts { hash: Some(http::Hash::sha1(sha1)), ..Default::default() }).await?;
    serde_json::from_str(&fs::read_to_string(&file).map_err(|e| e.to_string())?).map_err(|e| e.to_string())
}

/// Fabric's profile json only lists what it adds; combine it with the vanilla json it inherits from.
pub fn merge_profiles(vanilla: &Value, loader: &Value) -> Value {
    let mut out = vanilla.clone();
    out["id"] = loader["id"].clone();
    if !loader["mainClass"].is_null() { out["mainClass"] = loader["mainClass"].clone(); }
    let mut libs: Vec<Value> = loader["libraries"].as_array().cloned().unwrap_or_default();
    libs.extend(vanilla["libraries"].as_array().cloned().unwrap_or_default());
    out["libraries"] = Value::Array(libs);
    if vanilla.get("arguments").is_some() || loader.get("arguments").is_some() {
        let cat = |k: &str| {
            let mut v: Vec<Value> = vanilla["arguments"][k].as_array().cloned().unwrap_or_default();
            v.extend(loader["arguments"][k].as_array().cloned().unwrap_or_default());
            Value::Array(v)
        };
        out["arguments"] = serde_json::json!({ "game": cat("game"), "jvm": cat("jvm") });
    }
    out
}

// ---------- download plan ----------
#[derive(Clone)]
pub struct NativeJar { pub path: PathBuf, pub exclude: Vec<String> }

#[derive(Clone)]
pub struct Plan {
    pub tasks: Vec<Task>,
    pub natives: Vec<NativeJar>,
    pub classpath: Vec<String>,
    pub asset_index_id: String,
    pub asset_index_task: Task,
    pub log_config: Option<(PathBuf, String)>,
}

pub fn plan_install(m: &Value, root: &Path, vanilla_id: &str, ctx: &RuleCtx) -> Result<Plan, String> {
    let lib_dir = root.join("libraries");
    let (mut tasks, mut classpath, mut natives) = (Vec::new(), Vec::new(), Vec::new());
    let mut seen = HashSet::new();
    let s = |v: &Value| v.as_str().map(|s| s.to_string());

    for lib in m["libraries"].as_array().ok_or("Version json has no libraries.")? {
        if !rule_allows(lib.get("rules"), ctx) { continue; }
        let name = lib["name"].as_str().unwrap_or("");
        let p: Vec<&str> = name.split(':').collect();
        let key = format!("{}:{}{}", p.first().unwrap_or(&""), p.get(1).unwrap_or(&""), p.get(3).map(|c| format!(":{c}")).unwrap_or_default());
        if !seen.insert(key) { continue; }   // first one wins (Fabric's libraries come before vanilla's)

        if let Some(n) = lib.get("natives") {
            let cls = n.get(ctx.os).and_then(|v| v.as_str()).map(|c| c.replace("${arch}", if ctx.arch == "x86" { "32" } else { "64" }));
            if let Some(nat) = cls.and_then(|c| lib["downloads"]["classifiers"].get(&c).cloned()) {
                let dest = lib_dir.join(nat["path"].as_str().unwrap_or(""));
                tasks.push(Task { url: s(&nat["url"]).unwrap_or_default(), dest: dest.clone(), sha1: s(&nat["sha1"]), size: nat["size"].as_u64() });
                let exclude = lib["extract"]["exclude"].as_array().map(|a| a.iter().filter_map(|v| s(v)).collect()).unwrap_or_else(|| vec!["META-INF/".to_string()]);
                natives.push(NativeJar { path: dest, exclude });
            }
        }
        let art = &lib["downloads"]["artifact"];
        let (path, url, sha1, size);
        if let Some(pth) = art["path"].as_str() {
            path = pth.to_string(); url = s(&art["url"]); sha1 = s(&art["sha1"]); size = art["size"].as_u64();
        } else if let Some(base) = lib["url"].as_str() {
            path = maven_path(name);
            url = Some(format!("{}/{}", base.trim_end_matches('/'), path)); sha1 = s(&lib["sha1"]); size = lib["size"].as_u64();
        } else { continue; }
        let dest = lib_dir.join(&path);
        classpath.push(dest.to_string_lossy().to_string());
        if let Some(url) = url { tasks.push(Task { url, dest, sha1, size }); }
    }

    let client_jar = root.join("versions").join(vanilla_id).join(format!("{vanilla_id}.jar"));
    let client = m["downloads"]["client"].as_object().ok_or("This version has no client download.")?;
    tasks.insert(0, Task { url: client["url"].as_str().unwrap_or("").into(), dest: client_jar.clone(), sha1: client.get("sha1").and_then(|v| v.as_str()).map(String::from), size: client.get("size").and_then(|v| v.as_u64()) });
    classpath.push(client_jar.to_string_lossy().to_string());

    let mut log_config = None;
    if let Some(f) = m["logging"]["client"]["file"].as_object() {
        let path = root.join("assets").join("log_configs").join(f["id"].as_str().unwrap_or("log.xml"));
        tasks.push(Task { url: f["url"].as_str().unwrap_or("").into(), dest: path.clone(), sha1: f.get("sha1").and_then(|v| v.as_str()).map(String::from), size: f.get("size").and_then(|v| v.as_u64()) });
        log_config = Some((path, m["logging"]["client"]["argument"].as_str().unwrap_or("").to_string()));
    }

    let ai = &m["assetIndex"];
    let id = ai["id"].as_str().ok_or("Version json has no asset index.")?.to_string();
    let asset_index_task = Task { url: s(&ai["url"]).unwrap_or_default(), dest: root.join("assets").join("indexes").join(format!("{id}.json")), sha1: s(&ai["sha1"]), size: ai["size"].as_u64() };
    Ok(Plan { tasks, natives, classpath, asset_index_id: id, asset_index_task, log_config })
}

/// Downloads the client jar, libraries and natives - everything the JVM needs just to start. This is the only part
/// that has to finish before `java` is spawned; sound/texture assets are handled separately by `install_assets` so
/// they can load after the game window is already up instead of holding up the "Play" press.
pub async fn install_critical(plan: &Plan, _root: &Path, on_progress: impl Fn(&'static str, http::Progress) + Send + Sync + Clone + 'static) -> Result<(), String> {
    let mut first = plan.tasks.clone();
    first.push(plan.asset_index_task.clone());
    http::download_many(first, move |p| on_progress("files", p)).await
}

/// Downloads the actual sound/texture asset objects listed in the (already-downloaded) asset index. Missing assets
/// don't stop the JVM from starting - Minecraft just plays/renders without them until they arrive - so this is safe
/// to run concurrently with, or entirely after, the game process has already been spawned.
pub async fn install_assets(plan: &Plan, root: &Path, on_progress: impl Fn(&'static str, http::Progress) + Send + Sync + Clone + 'static) -> Result<(), String> {
    let index: Value = serde_json::from_str(&fs::read_to_string(&plan.asset_index_task.dest).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
    let assets: Vec<Task> = index["objects"].as_object().map(|o| o.values().map(|v| {
        let h = v["hash"].as_str().unwrap_or("");
        let pre = &h[..2.min(h.len())];
        Task { url: format!("{RESOURCES}/{pre}/{h}"), dest: root.join("assets").join("objects").join(pre).join(h), sha1: Some(h.into()), size: v["size"].as_u64() }
    }).collect()).unwrap_or_default();
    crate::log(&format!("assets: {} objects in index {}", assets.len(), plan.asset_index_id));
    http::download_many(assets, move |p| on_progress("assets", p)).await
}

/// Downloads the client jar, libraries and assets, in that order. Safe to re-run: finished files are skipped.
/// Used by prewarming, which wants everything fully ready (including assets) ahead of time, not just the critical path.
pub async fn install_game(plan: &Plan, root: &Path, on_progress: impl Fn(&'static str, http::Progress) + Send + Sync + Clone + 'static) -> Result<(), String> {
    let p1 = on_progress.clone();
    install_critical(plan, root, move |phase, p| p1(phase, p)).await?;
    install_assets(plan, root, on_progress).await
}

/// Unpacks classifier natives (pre-1.19) into the natives folder once.
pub fn extract_natives(natives: &[NativeJar], dir: &Path) -> Result<(), String> {
    if natives.is_empty() { return Ok(()); }
    let marker = dir.join(".extracted");
    if marker.exists() { return Ok(()); }
    fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    for n in natives {
        let mut zip = zip::ZipArchive::new(fs::File::open(&n.path).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
        for i in 0..zip.len() {
            let mut f = zip.by_index(i).map_err(|e| e.to_string())?;
            let Some(rel) = f.enclosed_name() else { continue };
            let rel_s = rel.to_string_lossy().replace('\\', "/");
            if f.is_dir() || n.exclude.iter().any(|ex| rel_s.starts_with(ex.as_str())) { continue; }
            let out = dir.join(&rel);
            if let Some(p) = out.parent() { fs::create_dir_all(p).map_err(|e| e.to_string())?; }
            let mut o = fs::File::create(out).map_err(|e| e.to_string())?;
            std::io::copy(&mut f, &mut o).map_err(|e| e.to_string())?;
        }
    }
    fs::write(marker, "").map_err(|e| e.to_string())
}

// ---------- launch arguments ----------
pub struct Account { pub name: String, pub uuid: String, pub token: String, pub user_type: &'static str }

pub struct LaunchCtx<'a> {
    pub manifest: &'a Value, pub classpath: &'a [String], pub game_dir: &'a Path, pub assets_dir: &'a Path, pub asset_index_id: &'a str,
    pub natives_dir: &'a Path, pub library_dir: &'a Path, pub version_name: &'a str, pub account: Account,
    pub memory_mb: u64, pub extra_jvm: Vec<String>, pub width: u64, pub height: u64, pub fullscreen: bool,
    pub server: Option<(String, u16)>, pub log_config_arg: Option<String>, pub rule: RuleCtx,
}

/// Splits `-XX:+UseG1GC -Dfoo="a b"` into argv entries; quotes group words and are removed.
pub fn split_args(s: &str) -> Vec<String> {
    let (mut out, mut cur, mut quote, mut has) = (Vec::new(), String::new(), None::<char>, false);
    for ch in s.chars() {
        match quote {
            Some(q) => { if ch == q { quote = None } else { cur.push(ch) } }
            None if ch == '"' || ch == '\'' => { quote = Some(ch); has = true; }
            None if ch.is_whitespace() => { if !cur.is_empty() || has { out.push(std::mem::take(&mut cur)); } has = false; }
            None => cur.push(ch),
        }
    }
    if !cur.is_empty() || has { out.push(cur); }
    out
}

fn expand(list: &[Value], ctx: &RuleCtx, vars: &HashMap<&str, String>) -> Vec<String> {
    let re = Regex::new(r"\$\{([^}]+)\}").unwrap();
    let sub = |s: &str| re.replace_all(s, |c: &regex::Captures| vars.get(&c[1]).cloned().unwrap_or_default()).to_string();
    let mut out = Vec::new();
    for item in list {
        if let Some(s) = item.as_str() { out.push(sub(s)); continue; }
        if !rule_allows(item.get("rules"), ctx) { continue; }
        match &item["value"] {
            Value::Array(a) => for v in a { out.push(sub(v.as_str().unwrap_or(""))); },
            Value::String(s) => out.push(sub(s)),
            _ => {}
        }
    }
    out
}

/// Everything after the java executable: JVM flags, classpath, main class, game arguments.
pub fn build_args(c: &LaunchCtx) -> Vec<String> {
    let mut rule = c.rule.clone();
    // `is_demo_user` is intentionally never set, so Mojang's `--demo` argument can never be enabled.
    for (k, v) in [
        ("has_custom_resolution", c.width > 0 && c.height > 0), ("has_quick_plays_support", true),
        ("is_quick_play_multiplayer", c.server.is_some()), ("is_quick_play_singleplayer", false), ("is_quick_play_realms", false),
    ] { rule.features.insert(k.into(), v); }

    let cp = c.classpath.join(CP_SEP);
    let s = |p: &Path| p.to_string_lossy().to_string();
    let a = &c.account;
    let vars: HashMap<&str, String> = HashMap::from([
        ("auth_player_name", a.name.clone()), ("auth_uuid", a.uuid.clone()), ("auth_access_token", a.token.clone()),
        ("auth_xuid", "0".into()), ("clientid", "0".into()), ("user_type", a.user_type.into()),
        ("version_name", c.version_name.into()), ("version_type", c.manifest["type"].as_str().unwrap_or("release").into()),
        ("game_directory", s(c.game_dir)), ("assets_root", s(c.assets_dir)), ("assets_index_name", c.asset_index_id.into()),
        ("natives_directory", s(c.natives_dir)), ("library_directory", s(c.library_dir)), ("classpath_separator", CP_SEP.into()),
        ("launcher_name", "PvpRac".into()), ("launcher_version", "0.4.0".into()),
        ("resolution_width", c.width.to_string()), ("resolution_height", c.height.to_string()),
        ("quickPlayMultiplayer", c.server.as_ref().map(|(h, p)| format!("{h}:{p}")).unwrap_or_default()),
        ("quickPlayPath", String::new()), ("quickPlaySingleplayer", String::new()), ("quickPlayRealms", String::new()),
        ("auth_session", format!("token:{}:{}", a.token, a.uuid)), ("game_assets", s(c.assets_dir)),
        ("user_properties", "{}".into()), ("classpath", cp.clone()),
    ]);

    let legacy = c.manifest.get("arguments").map(|v| v.is_null()).unwrap_or(true);   // 1.12 and older: one `minecraftArguments` string
    let mut jvm = vec![format!("-Xmx{}M", c.memory_mb), format!("-Xms{}M", c.memory_mb)];
    jvm.extend(c.extra_jvm.iter().cloned());
    if legacy {
        jvm.extend([format!("-Djava.library.path={}", s(c.natives_dir)), "-Dminecraft.launcher.brand=PvpRac".into(), "-cp".into(), cp]);
    } else {
        jvm.extend(expand(c.manifest["arguments"]["jvm"].as_array().map(|v| v.as_slice()).unwrap_or(&[]), &rule, &vars));
    }
    if let Some(l) = &c.log_config_arg { jvm.push(l.clone()); }

    let mut game = if legacy {
        let words: Vec<Value> = c.manifest["minecraftArguments"].as_str().unwrap_or("").split_whitespace().map(|w| Value::String(w.into())).collect();
        expand(&words, &rule, &vars)
    } else {
        expand(c.manifest["arguments"]["game"].as_array().map(|v| v.as_slice()).unwrap_or(&[]), &rule, &vars)
    };
    if legacy && c.width > 0 && c.height > 0 { game.extend(["--width".into(), c.width.to_string(), "--height".into(), c.height.to_string()]); }
    if c.fullscreen { game.push("--fullscreen".into()); }
    game.retain(|g| g != "--demo");   // belt and braces: never start in demo mode
    let mut all = jvm;
    all.push(c.manifest["mainClass"].as_str().unwrap_or("").into());
    all.extend(game);
    all
}
