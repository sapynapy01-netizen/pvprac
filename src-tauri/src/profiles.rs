//! Profiles live in one JSON file; each gets its own instance folder (mods, worlds, options).
use crate::store;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{fs, path::PathBuf, sync::Mutex};

const COLORS: [&str; 6] = ["#62C43A", "#F7C036", "#3ED6E0", "#EE4E42", "#A874FF", "#EC8A4C"];

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Profile {
    pub id: String,
    pub name: String,
    pub mc_version: String,
    pub loader: String,   // "vanilla" | "fabric"
    #[serde(skip_serializing_if = "Option::is_none")] pub loader_version: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")] pub ram_mb: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")] pub jvm_args: Option<String>,
    pub color: String,
    #[serde(skip_serializing_if = "Option::is_none")] pub last_played: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")] pub play_seconds: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")] pub quick_server: Option<String>,   // auto-join this server on launch (1.20+)
    #[serde(default)] pub pinned: bool,
}

static LOCK: Mutex<()> = Mutex::new(());
fn file() -> PathBuf { store::user_dir().join("profiles.json") }
pub fn list() -> Vec<Profile> { store::read_json(&file()).unwrap_or_default() }
fn write(l: &[Profile]) { let _ = store::atomic_write(&file(), serde_json::to_string_pretty(l).unwrap_or_default().as_bytes()); }
pub fn get(id: &str) -> Option<Profile> { list().into_iter().find(|p| p.id == id) }
pub fn instance_dir(id: &str) -> PathBuf { store::game_dir().join("instances").join(id) }

fn check(name: &str, mc: &str) -> Result<(), String> {
    let n = name.trim();
    if n.is_empty() || n.chars().count() > 32 { return Err("Give the profile a name of up to 32 characters.".into()); }
    if mc.is_empty() { return Err("Pick a Minecraft version.".into()); }
    Ok(())
}

pub fn create(input: &Value) -> Result<Profile, String> {
    let _g = LOCK.lock().unwrap();
    let name = input["name"].as_str().unwrap_or("").trim().to_string();
    let mc = input["mcVersion"].as_str().unwrap_or("").to_string();
    check(&name, &mc)?;
    let loader = input["loader"].as_str().unwrap_or("vanilla").to_string();
    let l = list();
    let mut slug: String = name.to_lowercase().chars().map(|c| if c.is_ascii_alphanumeric() { c } else { '-' }).collect();
    slug = slug.split('-').filter(|s| !s.is_empty()).collect::<Vec<_>>().join("-");
    slug.truncate(20);
    if slug.is_empty() { slug = "profile".into(); }
    let (mut id, mut n) = (slug.clone(), 1);
    while l.iter().any(|p| p.id == id) { n += 1; id = format!("{slug}-{n}"); }
    let p = Profile {
        id, name, mc_version: mc, loader_version: if loader == "fabric" { input["loaderVersion"].as_str().map(String::from) } else { None }, loader,
        ram_mb: None, jvm_args: None, last_played: None, play_seconds: None, quick_server: None, pinned: false,
        color: input["color"].as_str().map(String::from).unwrap_or_else(|| COLORS[l.len() % COLORS.len()].to_string()),
    };
    let mut all = l; all.push(p.clone()); write(&all);
    Ok(p)
}

pub fn update(id: &str, patch: &Value) -> Result<Profile, String> {
    let _g = LOCK.lock().unwrap();
    let cur = list().into_iter().find(|p| p.id == id).ok_or("Profile not found.")?;
    let mut v = serde_json::to_value(&cur).unwrap();
    if let Some(p) = patch.as_object() { for (k, val) in p { if k != "id" { v[k] = val.clone(); } } }
    let next: Profile = serde_json::from_value(v).map_err(|e| e.to_string())?;
    check(&next.name, &next.mc_version)?;
    let all: Vec<Profile> = list().into_iter().map(|p| if p.id == id { next.clone() } else { p }).collect();
    write(&all);
    Ok(next)
}

