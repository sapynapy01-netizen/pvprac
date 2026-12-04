//! Minecraft/Fabric version lists, Modrinth browse + install, skins, log redaction/upload.
use crate::{http::{self, client}, store};
use base64::Engine as _;
use regex::Regex;
use serde_json::{json, Value};
use std::{collections::{HashMap, HashSet}, fs, path::{Path, PathBuf}, sync::{Mutex, OnceLock}, time::Duration};

// ====================================================================== versions
const OLDEST: &str = "2015-12-09";   // 1.8.9 is the oldest version the launcher offers

pub fn versions_cache() -> PathBuf { store::user_dir().join("versions-cache.json") }

/// Read a previously saved list synchronously so the version picker can render immediately.
pub fn read_cached_versions() -> Option<Value> {
    let v: Value = store::read_json(&versions_cache())?;
    if v["versions"].is_array() { Some(v) } else { None }
}

pub async fn list_versions() -> Result<Value, String> {
    let (manifest, game, loaders) = tokio::join!(
        http::get_json::<Value>("https://piston-meta.mojang.com/mc/game/version_manifest_v2.json", 10_000),
        http::get_json::<Value>("https://meta.fabricmc.net/v2/versions/game", 10_000),
        http::get_json::<Value>("https://meta.fabricmc.net/v2/versions/loader", 10_000),
    );
    match manifest {
        Ok(m) => {
            let fabric: HashSet<String> = game.ok().and_then(|g| g.as_array().map(|a| a.iter().filter_map(|v| v["version"].as_str().map(String::from)).collect())).unwrap_or_default();
            let latest_loader = loaders.ok().and_then(|l| l.as_array().and_then(|a| a.iter().find(|x| x["stable"] == true).and_then(|x| x["version"].as_str().map(String::from))));
            let versions: Vec<Value> = m["versions"].as_array().cloned().unwrap_or_default().into_iter()
                .filter(|v| matches!(v["type"].as_str(), Some("release") | Some("snapshot")) && (v["id"] == "1.8.9" || v["releaseTime"].as_str().unwrap_or("") >= OLDEST))
                .map(|v| { let id = v["id"].as_str().unwrap_or("").to_string(); json!({ "id": id, "type": v["type"], "releaseTime": v["releaseTime"], "fabric": fabric.contains(&id) }) })
                .collect();
            let out = json!({ "versions": versions, "latestLoader": latest_loader });
            let _ = store::atomic_write(&versions_cache(), out.to_string().as_bytes());
            Ok(out)
        }
        Err(e) => {
            crate::log(&format!("version list fetch failed: {e}"));
            read_cached_versions().ok_or("Could not load the Minecraft version list. Check your internet connection.".into())
        }
    }
}

/// Mojang's launcher patch notes: one entry per release or snapshot with its official art. Used for per-version pictures and the news card.
pub async fn news() -> Value {
    let path = store::user_dir().join("news-cache.json");
    let fresh = std::fs::metadata(&path).and_then(|m| m.modified()).ok().and_then(|t| t.elapsed().ok()).map(|d| d.as_secs() < 6 * 3600).unwrap_or(false);
    if fresh { if let Some(v) = store::read_json::<Value>(&path) { return v; } }
    match http::get_json::<Value>("https://launchercontent.mojang.com/v2/javaPatchNotes.json", 12_000).await {
        Ok(raw) => {
            let entries: Vec<Value> = raw["entries"].as_array().cloned().unwrap_or_default().into_iter().filter_map(|e| {
                let version = e["version"].as_str()?.to_string();
                let url = e["image"]["url"].as_str()?.to_string();
                let image = if url.starts_with("http") { url } else { format!("https://launchercontent.mojang.com{url}") };
                Some(json!({ "version": version, "type": e["type"], "title": e["title"], "date": e["date"], "text": e["shortText"], "image": image }))
            }).collect();
            let out = json!({ "entries": entries });
            let _ = store::atomic_write(&path, out.to_string().as_bytes());
            out
        }
        Err(e) => {
            crate::log(&format!("news fetch failed: {e}"));
            store::read_json::<Value>(&path).unwrap_or_else(|| json!({ "entries": [] }))
        }
    }
}

// ====================================================================== modrinth
pub(crate) const API: &str = "https://api.modrinth.com/v2";
pub(crate) fn folder(t: &str) -> &'static str { match t { "modpack" => "modpacks", "resourcepack" => "resourcepacks", "shader" => "shaderpacks", _ => "mods" } }
const TYPES: [&str; 4] = ["mod", "modpack", "resourcepack", "shader"];

