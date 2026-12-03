//! Looks inside the mod jars of a profile and switches off cheat clients.
//!
//! A jar is judged by what is in it, not by what it calls itself: renaming a cheat client does not hide its combat modules, its click-GUI,
//! its Java-agent manifest or its encrypted payload files. Every sign adds points; 60 points or more is a cheat client, 30 to 59 is only
//! reported. A switched-off jar is renamed to `<name>.jar.disabled` (the same "off" state the mod list already uses), so nothing is deleted.
//!
//! Honest limits: this runs in the launcher, so it only protects games started by this launcher, and a player who edits the launcher can
//! skip it. The client mod has to check the loaded mods again from inside the game before this means anything to a server.
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{collections::{HashMap, HashSet}, fs, io::Read, path::{Path, PathBuf}, sync::{Mutex, OnceLock}, time::SystemTime};
use tauri::{AppHandle, Emitter};

/// Mod ids of well-known cheat clients (matched exactly, lower case).
const IDS: &[&str] = &["wurst", "meteor-client", "bleachhack", "liquidbounce", "aristois", "thunderhack", "rusherhack"];
/// Class folders of well-known cheat clients. A jar that contains one of these is a copy of that client, whatever it is called.
const PACKAGES: &[&str] = &["net/wurstclient/", "meteordevelopment/meteorclient/", "net/ccbluex/liquidbounce/", "org/bleachhack/"];
/// Module names that only combat cheats have. Matched against the class file names (without inner classes).
const TOKENS: &[&str] = &[
    "killaura", "triggerbot", "aimassist", "aimbot", "autocrystal", "crystalaura", "autototem", "criticals", "antiknockback", "shieldbreaker",
    "autoclicker", "scaffold", "nofall", "bowaimbot", "tpaura", "autoarmor", "autopot", "backtrack",
];
const CHEAT_AT: u32 = 60;
const WARN_AT: u32 = 30;

#[derive(Clone, Debug)]
pub struct Finding { pub file: String, pub title: String, pub score: u32, pub cheat: bool, pub reasons: Vec<String> }

impl Finding {
    fn json(&self, disabled: bool) -> Value { json!({ "file": self.file, "title": self.title, "score": self.score, "level": if self.cheat { "cheat" } else { "suspicious" }, "reasons": self.reasons, "disabled": disabled }) }
}

/// Extra entries a maintainer can add without a new launcher: `<config>/pvprac-launcher/blocklist.json` = { "ids": [], "packages": [], "sha256": [] }.
#[derive(Default)]
struct Extra { ids: HashSet<String>, packages: Vec<String>, sha: HashSet<String>, allow: HashSet<String> }
fn extra() -> Extra {
    let mut e = Extra::default();
    if let Some(v) = crate::store::read_json::<Value>(&crate::store::user_dir().join("blocklist.json")) {
        let list = |k: &str| v[k].as_array().map(|a| a.iter().filter_map(|x| x.as_str()).map(|s| s.trim().to_lowercase()).filter(|s| !s.is_empty()).collect::<Vec<_>>()).unwrap_or_default();
        e.ids = list("ids").into_iter().collect();
        e.packages = list("packages").into_iter().map(|p| if p.ends_with('/') { p } else { format!("{p}/") }).collect();
        e.sha = list("sha256").into_iter().collect();
        e.allow = list("allow").into_iter().collect();   // sha256 of jars that are fine even though they look suspicious
    }
    e
}

fn entropy(b: &[u8]) -> f64 {
    if b.is_empty() { return 0.0; }
    let mut c = [0u32; 256];
    for &x in b { c[x as usize] += 1; }
    let n = b.len() as f64;
    c.iter().filter(|&&v| v > 0).map(|&v| { let p = v as f64 / n; -p * p.log2() }).sum()
}

fn read_entry(z: &mut zip::ZipArchive<fs::File>, name: &str, max: u64) -> Option<Vec<u8>> {
    let f = z.by_name(name).ok()?;
    let mut buf = Vec::new();
    f.take(max).read_to_end(&mut buf).ok()?;
    Some(buf)
}