pub fn remove(id: &str, delete_files: bool) {
    let _g = LOCK.lock().unwrap();
    let all: Vec<Profile> = list().into_iter().filter(|p| p.id != id).collect();
    write(&all);
    if delete_files { let _ = fs::remove_dir_all(instance_dir(id)); }
    if store::settings()["profile"] == id { store::patch_settings(&json!({ "profile": all.first().map(|p| p.id.clone()).unwrap_or_default() })); }
}

fn copy_dir(from: &std::path::Path, to: &std::path::Path) -> std::io::Result<()> {
    fs::create_dir_all(to)?;
    for e in fs::read_dir(from)?.flatten() {
        let (src, dst) = (e.path(), to.join(e.file_name()));
        if src.is_dir() { copy_dir(&src, &dst)?; } else { fs::copy(&src, &dst)?; }
    }
    Ok(())
}

fn dir_bytes(dir: &std::path::Path, left: &mut i64) -> u64 {
    let mut total = 0u64;
    if let Ok(rd) = fs::read_dir(dir) {
        for e in rd.flatten() {
            if *left <= 0 { break; }
            *left -= 1;
            let path = e.path();
            if path.is_dir() { total += dir_bytes(&path, left); } else if let Ok(m) = e.metadata() { total += m.len(); }
        }
    }
    total
}

/// Every world in every profile, for the "Copy worlds" step when creating a new version.
pub fn all_worlds() -> Value {
    use base64::Engine;
    let mut out: Vec<Value> = vec![];
    for p in list() {
        let dir = instance_dir(&p.id).join("saves");
        let Ok(rd) = fs::read_dir(&dir) else { continue };
        for e in rd.flatten() {
            let path = e.path();
            if !path.is_dir() || !path.join("level.dat").exists() { continue; }
            let modified = e.metadata().ok().and_then(|m| m.modified().ok()).map(|t| { let d: chrono::DateTime<chrono::Utc> = t.into(); d.timestamp_millis() }).unwrap_or(0);
            let mut budget = 20_000i64;
            let size = dir_bytes(&path, &mut budget);
            let icon = fs::read(path.join("icon.png")).ok().filter(|b| b.len() < 96_000)
                .map(|b| format!("data:image/png;base64,{}", base64::engine::general_purpose::STANDARD.encode(b)));
            out.push(json!({ "profileId": p.id, "profileName": p.name, "mcVersion": p.mc_version, "name": e.file_name().to_string_lossy(), "size": size, "modified": modified, "icon": icon }));
        }
    }
    out.sort_by(|a, b| b["modified"].as_i64().cmp(&a["modified"].as_i64()));
    Value::Array(out)
}

/// Copy the picked worlds ({profileId, name}) into a profile's saves folder. Never overwrites: clashes get a number.
pub fn copy_worlds(dest: &str, picks: &Value) -> Result<usize, String> {
    let dest_saves = instance_dir(dest).join("saves");
    fs::create_dir_all(&dest_saves).map_err(|e| e.to_string())?;
    let mut n = 0;
    for pick in picks.as_array().cloned().unwrap_or_default() {
        let (pid, name) = (pick["profileId"].as_str().unwrap_or(""), pick["name"].as_str().unwrap_or(""));
        if name.is_empty() || name.contains(['/', '\\']) || name == ".." || name == "." || get(pid).is_none() { continue; }
        let from = instance_dir(pid).join("saves").join(name);
        if !from.is_dir() { continue; }
        let mut target = dest_saves.join(name);
        let mut k = 1;
        while target.exists() { k += 1; target = dest_saves.join(format!("{name} ({k})")); }
        copy_dir(&from, &target).map_err(|e| e.to_string())?;
        n += 1;
    }
    Ok(n)
}

pub fn duplicate(id: &str) -> Result<Profile, String> {
    let src = get(id).ok_or("Profile not found.")?;
    let mut p = create(&json!({ "name": format!("{} copy", src.name.chars().take(26).collect::<String>()), "mcVersion": src.mc_version, "loader": src.loader, "loaderVersion": src.loader_version, "color": src.color }))?;
    p.ram_mb = src.ram_mb; p.jvm_args = src.jvm_args.clone();
    let _ = update(&p.id, &json!({ "ramMb": p.ram_mb, "jvmArgs": p.jvm_args }));
    let from = instance_dir(id);
    if from.exists() { copy_dir(&from, &instance_dir(&p.id)).map_err(|e| e.to_string())?; }
    Ok(p)
}