pub async fn search(o: &Value, mc: &str, loader: &str) -> Result<Value, String> {
    let ty = o["type"].as_str().unwrap_or("mod");
    let mut facets: Vec<Vec<String>> = vec![vec![format!("project_type:{ty}")], vec![format!("versions:{mc}")]];
    if ty == "mod" { facets.push(vec![format!("categories:{loader}")]); }
    if let Some(c) = o["category"].as_str().filter(|c| !c.is_empty()) { facets.push(vec![format!("categories:{c}")]); }
    let query = o["query"].as_str().unwrap_or("");
    let url = reqwest::Url::parse_with_params(&format!("{API}/search"), [
        ("query", query.to_string()), ("facets", serde_json::to_string(&facets).unwrap()), ("limit", "20".into()),
        ("offset", o["offset"].as_u64().unwrap_or(0).to_string()), ("index", if query.is_empty() { "downloads".into() } else { "relevance".to_string() }),
    ]).map_err(|e| e.to_string())?;
    let r: Value = http::get_json(url.as_str(), 10_000).await?;
    let hits: Vec<Value> = r["hits"].as_array().cloned().unwrap_or_default().iter().map(|h| json!({
        "id": h["project_id"], "slug": h["slug"], "title": h["title"], "description": h["description"],
        "icon": h["icon_url"], "downloads": h["downloads"], "author": h["author"] })).collect();
    Ok(json!({ "hits": hits, "total": r["total_hits"] }))
}

fn manifest_file(dir: &Path) -> PathBuf { dir.join(".blockforge-installed.json") }
pub(crate) fn read_manifest(dir: &Path) -> serde_json::Map<String, Value> { store::read_json(&manifest_file(dir)).unwrap_or_default() }
fn write_manifest(dir: &Path, m: &serde_json::Map<String, Value>) { let _ = store::atomic_write(&manifest_file(dir), serde_json::to_string_pretty(m).unwrap_or_default().as_bytes()); }