/// Judges one jar. `None` when it cannot be read as a zip (the game will refuse it by itself).
pub fn scan_jar(path: &Path) -> Option<Finding> {
    let file = path.file_name()?.to_string_lossy().to_string();
    let ex = extra();
    if !ex.allow.is_empty() { if let Ok(bytes) = fs::read(path) { if ex.allow.contains(&format!("{:x}", Sha256::digest(&bytes))) { return None; } } }
    let mut z = zip::ZipArchive::new(fs::File::open(path).ok()?).ok()?;
    let mut score = 0u32;
    let mut why: Vec<String> = Vec::new();
    let mut add = |pts: u32, text: String| { score += pts; why.push(text); };

    // (name, size) of every entry once, so nothing below has to walk the archive again.
    let mut entries: Vec<(String, u64)> = Vec::new();
    for i in 0..z.len() { if let Ok(f) = z.by_index(i) { entries.push((f.name().to_string(), f.size())); } }

    let fm: Value = read_entry(&mut z, "fabric.mod.json", 256 * 1024).and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or(Value::Null);
    let id = fm["id"].as_str().unwrap_or("").to_lowercase();
    let title = fm["name"].as_str().filter(|n| !n.trim().is_empty()).map(|n| n.to_string()).unwrap_or_else(|| file.trim_end_matches(".jar").to_string());

    if !id.is_empty() && (IDS.contains(&id.as_str()) || ex.ids.contains(&id)) { add(100, format!("It is the cheat client \"{title}\".")); }
    let lower: Vec<String> = entries.iter().map(|(n, _)| n.to_lowercase()).collect();
    if lower.iter().any(|n| PACKAGES.iter().any(|p| n.starts_with(p)) || ex.packages.iter().any(|p| n.starts_with(p.as_str()))) {
        add(100, "It contains the code of a known cheat client.".into());
    }
    if !ex.sha.is_empty() {
        if let Ok(bytes) = fs::read(path) { if ex.sha.contains(&format!("{:x}", Sha256::digest(&bytes))) { add(100, "This exact file is on the cheat list.".into()); } }
    }

    // A Java agent can change the game from the outside. Normal mods never ship one.
    if let Some(mf) = read_entry(&mut z, "META-INF/MANIFEST.MF", 64 * 1024) {
        let mf = String::from_utf8_lossy(&mf).to_lowercase();
        if mf.lines().any(|l| l.starts_with("premain-class:") || l.starts_with("agent-class:") || l.starts_with("launcher-agent-class:")) {
            add(45, "It starts as a Java agent, which can rewrite the game from outside.".into());
        }
    }

    // Combat-cheat module names.
    let classes: Vec<&str> = entries.iter().map(|(n, _)| n.as_str()).filter(|n| n.ends_with(".class")).collect();
    let bases: Vec<String> = classes.iter().filter_map(|n| n.rsplit('/').next()).filter(|b| !b.contains('$')).map(|b| b.trim_end_matches(".class").to_lowercase()).collect();
    let toks: Vec<&str> = TOKENS.iter().copied().filter(|t| bases.iter().any(|b| b.contains(t))).collect();
    if toks.len() >= 3 { add(60, format!("It contains combat cheat modules ({}).", toks.iter().take(5).copied().collect::<Vec<_>>().join(", "))); }
    else if toks.len() == 2 { add(40, format!("It contains combat cheat modules ({}).", toks.join(", "))); }
    if bases.iter().any(|b| b == "clickgui") { add(if toks.is_empty() { 10 } else { 20 }, "It has a cheat-client menu (ClickGUI).".into()); }
    if bases.iter().any(|b| matches!(b.as_str(), "modmanager" | "modulemanager" | "hacklist" | "hackmanager")) { add(10, "It has a module manager like a cheat client.".into()); }
    if fm["custom"]["modmenu"]["hidden"].as_bool() == Some(true) { add(15, "It hides itself from the mod list.".into()); }

    // A loader/dropper: big files with random-looking bytes and class names like "a", "b", "c".
    let mut blobs = 0u32;
    let cand: Vec<String> = entries.iter().filter(|(n, s)| *s >= 50_000 && !n.ends_with('/') && !n.ends_with(".class")
        && !HashSet::from(["png", "jpg", "jpeg", "ogg", "json", "ttf", "otf", "txt", "lang", "mcmeta", "jar", "zip", "toml", "bin", "nbt", "dat"]).contains(n.rsplit('.').next().unwrap_or("").to_lowercase().as_str())).map(|(n, _)| n.clone()).collect();
    for n in cand {
        if let Some(head) = read_entry(&mut z, &n, 65536) {
            if head.starts_with(b"PK") || head.starts_with(b"\x89PNG") || head.starts_with(b"OggS") { continue; }
            if entropy(&head) >= 7.9 { blobs += 1; }
        }
    }
    if blobs >= 2 { add(35, format!("It carries {blobs} scrambled files that look like a hidden payload.")); }
    let short = bases.iter().filter(|b| b.len() <= 2).count();
    if bases.len() >= 5 && short * 10 >= bases.len() * 6 { add(20, "Its classes are named a, b, c ... to hide what they do.".into()); }

    Some(Finding { file, title, score, cheat: score >= CHEAT_AT, reasons: why }).filter(|f| f.score >= WARN_AT)
}