/// Switch Minecraft version, keep worlds/options, and move every installed mod to the new version.
pub async fn change_version(id: &str, mc: &str, loader_version: Option<String>) -> Result<Value, String> {
    let cur = get(id).ok_or("Profile not found.")?;
    let mut patch = json!({ "mcVersion": mc });
    if cur.loader == "fabric" { if let Some(lv) = loader_version { patch["loaderVersion"] = json!(lv); } }
    let next = update(id, &patch)?;
    crate::launcher::clear_state(&instance_dir(id));
    let _ = fs::remove_dir_all(store::game_dir().join("versions").join(format!("fabric-loader-{}-{}", next.loader_version.clone().unwrap_or_default(), mc)).join("natives"));
    Ok(crate::meta::migrate(&instance_dir(id), mc, &next.loader).await)
}

pub fn worlds(id: &str) -> Value {
    let dir = instance_dir(id).join("saves");
    let mut v: Vec<(String, i64)> = fs::read_dir(&dir).map(|rd| rd.flatten().filter(|e| e.path().is_dir()).map(|e| {
        let t = e.metadata().ok().and_then(|m| m.modified().ok()).map(|t| { let d: chrono::DateTime<chrono::Utc> = t.into(); d.timestamp_millis() }).unwrap_or(0);
        (e.file_name().to_string_lossy().to_string(), t)
    }).collect()).unwrap_or_default();
    v.sort_by(|a, b| b.1.cmp(&a.1));
    json!({ "path": dir.to_string_lossy(), "worlds": v.into_iter().map(|(name, modified)| json!({ "name": name, "modified": modified })).collect::<Vec<_>>() })
}

/// Share code: a compact text blob (version, loader, mod list) a friend can paste to get the same profile.
pub fn export_code(id: &str) -> Result<String, String> {
    use base64::Engine;
    let p = get(id).ok_or("Profile not found.")?;
    let mods: Vec<Value> = crate::meta::list_installed(&instance_dir(id)).into_iter()
        .filter(|i| i["dep"] != true)
        .map(|i| json!({ "id": i["id"], "type": i["type"] })).collect();
    let v = json!({ "n": p.name, "mc": p.mc_version, "l": p.loader, "lv": p.loader_version, "c": p.color, "m": mods });
    Ok(format!("pvprac:{}", base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(v.to_string())))
}

pub async fn import_code(code: &str) -> Result<Value, String> {
    use base64::Engine;
    let raw = code.trim().strip_prefix("pvprac:").ok_or("That is not a PvpRac share code.")?;
    let bytes = base64::engine::general_purpose::URL_SAFE_NO_PAD.decode(raw).map_err(|_| "The share code is damaged.")?;
    let v: Value = serde_json::from_slice(&bytes).map_err(|_| "The share code is damaged.")?;
    let (mc, loader) = (v["mc"].as_str().unwrap_or("").to_string(), v["l"].as_str().unwrap_or("vanilla").to_string());
    let p = create(&json!({ "name": v["n"].as_str().unwrap_or("Imported").chars().take(32).collect::<String>(), "mcVersion": mc, "loader": loader, "loaderVersion": v["lv"], "color": v["c"].as_str().unwrap_or("#AEB4BC") }))?;
    let dir = instance_dir(&p.id);
    let (mut done, mut failed) = (0, Vec::new());
    for m in v["m"].as_array().cloned().unwrap_or_default() {
        let (mid, ty) = (m["id"].as_str().unwrap_or(""), m["type"].as_str().unwrap_or("mod"));
        if mid.is_empty() { continue; }
        match crate::meta::install_project(&dir, mid, ty, &mc, &loader, false, 0, None, true).await { Ok(_) => done += 1, Err(_) => failed.push(mid.to_string()) }
    }
    Ok(json!({ "profile": p, "installed": done, "failed": failed }))
}