/// Installs a project (id or slug) plus its required dependencies into the instance folder. Returns everything newly installed.
pub fn install_project<'a>(dir: &'a Path, r: &'a str, ty: &'a str, mc: &'a str, loader: &'a str, is_dep: bool, depth: u32, pick: Option<&'a str>, with_deps: bool)
    -> std::pin::Pin<Box<dyn std::future::Future<Output = Result<Vec<Value>, String>> + Send + 'a>> {
    Box::pin(async move {
        let mut vurl = reqwest::Url::parse(&format!("{API}/project/{r}/version")).map_err(|e| e.to_string())?;
        vurl.query_pairs_mut().append_pair("game_versions", &json!([mc]).to_string());
        if ty == "mod" { vurl.query_pairs_mut().append_pair("loaders", &json!([loader]).to_string()); }
        let purl = format!("{API}/project/{r}");
        let (versions, project) = if let Some(vid) = pick {
            // A specific version the player chose (upgrade / downgrade): fetch exactly that one.
            let one = format!("{API}/version/{vid}");
            let (vv, pj) = tokio::join!(http::get_json::<Value>(&one, 10_000), http::get_json::<Value>(&purl, 10_000));
            (vv.map(|x| vec![x]), pj)
        } else {
            tokio::join!(
                http::get_json::<Vec<Value>>(vurl.as_str(), 10_000),
                http::get_json::<Value>(&purl, 10_000)
            )
        };
        let versions = versions?;
        if pick.is_some() {
            if let (Some(pid), Some(vp)) = (project.as_ref().ok().and_then(|p| p["id"].as_str()), versions.first().and_then(|v| v["project_id"].as_str())) {
                if pid != vp { return Err("That version belongs to a different project.".into()); }
            }
        }
        let icon_url = project.as_ref().ok().and_then(|p| p["icon_url"].as_str().map(String::from));
        let title = project.ok().and_then(|p| p["title"].as_str().map(String::from)).unwrap_or(r.to_string());
        let v = versions.iter().find(|x| x["version_type"] == "release").or(versions.first())
            .ok_or_else(|| format!("{title} has no {}build for Minecraft {mc}.", if ty == "mod" { format!("{loader} ") } else { String::new() }))?;
        let files = v["files"].as_array().cloned().unwrap_or_default();
        let f = files.iter().find(|x| x["primary"] == true).or(files.first()).ok_or("That project has no downloadable file.")?;
        let filename = f["filename"].as_str().unwrap_or("download.jar");
        let pid = v["project_id"].as_str().unwrap_or(r).to_string();
        let manifest = read_manifest(dir);
        let have = manifest.get(&pid).cloned();
        let target = dir.join(folder(ty)).join(filename);
        let mut done = Vec::new();

        if !(have.as_ref().map(|h| h["file"] == filename).unwrap_or(false) && target.exists()) {
            http::download_file(f["url"].as_str().unwrap_or(""), &target, &http::DlOpts {
                hash: Some(http::Hash { alg: "sha512", hex: f["hashes"]["sha512"].as_str().unwrap_or("").into() }), ..Default::default() }).await?;
            if let Some(h) = &have { if h["file"] != filename { let _ = fs::remove_file(dir.join(folder(h["type"].as_str().unwrap_or("mod"))).join(h["file"].as_str().unwrap_or(""))); } }
            let req_deps: Vec<Value> = v["dependencies"].as_array().cloned().unwrap_or_default().iter()
                .filter(|d| d["dependency_type"] == "required").filter_map(|d| d["project_id"].as_str().map(|x| json!(x))).collect();
            let mut item = json!({ "id": pid, "title": title, "type": ty, "file": filename, "version": v["version_number"],
                "versionId": v["id"], "date": v["date_published"], "deps": req_deps });
            if is_dep { item["dep"] = json!(true); }
            if let Some(u) = &icon_url { item["icon"] = json!(u); }
            let mut m = read_manifest(dir);
            let mut stored = item.clone();
            if have.as_ref().map(|h| h["dep"] != true).unwrap_or(false) { stored.as_object_mut().unwrap().remove("dep"); }
            m.insert(pid.clone(), stored);
            write_manifest(dir, &m);
            done.push(item);
            crate::log(&format!("installed {title} {} -> {}", v["version_number"], target.display()));
        } else if let Some(h) = &have {
            // Installed by an older launcher: remember which version it is and what it needs, for the version picker.
            if h["versionId"].is_null() {
                let mut m = read_manifest(dir);
                if let Some(e) = m.get_mut(&pid) {
                    e["versionId"] = v["id"].clone(); e["date"] = v["date_published"].clone();
                    e["deps"] = Value::Array(v["dependencies"].as_array().cloned().unwrap_or_default().iter()
                        .filter(|d| d["dependency_type"] == "required").filter_map(|d| d["project_id"].as_str().map(|x| json!(x))).collect());
                }
                write_manifest(dir, &m);
            }
        }
        if ty == "mod" && with_deps && depth < 3 {
            for d in v["dependencies"].as_array().cloned().unwrap_or_default() {
                let Some(dp) = d["project_id"].as_str() else { continue };
                if d["dependency_type"] != "required" || read_manifest(dir).contains_key(dp) { continue; }
                match install_project(dir, dp, "mod", mc, loader, true, depth + 1, None, true).await {
                    Ok(mut x) => done.append(&mut x),
                    Err(e) => crate::log(&format!("dependency {dp} failed: {e}")),
                }
            }
        }
        Ok(done)
    })
}

/// Older installs have no icon stored: fetch them all in one request and save them.
pub async fn backfill_icons(dir: &Path) {
    let mut m = read_manifest(dir);
    let ids: Vec<String> = m.iter().filter(|(_, v)| v["icon"].is_null() && v["manual"] != true).map(|(k, _)| k.clone()).collect();
    if ids.is_empty() { return; }
    let url = format!("{API}/projects?ids={}", json!(ids));
    let Ok(list) = http::get_json::<Vec<Value>>(&url, 8_000).await else { return };
    for p in list {
        if let (Some(id), Some(ic)) = (p["id"].as_str(), p["icon_url"].as_str()) { if let Some(e) = m.get_mut(id) { e["icon"] = json!(ic); } }
    }
    write_manifest(dir, &m);
}