type Key = (u64, Option<SystemTime>);
fn cache() -> &'static Mutex<HashMap<PathBuf, (Key, Option<Finding>)>> { static C: OnceLock<Mutex<HashMap<PathBuf, (Key, Option<Finding>)>>> = OnceLock::new(); C.get_or_init(Default::default) }

/// `scan_jar`, remembered per file until its size or time changes (a launch scans the whole folder, and most jars never change).
fn scan_cached(path: &Path) -> Option<Finding> {
    let key: Key = fs::metadata(path).ok().map(|m| (m.len(), m.modified().ok()))?;
    if let Some((k, f)) = cache().lock().unwrap().get(path) { if *k == key { return f.clone(); } }
    let f = scan_jar(path);
    cache().lock().unwrap().insert(path.to_path_buf(), (key, f.clone()));
    f
}

/// Scans the enabled jars in `<instance>/mods`, switches cheat clients off and tells the window. Returns what it found.
/// Safe to call often: unchanged files cost nothing.
pub fn enforce(app: &AppHandle, profile_id: &str, inst: &Path) -> Vec<Finding> {
    let dir = inst.join("mods");
    let Ok(rd) = fs::read_dir(&dir) else { return vec![] };
    let mut found: Vec<(Finding, bool)> = Vec::new();
    for e in rd.flatten() {
        let name = e.file_name().to_string_lossy().to_string();
        if !name.to_lowercase().ends_with(".jar") { continue; }
        let Some(f) = scan_cached(&e.path()) else { continue };
        let mut off = false;
        if f.cheat {
            let to = dir.join(format!("{name}.disabled"));
            let _ = fs::remove_file(&to);
            off = fs::rename(e.path(), &to).is_ok();
            crate::log(&format!("cheat client switched off: {name} (score {}): {}", f.score, f.reasons.join(" | ")));
        }
        found.push((f, off));
    }
    if !found.is_empty() {
        let _ = app.emit("mods:blocked", json!({ "profileId": profile_id, "items": found.iter().map(|(f, off)| f.json(*off)).collect::<Vec<_>>() }));
    }
    found.into_iter().map(|(f, _)| f).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    fn jar(name: &str, files: &[(&str, &[u8])]) -> PathBuf {
        let p = std::env::temp_dir().join(format!("pvprac-modscan-{}-{name}", std::process::id()));
        let mut w = zip::ZipWriter::new(fs::File::create(&p).unwrap());
        for (n, b) in files { w.start_file(*n, zip::write::SimpleFileOptions::default()).unwrap(); w.write_all(b).unwrap(); }
        w.finish().unwrap();
        p
    }

    #[test]
    fn renamed_cheat_client_is_found_by_its_modules() {
        let p = jar("a.jar", &[("fabric.mod.json", br#"{"id":"cute-mod","name":"Cute"}"#), ("x/KillAura.class", b"x"), ("x/TriggerBot.class", b"x"), ("x/ClickGui.class", b"x")]);
        assert!(scan_jar(&p).unwrap().cheat);
    }
    #[test]
    fn ordinary_mod_is_left_alone() {
        let p = jar("b.jar", &[("fabric.mod.json", br#"{"id":"appleskin","name":"AppleSkin"}"#), ("org/appleskin/HUD.class", b"x"), ("org/appleskin/Reach.class", b"x")]);
        assert!(scan_jar(&p).is_none());
    }
    #[test]
    fn java_agent_dropper_is_found() {
        let junk: Vec<u8> = (0..70_000u32).map(|i| (i.wrapping_mul(2654435761) >> 13) as u8).collect();
        let p = jar("c.jar", &[("META-INF/MANIFEST.MF", b"Premain-Class: a.b\n"), ("p/a", &junk), ("p/b", &junk)]);
        assert!(scan_jar(&p).unwrap().cheat);
    }
}