/// Tracked items plus any jar the player dropped in by hand.
pub fn list_installed(dir: &Path) -> Vec<Value> {
    let m = read_manifest(dir);
    let mut items: Vec<Value> = Vec::new();
    for i in m.values() {
        let p = dir.join(folder(i["type"].as_str().unwrap_or("mod"))).join(i["file"].as_str().unwrap_or(""));
        let off = PathBuf::from(format!("{}.disabled", p.display()));
        let mut it = i.clone();
        if p.exists() { it["enabled"] = json!(true); items.push(it); } else if off.exists() { it["enabled"] = json!(false); items.push(it); }
    }
    let tracked: HashSet<String> = items.iter().map(|i| format!("{}/{}", i["type"].as_str().unwrap_or(""), i["file"].as_str().unwrap_or(""))).collect();
    let ext = Regex::new(r"(?i)\.(jar|zip|mrpack)(\.disabled)?$").unwrap();
    for ty in TYPES {
        let Ok(rd) = fs::read_dir(dir.join(folder(ty))) else { continue };
        for e in rd.flatten() {
            let f = e.file_name().to_string_lossy().to_string();
            let base = f.strip_suffix(".disabled").unwrap_or(&f).to_string();
            if f.ends_with(".part") || tracked.contains(&format!("{ty}/{base}")) || !ext.is_match(&f) { continue; }
            items.push(json!({ "id": format!("file:{ty}:{f}"), "title": ext.replace(&f, ""), "type": ty, "file": f, "version": "", "manual": true, "enabled": !f.ends_with(".disabled") }));
        }
    }
    items
}

/// One Fabric mod found inside a jar in the mods folder (read from its fabric.mod.json).
#[derive(Clone, Debug)]
pub struct JarMod { pub id: String, pub name: String, pub version: String, pub file: String, pub enabled: bool }

/// Reads fabric.mod.json out of every jar in `mods/` (enabled or switched off). Used to recognise mods by their
/// real mod id, so a hand-added jar still counts as "already installed" and crash reports can be mapped to files.
pub fn scan_jars(dir: &Path) -> Vec<JarMod> {
    let mut out = Vec::new();
    let Ok(rd) = fs::read_dir(dir.join("mods")) else { return out };
    for e in rd.flatten() {
        let name = e.file_name().to_string_lossy().to_string();
        let enabled = !name.ends_with(".disabled");
        let base = name.strip_suffix(".disabled").unwrap_or(&name).to_string();
        if !base.to_lowercase().ends_with(".jar") { continue; }
        for (id, display, version) in jar_ids(&e.path()) {
            out.push(JarMod { id, name: display, version, file: base.clone(), enabled });
        }
    }
    out
}

/// (mod id or provided id, display name, version) for one jar. Opening and parsing a jar is the slow part of `scan_jars`, and a launch
/// scans the whole mods folder, so the result is remembered per file and only read again when the file's size or time changes.
fn jar_ids(path: &Path) -> Vec<(String, String, String)> {
    type Key = (u64, Option<std::time::SystemTime>);
    static CACHE: OnceLock<Mutex<HashMap<PathBuf, (Key, Vec<(String, String, String)>)>>> = OnceLock::new();
    let cache = CACHE.get_or_init(Default::default);
    let key: Option<Key> = fs::metadata(path).ok().map(|m| (m.len(), m.modified().ok()));
    if let Some(k) = key {
        if let Some((ck, v)) = cache.lock().unwrap().get(path) { if *ck == k { return v.clone(); } }
    }
    let v = read_jar_ids(path);
    if let Some(k) = key { cache.lock().unwrap().insert(path.to_path_buf(), (k, v.clone())); }
    v
}

fn read_jar_ids(path: &Path) -> Vec<(String, String, String)> {
    use std::io::Read;
    let mut out = Vec::new();
    let Ok(f) = fs::File::open(path) else { return out };
    let Ok(mut zip) = zip::ZipArchive::new(f) else { return out };
    let Ok(mut entry) = zip.by_name("fabric.mod.json") else { return out };
    let mut text = String::new();
    if entry.read_to_string(&mut text).is_err() { return out; }
    let Ok(j) = serde_json::from_str::<Value>(text.trim_start_matches('\u{feff}')) else { return out };
    let Some(id) = j["id"].as_str() else { return out };
    let display = j["name"].as_str().unwrap_or(id).to_string();
    let version = j["version"].as_str().unwrap_or("").to_string();
    out.push((id.to_string(), display.clone(), version.clone()));
    for extra in j["provides"].as_array().cloned().unwrap_or_default() {
        if let Some(x) = extra.as_str() { out.push((x.to_string(), display.clone(), version.clone())); }
    }
    out
}

/// Enable/disable by renaming `x.jar` <-> `x.jar.disabled` (the game ignores the latter).
pub fn set_enabled(dir: &Path, id: &str, enabled: bool) -> Result<(), String> {
    let path = if let Some(rest) = id.strip_prefix("file:") {
        let (ty, name) = rest.split_once(':').ok_or("Invalid item.")?;
        if name.contains('/') || name.contains('\\') || name.contains("..") || !TYPES.contains(&ty) { return Err("Invalid file name.".into()); }
        dir.join(folder(ty)).join(name.strip_suffix(".disabled").unwrap_or(name))
    } else {
        let m = read_manifest(dir);
        let it = m.get(id).ok_or("That item is not installed.")?;
        dir.join(folder(it["type"].as_str().unwrap_or("mod"))).join(it["file"].as_str().unwrap_or(""))
    };
    let off = PathBuf::from(format!("{}.disabled", path.display()));
    if enabled { if off.exists() { fs::rename(&off, &path).map_err(|e| e.to_string())?; } }
    else if path.exists() { fs::rename(&path, &off).map_err(|e| e.to_string())?; }
    Ok(())
}

/// After a Minecraft version change: re-resolve every tracked item for the new version.
/// Items with no build for it are disabled (not deleted) so the game still starts.
pub async fn migrate(dir: &Path, mc: &str, loader: &str) -> Value {
    let items: Vec<Value> = read_manifest(dir).values().cloned().collect();
    let (mut updated, mut failed) = (Vec::new(), Vec::new());
    for it in items {
        let (id, ty, title) = (it["id"].as_str().unwrap_or("").to_string(), it["type"].as_str().unwrap_or("mod").to_string(), it["title"].as_str().unwrap_or("").to_string());
        if ty == "mod" && loader == "vanilla" { continue; }
        match install_project(dir, &id, &ty, mc, loader, it["dep"] == true, 0, None, true).await {
            Ok(_) => updated.push(title),
            Err(e) => { let _ = set_enabled(dir, &id, false); failed.push(json!({ "title": title, "reason": e })); }
        }
    }
    json!({ "updated": updated, "failed": failed })
}

/// Re-check every tracked item for a newer build of the same Minecraft version.
pub async fn update_all(dir: &Path, mc: &str, loader: &str) -> Value { migrate(dir, mc, loader).await }

pub fn remove_installed(dir: &Path, id: &str) -> Result<(), String> {
    if let Some(rest) = id.strip_prefix("file:") {
        let (ty, name) = rest.split_once(':').ok_or("Invalid item.")?;
        if name.contains('/') || name.contains('\\') || name.contains("..") || !TYPES.contains(&ty) { return Err("Invalid file name.".into()); }
        let _ = fs::remove_file(dir.join(folder(ty)).join(name));
        let _ = fs::remove_file(dir.join(folder(ty)).join(name.strip_suffix(".disabled").unwrap_or(name)));
        return Ok(());
    }
    let mut m = read_manifest(dir);
    let Some(it) = m.remove(id) else { return Ok(()) };
    let f = dir.join(folder(it["type"].as_str().unwrap_or("mod"))).join(it["file"].as_str().unwrap_or(""));
    let _ = fs::remove_file(&f);
    let _ = fs::remove_file(PathBuf::from(format!("{}.disabled", f.display())));
    write_manifest(dir, &m);
    Ok(())
}

// ====================================================================== skins
/// MHF_Steve: the account whose skin is the original default Steve.
const STEVE_UUID: &str = "c06f89064c8a49119c29ea1dbd1aab82";
const DEFAULT_NAMEMC_SKIN: &str = "https://s.namemc.com/i/skin/texture/928b4b71727925c5.png";
fn skin_cache() -> &'static Mutex<HashMap<String, Option<Value>>> { static C: OnceLock<Mutex<HashMap<String, Option<Value>>>> = OnceLock::new(); C.get_or_init(Default::default) }
fn b64() -> base64::engine::GeneralPurpose { base64::engine::general_purpose::STANDARD }

async fn fetch_png(url: &str, ms: u64) -> Option<Vec<u8>> {
    let r = client().get(url).timeout(Duration::from_millis(ms)).send().await.ok()?;
    if !r.status().is_success() { return None; }
    Some(r.bytes().await.ok()?.to_vec())
}

async fn preferred_default_skin() -> Option<Value> {
    let b = fetch_png(DEFAULT_NAMEMC_SKIN, 5000).await?;
    // Only accept a real 64x64 PNG Minecraft skin texture.
    if b.len() < 24 || b[..8] != [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] || u32::from_be_bytes(b[16..20].try_into().ok()?) != 64 || u32::from_be_bytes(b[20..24].try_into().ok()?) != 64 { return None; }
    Some(json!({ "dataUrl": format!("data:image/png;base64,{}", b64().encode(&b)), "slim": false }))
}

async fn skin_from_profile(id: &str) -> Option<(Option<Value>, bool)> {
    let prof: Value = http::get_json(&format!("https://sessionserver.mojang.com/session/minecraft/profile/{id}"), 6000).await.ok()?;
    let tex = prof["properties"].as_array()?.iter().find(|p| p["name"] == "textures")?;
    let data: Value = serde_json::from_slice(&b64().decode(tex["value"].as_str()?).ok()?).ok()?;
    let skin = &data["textures"]["SKIN"];
    let url = skin["url"].as_str()?;
    if !url.starts_with("http://textures.minecraft.net/") && !url.starts_with("https://textures.minecraft.net/") { return None; }
    let bytes = fetch_png(url, 8000).await?;
    Some((Some(json!({ "dataUrl": format!("data:image/png;base64,{}", b64().encode(&bytes)), "slim": skin["metadata"]["model"] == "slim" })), true))
}

async fn official_steve() -> Option<Value> {
    if let Some(s) = skin_from_profile(STEVE_UUID).await.and_then(|r| r.0) { return Some(s); }
    let bytes = fetch_png(&format!("https://crafatar.com/skins/{STEVE_UUID}"), 8000).await?;
    Some(json!({ "dataUrl": format!("data:image/png;base64,{}", b64().encode(&bytes)), "slim": false }))
}

fn steve_file() -> PathBuf { store::user_dir().join("skin-cache").join("steve-v2.json") }

/// The default Steve skin, cached on disk forever, so it is available instantly after the first run.
pub async fn steve() -> Option<Value> {
    static STEVE: &[u8] = include_bytes!("../assets/steve.png");
    Some(json!({ "dataUrl": format!("data:image/png;base64,{}", b64().encode(STEVE)), "slim": false }))
}

fn refreshed() -> &'static Mutex<HashSet<String>> { static R: OnceLock<Mutex<HashSet<String>>> = OnceLock::new(); R.get_or_init(Default::default) }
/// "Refresh skin" / "Clear cache": forget what was fetched for this player so the next `fetch_skin` asks Mojang again.
/// With `wipe` the saved copy is deleted too (the face shows Steve until the new skin arrives).
pub fn forget_skin(kind: &str, uuid: &str, name: &str, wipe: bool) {
    let key = if kind == "offline" { format!("name:{}", name.trim().to_lowercase()) } else { format!("{kind}:{uuid}") };
    refreshed().lock().unwrap().remove(&key);
    if wipe {
        skin_cache().lock().unwrap().remove(&key);
        let _ = fs::remove_file(skin_file(&key));
    }
}
fn skin_file(key: &str) -> PathBuf { store::user_dir().join("skin-cache").join(format!("{}.json", hex::encode(<sha2::Sha256 as sha2::Digest>::digest(key.as_bytes())))) }

/// The skin from a Minecraft profile (api.minecraftservices.com), the same source the real launcher uses. Not rate limited.
pub async fn skin_from_mc_profile(p: &Value) -> Option<Value> {
    let list = p["skins"].as_array()?;
    let sk = list.iter().find(|s| s["state"] == "ACTIVE").or(list.first())?;
    let url = sk["url"].as_str()?;
    if !url.starts_with("http://textures.minecraft.net/") && !url.starts_with("https://textures.minecraft.net/") { return None; }
    let bytes = fetch_png(url, 8000).await?;
    Some(json!({ "dataUrl": format!("data:image/png;base64,{}", b64().encode(&bytes)), "slim": sk["variant"] == "SLIM" }))
}

pub fn store_skin(uuid: &str, skin: &Value) {
    let key = format!("msa:{uuid}");
    skin_cache().lock().unwrap().insert(key.clone(), Some(skin.clone()));
    let f = skin_file(&key);
    let _ = fs::create_dir_all(f.parent().unwrap());
    let _ = fs::write(&f, skin.to_string());
}

/// Fresh skin for a Microsoft account: signed-in profile first, then the public session server, then Crafatar.
async fn live_skin(uuid: &str) -> Option<Value> {
    if let Some(acc) = crate::auth::list().into_iter().find(|a| a.uuid == uuid && a.kind == "msa") {
        if let Ok(acc2) = crate::auth::refresh_account(acc).await {
            crate::auth::upsert(acc2.clone());
            if let Some(tok) = acc2.mc_token.as_deref() {
                if let Ok(res) = client().get("https://api.minecraftservices.com/minecraft/profile").bearer_auth(tok).timeout(Duration::from_secs(10)).send().await {
                    if let Ok(p) = res.json::<Value>().await { if let Some(s) = skin_from_mc_profile(&p).await { return Some(s); } }
                }
            }
        }
    }
    if let Some((Some(s), _)) = skin_from_profile(uuid).await { return Some(s); }
    let bytes = fetch_png(&format!("https://crafatar.com/skins/{uuid}"), 8000).await?;
    Some(json!({ "dataUrl": format!("data:image/png;base64,{}", b64().encode(&bytes)), "slim": false }))
}

/// Backup skin source by player name (Ashcon mirrors Mojang's profile and name history), used when Mojang's own lookup fails or is rate limited.
async fn ashcon_skin(name: &str) -> Option<Value> {
    let d: Value = http::get_json(&format!("https://api.ashcon.app/mojang/v2/user/{name}"), 6000).await.ok()?;
    let bytes = b64().decode(d["textures"]["skin"]["data"].as_str()?).ok()?;
    if bytes.len() < 24 || bytes[..8] != [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] { return None; }
    Some(json!({ "dataUrl": format!("data:image/png;base64,{}", b64().encode(&bytes)), "slim": d["textures"]["slim"].as_bool().unwrap_or(false) }))
}

/// A cracked (offline) account typing a premium player's name shows that player's skin: Mojang first, then the Ashcon mirror.
async fn name_skin(name: &str) -> Option<Value> {
    let p: Option<Value> = http::get_json(&format!("https://api.mojang.com/users/profiles/minecraft/{name}"), 6000).await.ok();
    if let Some(id) = p.as_ref().and_then(|p| p["id"].as_str()) {
        if let Some(s) = skin_from_profile(id).await.and_then(|r| r.0) { return Some(s); }
    }
    ashcon_skin(name).await
}

/// Returns IMMEDIATELY: the saved skin if we have one, otherwise Steve. Premium skins are refreshed in the background
/// (once per run, retried if nothing is saved yet) and pushed to the UI with a `skin:updated` event.
/// Offline (cracked) accounts always use Steve.
pub async fn fetch_skin(kind: &str, uuid: &str, _name: &str) -> Option<Value> {
    if kind == "offline" {
        let name = _name.trim().to_string();
        if name.is_empty() || !name.chars().all(|c| c.is_ascii_alphanumeric() || c == '_') { return steve().await; }
        let key = format!("name:{}", name.to_lowercase());
        let mut cached = skin_cache().lock().unwrap().get(&key).cloned().flatten();
        if cached.is_none() { cached = store::read_json::<Value>(&skin_file(&key)).filter(|d| d["dataUrl"].as_str().map(|s| s.starts_with("data:image/png;base64,")).unwrap_or(false)); }
        if !refreshed().lock().unwrap().contains(&key) || cached.is_none() {
            refreshed().lock().unwrap().insert(key.clone());
            let (n2, k2, old, uuid2) = (name.clone(), key.clone(), cached.clone(), uuid.to_string());
            tauri::async_runtime::spawn(async move {
                match name_skin(&n2).await {
                    Some(skin) => {
                        if old.as_ref().map(|o| o["dataUrl"] != skin["dataUrl"]).unwrap_or(true) {
                            skin_cache().lock().unwrap().insert(k2.clone(), Some(skin.clone()));
                            let f = skin_file(&k2);
                            let _ = fs::create_dir_all(f.parent().unwrap());
                            let _ = fs::write(&f, skin.to_string());
                            crate::servers::emit_pub("skin:updated", json!({ "uuid": uuid2, "skin": skin }));
                        }
                    }
                    None => { refreshed().lock().unwrap().remove(&k2); }   // name is not premium (or offline): keep Steve, try again later
                }
            });
        }
        return match cached { Some(c) => Some(c), None => steve().await };
    }
    let key = format!("{kind}:{uuid}");
    let mut cached = skin_cache().lock().unwrap().get(&key).cloned().flatten();
    if cached.is_none() {
        if let Some(d) = store::read_json::<Value>(&skin_file(&key)) {
            if d["dataUrl"].as_str().map(|s| s.starts_with("data:image/png;base64,")).unwrap_or(false) { skin_cache().lock().unwrap().insert(key.clone(), Some(d.clone())); cached = Some(d); }
        }
    }
    let done = refreshed().lock().unwrap().contains(&key);
    if !done || cached.is_none() {
        refreshed().lock().unwrap().insert(key.clone());
        let (uuid2, old) = (uuid.to_string(), cached.clone());
        tauri::async_runtime::spawn(async move {
            for attempt in 0..3u64 {
                if let Some(skin) = live_skin(&uuid2).await {
                    if old.as_ref().map(|o| o["dataUrl"] != skin["dataUrl"] || o["slim"] != skin["slim"]).unwrap_or(true) {
                        store_skin(&uuid2, &skin);
                        crate::servers::emit_pub("skin:updated", json!({ "uuid": uuid2, "skin": skin }));
                    }
                    return;
                }
                tokio::time::sleep(Duration::from_secs(3 + attempt * 4)).await;
            }
            refreshed().lock().unwrap().remove(&format!("msa:{uuid2}")); // allow another try next time
        });
    }
    match cached { Some(c) => Some(c), None => steve().await }
}
fn urlenc(s: &str) -> String { s.bytes().map(|b| if b.is_ascii_alphanumeric() || b"-_.~".contains(&b) { (b as char).to_string() } else { format!("%{b:02X}") }).collect() }

// ====================================================================== logs
/// Removes personal data before a log leaves the player's PC.
pub fn redact(text: &str, player: Option<&str>) -> String {
    let mut t = text.to_string();
    for (re, rep) in [
        (r"(?i)(--accessToken\s+)\S+", "${1}***"), (r"(?i)(--session\s+)\S+", "${1}***"),
        (r"(?i)(token:)[A-Za-z0-9._-]{12,}(:[\w-]+)?", "${1}***"), (r"(?i)(Bearer\s+)[A-Za-z0-9._-]{12,}", "${1}***"),
        (r"(?i)([A-Za-z]:\\Users\\)[^\\\r\n]+", "${1}<user>"), (r"(/Users/|/home/)[^/\s]+", "${1}<user>"),
        (r"[\w.+-]+@[\w-]+\.[\w.-]+", "<email>"),
    ] { t = Regex::new(re).unwrap().replace_all(&t, rep).to_string(); }
    let ip = Regex::new(r"\b(?:\d{1,3}\.){3}\d{1,3}\b").unwrap();
    t = ip.replace_all(&t, |c: &regex::Captures| {
        let s = &c[0];
        if s.starts_with("127.") || s.starts_with("0.0.0.0") || s.starts_with("10.") || s.starts_with("192.168.") { s.to_string() } else { "x.x.x.x".into() }
    }).to_string();
    if let Some(home) = dirs::home_dir().and_then(|h| h.file_name().map(|n| n.to_string_lossy().to_string())) { if home.len() > 2 { t = t.replace(&home, "<user>"); } }
    if let Some(p) = player { if p.len() > 2 { t = t.replace(p, "<player>"); } }
    t
}

/// Last `max` bytes of a file, starting on a line boundary.
pub fn tail_file(file: &Path, max: usize) -> String {
    let Ok(bytes) = fs::read(file) else { return String::new() };
    let start = bytes.len().saturating_sub(max);
    let text = String::from_utf8_lossy(&bytes[start..]).to_string();
    if start > 0 { text.split_once('\n').map(|x| x.1.to_string()).unwrap_or(text) } else { text }
}

/// Uploads to mclo.gs (the log-sharing site Minecraft modders use) and returns the link.
pub async fn upload_log(content: &str) -> Result<String, String> {
    let lines: Vec<&str> = content.lines().collect();
    let body = lines[lines.len().saturating_sub(20_000)..].join("\n");
    let res = client().post("https://api.mclo.gs/1/log").form(&[("content", body)]).timeout(Duration::from_secs(20)).send().await.map_err(|e| e.to_string())?;
    let status = res.status();
    let j: Value = res.json().await.unwrap_or(Value::Null);
    match (j["success"].as_bool(), j["url"].as_str()) {
        (Some(true), Some(u)) if status.is_success() => Ok(u.to_string()),
        _ => Err(j["error"].as_str().map(String::from).unwrap_or(format!("Upload failed ({}).", status.as_u16()))),
    }
}
