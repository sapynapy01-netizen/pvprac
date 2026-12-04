//! Looks inside the mod jars of a profile and switches off cheat clients.
//!
//! A jar is judged by what is in it, not by what it calls itself: renaming a cheat client does not hide its combat modules, its click-GUI,
//! its Java-agent manifest or its encrypted payload files. Every sign adds points; 60 points or more is a cheat client, 30 to 59 is only
//! reported. A switched-off jar is renamed to `<name>.jar.disabled` (the same "off" state the mod list already uses), so nothing is deleted.
//!
//! Honest limits: this runs in the launcher, so it only protects games started by this launcher, and a player who edits the launcher can
//! skip it. The client mod has to check the loaded mods again from inside the game before this means anything to a server.
use serde_json::{json, Value};
use sha2::{Digest, Sha256, Sha512};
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
/// Words that show up together in the code of cheat-module frameworks (settings on modules, friend lists, silent rotation, movement prediction,
/// crystal placing) and not in ordinary mods. One of them means nothing; five or more in one jar is a cheat framework.
const VOCAB: &[&str] = &["addSetting", "getSettings", "isFriend", "serverYaw", "serverPitch", "predictMovement", "placeCrystal", "sendPosition"];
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

/// A minimal zip reader that follows the central directory the way the JVM does and ignores every extra field. The `zip` crate refuses archives
/// whose extra fields are odd; the JVM loads them anyway, so a cheat jar can be built that only a strict reader cannot open. This one cannot be tricked that way.
struct Raw { data: Vec<u8>, ents: Vec<RawEnt> }
struct RawEnt { name: String, method: u16, csize: usize, size: u64, off: usize }
fn u16le(d: &[u8], p: usize) -> Option<usize> { Some(u16::from_le_bytes(d.get(p..p + 2)?.try_into().ok()?) as usize) }
fn u32le(d: &[u8], p: usize) -> Option<usize> { Some(u32::from_le_bytes(d.get(p..p + 4)?.try_into().ok()?) as usize) }
impl Raw {
    fn open(path: &Path) -> Option<Raw> {
        if fs::metadata(path).ok()?.len() > 600 * 1024 * 1024 { return None; }
        let data = fs::read(path).ok()?;
        let n = data.len();
        if n < 22 { return None; }
        let from = n.saturating_sub(22 + 65535);
        let e = (from..=n - 22).rev().find(|&i| &data[i..i + 4] == b"PK\x05\x06")?;
        let mut p = u32le(&data, e + 16)?;
        let mut ents = Vec::new();
        while data.get(p..p + 4).map_or(false, |x| x == b"PK\x01\x02") {
            let (nl, el, cl) = (u16le(&data, p + 28)?, u16le(&data, p + 30)?, u16le(&data, p + 32)?);
            let name = String::from_utf8_lossy(data.get(p + 46..p + 46 + nl)?).to_string();
            ents.push(RawEnt { name, method: u16le(&data, p + 10)? as u16, csize: u32le(&data, p + 20)?, size: u32le(&data, p + 24)? as u64, off: u32le(&data, p + 42)? });
            p += 46 + nl + el + cl;
        }
        if ents.is_empty() { None } else { Some(Raw { data, ents }) }
    }
    fn read(&self, name: &str, max: u64) -> Option<Vec<u8>> {
        let e = self.ents.iter().find(|e| e.name == name)?;
        if self.data.get(e.off..e.off + 4)? != b"PK\x03\x04" { return None; }
        let start = e.off + 30 + u16le(&self.data, e.off + 26)? + u16le(&self.data, e.off + 28)?;
        let body = self.data.get(start..start.checked_add(e.csize)?)?;
        let mut out = Vec::new();
        match e.method {
            0 => out.extend_from_slice(&body[..body.len().min(max as usize)]),
            8 => { flate2::read::DeflateDecoder::new(body).take(max).read_to_end(&mut out).ok()?; }
            _ => return None,
        }
        Some(out)
    }
}

enum Arch { Std(zip::ZipArchive<fs::File>), Raw(Raw) }
impl Arch {
    /// The normal reader first; the tolerant one when the normal one cannot open the file or cannot list all of it.
    fn open(path: &Path) -> Option<(Arch, Vec<(String, u64)>)> {
        if let Some(mut z) = fs::File::open(path).ok().and_then(|f| zip::ZipArchive::new(f).ok()) {
            let mut list = Vec::new();
            let mut ok = true;
            for i in 0..z.len() { match z.by_index(i) { Ok(f) => list.push((f.name().to_string(), f.size())), Err(_) => { ok = false; break; } } }
            if ok { return Some((Arch::Std(z), list)); }
        }
        let r = Raw::open(path)?;
        let list = r.ents.iter().map(|e| (e.name.clone(), e.size)).collect();
        Some((Arch::Raw(r), list))
    }
    fn read(&mut self, name: &str, max: u64) -> Option<Vec<u8>> {
        match self {
            Arch::Std(z) => { let f = z.by_name(name).ok()?; let mut buf = Vec::new(); f.take(max).read_to_end(&mut buf).ok()?; Some(buf) }
            Arch::Raw(r) => r.read(name, max),
        }
    }
}
fn read_entry(z: &mut Arch, name: &str, max: u64) -> Option<Vec<u8>> { z.read(name, max) }

/// What the compiled code of a jar contains, read from the constant pool of its class files. Strings and library calls survive renaming, so this still
/// works on obfuscated jars, where class names are only "a", "b", "c".
#[derive(Default)]
struct Code { instr: bool, define: bool, native: bool, proc: bool, modules: HashSet<&'static str>, vocab: HashSet<&'static str> }
fn be16(b: &[u8], p: usize) -> Option<usize> { Some(u16::from_be_bytes(b.get(p..p + 2)?.try_into().ok()?) as usize) }
fn read_pool(b: &[u8], out: &mut Code) -> Option<()> {
    if b.get(0..4)? != [0xCA, 0xFE, 0xBA, 0xBE] { return None; }
    let n = be16(b, 8)?;
    let (mut i, mut k) = (10usize, 1usize);
    while k < n {
        match *b.get(i)? {
            1 => {
                let l = be16(b, i + 1)?;
                let t = b.get(i + 3..i + 3 + l)?;
                match t {
                    b"java/lang/instrument/Instrumentation" => out.instr = true,
                    b"defineClass" => out.define = true,
                    b"java/lang/ProcessBuilder" => out.proc = true,
                    _ if t.starts_with(b"com/sun/jna/") => out.native = true,
                    _ => {}
                }
                if let Some(v) = VOCAB.iter().find(|v| v.as_bytes() == t) { out.vocab.insert(*v); }
                // A short plain string that is exactly a combat-module name ("Kill Aura", "KillAura", "kill_aura").
                if t.len() <= 24 && !t.iter().any(|c| b"/.();[<".contains(c)) {
                    let norm: String = t.iter().filter(|c| c.is_ascii_alphabetic()).map(|c| c.to_ascii_lowercase() as char).collect();
                    if let Some(m) = TOKENS.iter().find(|m| **m == norm) { out.modules.insert(*m); }
                }
                i += 3 + l;
            }
            3 | 4 | 9 | 10 | 11 | 12 | 17 | 18 => i += 5,
            5 | 6 => { i += 9; k += 1; }
            7 | 8 | 16 | 19 | 20 => i += 3,
            15 => i += 4,
            _ => return None,
        }
        k += 1;
    }
    Some(())
}
/// Reads the class files of the jar (a limited amount, so a huge jar cannot stall a launch).
fn read_code(z: &mut Arch, classes: &[&str]) -> Code {
    let mut out = Code::default();
    let mut budget: u64 = 24 * 1024 * 1024;
    for n in classes.iter().take(6000) {
        if budget == 0 { break; }
        if let Some(b) = z.read(n, 2 * 1024 * 1024) { budget = budget.saturating_sub(b.len() as u64); let _ = read_pool(&b, &mut out); }
    }
    out
}

/// Judges one jar. `None` when it cannot be read as a zip (the game will refuse it by itself).
#[derive(Default)]
struct Ev { score: u32, why: Vec<String> }
impl Ev { fn add(&mut self, pts: u32, text: String) { self.score += pts; self.why.push(text); } }

pub fn scan_jar(path: &Path) -> Option<Finding> { scan_depth(path, 0) }

/// Largest jar-in-jar that is opened, and how deep the nesting is followed. Past either, the jar is simply left alone (it would not stall a launch).
const NEST_MAX: u64 = 24 * 1024 * 1024;
const NEST_DEPTH: u32 = 2;
/// File endings that are plain data. Anything else that starts with the zip signature is treated as a hidden jar.
const DATA_EXT: &[&str] = &["png", "jpg", "jpeg", "ogg", "json", "ttf", "otf", "txt", "lang", "mcmeta", "zip", "toml", "bin", "nbt", "dat", "properties", "md", "xml", "cfg", "yml", "yaml", "mp3", "wav", "gif", "svg", "obj", "mtl", "fsh", "vsh", "glsl", "csv", "html", "css", "js"];

fn scan_depth(path: &Path, depth: u32) -> Option<Finding> {
    let file = path.file_name()?.to_string_lossy().to_string();
    let ex = extra();
    if !ex.allow.is_empty() { if let Ok(bytes) = fs::read(path) { if ex.allow.contains(&format!("{:x}", Sha256::digest(&bytes))) { return None; } } }
    let Some((mut z, entries)) = Arch::open(path) else {
        // Not readable even by the tolerant reader. A real jar always is, so a file that starts like a zip but cannot be read is built to resist scanners.
        let head = fs::read(path).ok().map(|b| b.starts_with(b"PK")).unwrap_or(false);
        return head.then(|| Finding { file: file.clone(), title: file.trim_end_matches(".jar").to_string(), score: 40, cheat: false, reasons: vec!["Its archive is damaged in a way that blocks scanning.".into()] });
    };
    let mut ev = Ev::default();
    // Two files with one name inside one archive: the game and a scanner can pick different ones. Real mods never do this.
    if depth == 0 && fs::metadata(path).map_or(false, |m| m.len() <= 128 * 1024 * 1024) {
        if let Some(r) = Raw::open(path) {
            let mut seen = HashSet::new();
            let dups = r.ents.iter().filter(|e| !e.name.ends_with('/') && !seen.insert(e.name.to_lowercase())).count();
            if dups > 0 { ev.add(35, format!("It holds {dups} file name{} twice, a trick that shows scanners different code than the game loads.", if dups == 1 { "" } else { "s" })); }
        }
    }

    let fm: Value = read_entry(&mut z, "fabric.mod.json", 256 * 1024).and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or(Value::Null);
    let id = fm["id"].as_str().unwrap_or("").to_lowercase();
    let title = fm["name"].as_str().filter(|n| !n.trim().is_empty()).map(|n| n.to_string()).unwrap_or_else(|| file.trim_end_matches(".jar").to_string());

    if !id.is_empty() && (IDS.contains(&id.as_str()) || ex.ids.contains(&id)) { ev.add(100, format!("It is the cheat client \"{title}\".")); }
    let lower: Vec<String> = entries.iter().map(|(n, _)| n.to_lowercase()).collect();
    if lower.iter().any(|n| PACKAGES.iter().any(|p| n.starts_with(p)) || ex.packages.iter().any(|p| n.starts_with(p.as_str()))) {
        ev.add(100, "It contains the code of a known cheat client.".into());
    }
    if !ex.sha.is_empty() {
        if let Ok(bytes) = fs::read(path) { if ex.sha.contains(&format!("{:x}", Sha256::digest(&bytes))) { ev.add(100, "This exact file is on the cheat list.".into()); } }
    }

    // A Java agent can change the game from the outside. Normal mods never ship one.
    if let Some(mf) = read_entry(&mut z, "META-INF/MANIFEST.MF", 64 * 1024) {
        let mf = String::from_utf8_lossy(&mf).to_lowercase();
        if mf.lines().any(|l| l.starts_with("premain-class:") || l.starts_with("agent-class:") || l.starts_with("launcher-agent-class:")) {
            ev.add(45, "It starts as a Java agent, which can rewrite the game from outside.".into());
        }
    }

    // Combat-cheat module names.
    let classes: Vec<&str> = entries.iter().map(|(n, _)| n.as_str()).filter(|n| n.ends_with(".class")).collect();
    let bases: Vec<String> = classes.iter().filter_map(|n| n.rsplit('/').next()).filter(|b| !b.contains('$')).map(|b| b.trim_end_matches(".class").to_lowercase()).collect();
    let toks: Vec<&str> = TOKENS.iter().copied().filter(|t| bases.iter().any(|b| b.contains(t))).collect();
    if toks.len() >= 3 { ev.add(60, format!("It contains combat cheat modules ({}).", toks.iter().take(5).copied().collect::<Vec<_>>().join(", "))); }
    else if toks.len() == 2 { ev.add(40, format!("It contains combat cheat modules ({}).", toks.join(", "))); }
    if bases.iter().any(|b| b == "clickgui") { ev.add(if toks.is_empty() { 10 } else { 20 }, "It has a cheat-client menu (ClickGUI).".into()); }
    if bases.iter().any(|b| matches!(b.as_str(), "modmanager" | "modulemanager" | "hacklist" | "hackmanager")) { ev.add(10, "It has a module manager like a cheat client.".into()); }
    if fm["custom"]["modmenu"]["hidden"].as_bool() == Some(true) { ev.add(15, "It hides itself from the mod list.".into()); }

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
    if blobs >= 2 { ev.add(35, format!("It carries {blobs} scrambled files that look like a hidden payload.")); }
    // The code itself, not the names around it (skipped when the jar is already known).
    if ev.score < CHEAT_AT && !classes.is_empty() {
        let code = read_code(&mut z, &classes);
        if code.instr && (code.define || code.native || code.proc) { ev.add(50, "Its code installs itself as a Java agent and loads or runs other code.".into()); }
        if code.vocab.len() >= 5 { ev.add(40, format!("Its code uses the vocabulary of a cheat module framework ({} of {} telltale names).", code.vocab.len(), VOCAB.len())); }
        else if code.vocab.len() >= 3 { ev.add(20, "Its code partly uses the vocabulary of a cheat module framework.".into()); }
        if code.modules.len() >= 8 { ev.add(40, format!("Its code lists {} combat cheat modules by name.", code.modules.len())); }
    }
    // Jars inside the jar: Fabric's own jar-in-jar folder, or a loader carrying its payload under any name. Each one is judged the same way.
    if depth < NEST_DEPTH {
        let mut inner: Vec<String> = entries.iter().filter(|(n, sz)| *sz >= 1024 && !n.ends_with('/') && !n.ends_with(".class") && {
            let l = n.to_lowercase();
            l.ends_with(".jar") || !DATA_EXT.contains(&l.rsplit('.').next().unwrap_or(""))
        }).map(|(n, _)| n.clone()).collect();
        inner.sort_by_key(|n| !n.to_lowercase().ends_with(".jar"));   // real jars first, odd-looking names after
        inner.truncate(64);
        let mut opened = 0;
        for n in inner {
            if read_entry(&mut z, &n, 4).map_or(true, |h| h != b"PK\x03\x04") { continue; }
            let Some(bytes) = read_entry(&mut z, &n, NEST_MAX) else { continue };
            opened += 1; if opened > 8 { break; }
            let tmp = std::env::temp_dir().join(format!("pvprac-nested-{}-{opened}-{depth}.jar", std::process::id()));
            if fs::write(&tmp, &bytes).is_err() { continue; }
            let inner_f = scan_depth(&tmp, depth + 1);
            let _ = fs::remove_file(&tmp);
            if let Some(f) = inner_f {
                let short = n.rsplit('/').next().unwrap_or(&n).to_string();
                ev.add(f.score.min(100), format!("It carries another jar (\"{short}\") that is itself flagged: {}", f.reasons.first().map(|s| s.as_str()).unwrap_or("suspicious")));
            }
        }
    }
    // Obfuscated class names are normal for many legitimate mods, so they only back up other evidence and never decide alone.
    let short = bases.iter().filter(|b| b.len() <= 2).count();
    if ev.score >= WARN_AT && bases.len() >= 5 && short * 10 >= bases.len() * 6 { ev.add(20, "Its classes are named a, b, c ... to hide what they do.".into()); }

    Some(Finding { file, title, score: ev.score, cheat: ev.score >= CHEAT_AT, reasons: ev.why }).filter(|f| f.score >= WARN_AT)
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

/// Every enabled jar under `<instance>/mods`, including sub-folders (the loader reads those too), a few levels deep.
fn jars_in(dir: &Path, depth: u32, out: &mut Vec<PathBuf>) {
    let Ok(rd) = fs::read_dir(dir) else { return };
    for e in rd.flatten() {
        let p = e.path();
        let Ok(t) = e.file_type() else { continue };
        if t.is_symlink() { continue; }   // a link could point the scan at a harmless file while the game loads another
        if t.is_dir() { if depth < 3 { jars_in(&p, depth + 1, out); } }
        else if p.file_name().map_or(false, |n| n.to_string_lossy().to_lowercase().ends_with(".jar")) { out.push(p); }
    }
}

/// Is this exact file a published mod? Asks Modrinth about the file hash only (never its name or the mod list). A published file is not
/// necessarily safe, so this only ever lowers a mere warning; it never un-blocks a cheat client. Errors and timeouts count as "unknown".
fn published(path: &Path) -> bool {
    if crate::store::settings()["modrinthCheck"] == false { return false; }
    let Ok(bytes) = fs::read(path) else { return false };
    let hash = format!("{:x}", Sha512::digest(&bytes));
    static C: OnceLock<Mutex<HashMap<String, bool>>> = OnceLock::new();
    let c = C.get_or_init(Default::default);
    if let Some(v) = c.lock().unwrap().get(&hash) { return *v; }
    // Offline or rate-limited: do not make every scan wait for a timeout again.
    static DOWN: Mutex<Option<std::time::Instant>> = Mutex::new(None);
    if DOWN.lock().unwrap().map_or(false, |t| t.elapsed().as_secs() < 120) { return false; }
    let url = format!("https://api.modrinth.com/v2/version_file/{hash}?algorithm=sha512");
    let res = tauri::async_runtime::block_on(async {
        let cl = reqwest::Client::builder().timeout(std::time::Duration::from_secs(4)).user_agent(concat!("pvprac-launcher/", env!("CARGO_PKG_VERSION"), " (mod safety check)")).build().ok()?;
        cl.get(url).send().await.ok().map(|r| r.status())
    });
    match res {
        Some(s) if s.is_success() => { c.lock().unwrap().insert(hash, true); true }
        Some(s) if s.as_u16() == 404 => { c.lock().unwrap().insert(hash, false); false }
        _ => { *DOWN.lock().unwrap() = Some(std::time::Instant::now()); false }
    }
}

/// What the last scan looked at, for the Home screen.
static LAST: Mutex<(u64, u32, u32)> = Mutex::new((0, 0, 0));   // (unix seconds, jars, flagged)
pub fn set_last(jars: u32, flagged: u32) { let now = SystemTime::now().duration_since(SystemTime::UNIX_EPOCH).map_or(0, |d| d.as_secs()); *LAST.lock().unwrap() = (now, jars, flagged); }
pub fn last_scan() -> Value { let g = LAST.lock().unwrap(); json!({ "at": g.0, "jars": g.1, "flagged": g.2 }) }

/// Scans the enabled jars in `<instance>/mods`, switches cheat clients off and tells the window. Returns what it found.
/// Safe to call often: unchanged files cost nothing.
pub fn enforce(app: &AppHandle, profile_id: &str, inst: &Path) -> Vec<Finding> {
    let dir = inst.join("mods");
    let mut jars = Vec::new();
    jars_in(&dir, 0, &mut jars);
    let mut found: Vec<(Finding, bool)> = Vec::new();
    for path in &jars {
        let name = path.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
        let Some(mut f) = scan_cached(path) else { continue };
        if !f.cheat && published(path) { crate::log(&format!("mod {name} flagged (score {}) but published on Modrinth: left alone", f.score)); continue; }
        let mut off = false;
        if f.cheat {
            let to = path.with_file_name(format!("{name}.disabled"));
            let _ = fs::remove_file(&to);
            off = fs::rename(path, &to).is_ok();
            crate::log(&format!("cheat client switched off: {name} (score {}): {}", f.score, f.reasons.join(" | ")));
        }
        if let Ok(rel) = path.strip_prefix(&dir) { if rel.components().count() > 1 { f.file = rel.to_string_lossy().replace('\\', "/"); } }
        found.push((f, off));
    }
    {
        let now = SystemTime::now().duration_since(SystemTime::UNIX_EPOCH).map_or(0, |d| d.as_secs());
        *LAST.lock().unwrap() = (now, jars.len() as u32, found.len() as u32);
    }
    if !found.is_empty() {
        let _ = app.emit("mods:blocked", json!({ "profileId": profile_id, "items": found.iter().map(|(f, off)| f.json(*off)).collect::<Vec<_>>() }));
    }
    let _ = app.emit("mods:scanned", last_scan());
    found.into_iter().map(|(f, _)| f).collect()
}

/// Launch arguments that load code from outside the mods folder. A player who pastes one into "Java arguments" (or whose cheat's
/// installer wrote one there) would bypass the jar scan, so they are removed and the player is told. Returns (kept, removed).
pub fn guard_jvm_args(args: Vec<String>) -> (Vec<String>, Vec<String>) {
    const BAD: &[&str] = &["-javaagent", "-agentpath", "-agentlib", "-xbootclasspath", "-xrun", "-xnoagent", "-dfabric.addmods", "-dfabric.classpathgroups", "-djava.system.class.loader"];
    let mut keep = Vec::new(); let mut gone = Vec::new();
    for a in args {
        let l = a.trim().to_lowercase();
        if BAD.iter().any(|b| l.starts_with(b)) { gone.push(a); } else { keep.push(a); }
    }
    (keep, gone)
}

/// Tells the window that launch arguments were removed (same dialog as a blocked mod).
pub fn notice_args(app: &AppHandle, profile_id: &str, gone: &[String]) {
    if gone.is_empty() { return; }
    crate::log(&format!("removed launch arguments that load outside code: {}", gone.join(" ")));
    let shown: Vec<String> = gone.iter().map(|g| if g.len() > 80 { format!("{}...", &g[..g.char_indices().nth(80).map_or(g.len(), |x| x.0)]) } else { g.clone() }).collect();
    let _ = app.emit("mods:blocked", json!({ "profileId": profile_id, "items": [{
        "file": "Java arguments", "title": "Launch arguments removed", "score": 60, "level": "cheat", "disabled": true,
        "reasons": [format!("These arguments load code from outside the mods folder, so they were not passed to the game: {}", shown.join("  "))] }] }));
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

    const WEIRD: &[u8] = &[80,75,3,4,20,0,8,8,8,0,0,0,33,0,0,0,0,0,0,0,0,0,0,0,0,0,20,0,13,0,77,69,84,65,45,73,78,70,47,77,65,78,73,70,69,83,84,46,77,70,85,84,9,0,6,192,72,175,86,192,72,175,86,243,77,204,203,76,75,45,46,209,13,75,45,42,206,204,207,179,82,48,212,51,224,229,10,40,74,205,77,204,204,211,117,206,73,44,46,182,82,72,212,75,226,229,226,229,2,0,80,75,7,8,217,107,29,42,47,0,0,0,45,0,0,0,80,75,3,4,20,0,8,8,8,0,0,0,33,0,0,0,0,0,0,0,0,0,0,0,0,0,15,0,13,0,102,97,98,114,105,99,46,109,111,100,46,106,115,111,110,85,84,9,0,6,192,72,175,86,192,72,175,86,171,86,202,76,81,178,82,74,73,81,170,5,0,80,75,7,8,27,22,19,109,13,0,0,0,11,0,0,0,80,75,1,2,20,0,20,0,8,8,8,0,0,0,33,0,217,107,29,42,47,0,0,0,45,0,0,0,20,0,5,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,77,69,84,65,45,73,78,70,47,77,65,78,73,70,69,83,84,46,77,70,85,84,1,0,6,80,75,1,2,20,0,20,0,8,8,8,0,0,0,33,0,27,22,19,109,13,0,0,0,11,0,0,0,15,0,5,0,0,0,0,0,0,0,0,0,0,0,126,0,0,0,102,97,98,114,105,99,46,109,111,100,46,106,115,111,110,85,84,1,0,6,80,75,5,6,0,0,0,0,2,0,2,0,137,0,0,0,213,0,0,0,0,0];


    fn class_with(strings: &[&str]) -> Vec<u8> {
        let mut b = vec![0xCA, 0xFE, 0xBA, 0xBE, 0, 0, 0, 52];
        b.extend_from_slice(&((strings.len() + 1) as u16).to_be_bytes());
        for t in strings { b.push(1); b.extend_from_slice(&(t.len() as u16).to_be_bytes()); b.extend_from_slice(t.as_bytes()); }
        b
    }
    #[test]
    fn obfuscated_loader_is_found_by_its_code() {
        let c = class_with(&["java/lang/instrument/Instrumentation", "defineClass", "java/lang/ProcessBuilder"]);
        let p = jar("e.jar", &[("a/a.class", &c), ("a/b.class", &c)]);
        let f = scan_jar(&p).unwrap();
        assert!(f.score >= 50, "{:?}", f);
    }
    #[test]
    fn module_names_in_code_are_found_even_when_classes_are_renamed() {
        let names = ["KillAura", "Trigger Bot", "aim_assist", "AutoCrystal", "AutoTotem", "Criticals", "Scaffold", "NoFall"];
        let c = class_with(&names);
        let p = jar("f.jar", &[("a/a.class", &c), ("a/ClickGui.class", &c), ("fabric.mod.json", br#"{"id":"zz","custom":{"modmenu":{"hidden":true}}}"#)]);
        assert!(scan_jar(&p).unwrap().cheat);
    }
    #[test]
    fn a_few_names_in_code_do_not_flag_an_anticheat_mod() {
        let c = class_with(&["KillAura", "AutoClicker", "Aimbot"]);
        let p = jar("g.jar", &[("a/a.class", &c), ("a/b.class", &c), ("a/c.class", &c), ("a/d.class", &c), ("a/e.class", &c)]);
        assert!(scan_jar(&p).is_none());
    }
    #[test]
    fn cheat_framework_vocabulary_is_noticed_but_two_words_are_not() {
        let many = class_with(&["addSetting", "getSettings", "isFriend", "serverYaw", "serverPitch", "predictMovement"]);
        let p = jar("h.jar", &[("a/a.class", &many)]);
        assert!(scan_jar(&p).unwrap().score >= 40);
        let few = class_with(&["addSetting", "isFriend"]);
        let q = jar("i.jar", &[("a/a.class", &few)]);
        assert!(scan_jar(&q).is_none());
    }
    #[test]
    fn tolerant_reader_opens_archives_with_odd_extra_fields() {
        let p = std::env::temp_dir().join(format!("pvprac-modscan-{}-weird.jar", std::process::id()));
        fs::write(&p, WEIRD).unwrap();
        println!("DIAG strict zip reader opens the odd archive: {}", zip::ZipArchive::new(fs::File::open(&p).unwrap()).is_ok());
        let raw = Raw::open(&p).expect("raw reader opens it");
        assert!(String::from_utf8_lossy(&raw.read("META-INF/MANIFEST.MF", 1000).unwrap()).contains("Premain-Class"));
        assert_eq!(raw.read("fabric.mod.json", 1000).unwrap(), b"{\"id\":\"dd\"}");
        // whichever reader opens it, the Java agent is seen
        assert!(scan_jar(&p).is_some());
    }
    #[test]
    fn both_readers_agree_on_a_normal_jar() {
        let p = jar("d.jar", &[("fabric.mod.json", br#"{"id":"x"}"#), ("a/B.class", b"zzzzzzzzzzzzzzzzzzzz")]);
        let raw = Raw::open(&p).unwrap();
        assert_eq!(raw.read("fabric.mod.json", 100).unwrap(), br#"{"id":"x"}"#);
        assert_eq!(raw.read("a/B.class", 100).unwrap(), b"zzzzzzzzzzzzzzzzzzzz");
    }
    #[test]
    fn unreadable_zip_is_reported() {
        let p = std::env::temp_dir().join(format!("pvprac-modscan-{}-bad.jar", std::process::id()));
        fs::write(&p, b"PK\x03\x04 not really a zip, built to break scanners").unwrap();
        assert!(scan_jar(&p).is_some());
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

    fn cheat_inner() -> Vec<u8> {
        let c = class_with(&["x"]);
        let p = jar("inner-cheat.jar", &[("a/KillAura.class", &c), ("a/TriggerBot.class", &c), ("a/AutoCrystal.class", &c), ("a/Scaffold.class", &c)]);
        fs::read(p).unwrap()
    }
    #[test]
    fn cheat_hidden_inside_a_normal_looking_jar_is_found() {
        let inner = cheat_inner();
        let fm = br#"{"id":"harmless","name":"Harmless Utils"}"#;
        let p = jar("nest.jar", &[("fabric.mod.json", fm), ("META-INF/jars/lib.jar", &inner)]);
        let f = scan_jar(&p).expect("nested cheat must be reported");
        assert!(f.cheat, "{:?}", f);
    }
    #[test]
    fn nested_jar_under_a_data_looking_name_is_found() {
        let inner = cheat_inner();
        let p = jar("nest2.jar", &[("fabric.mod.json", br#"{"id":"harmless"}"#), ("data/payload.cache", &inner)]);
        assert!(scan_jar(&p).map_or(false, |f| f.cheat));
    }
    #[test]
    fn clean_library_inside_a_mod_is_left_alone() {
        let c = class_with(&["hello"]);
        let lib = fs::read(jar("inner-clean.jar", &[("lib/Util.class", &c), ("fabric.mod.json", br#"{"id":"lib"}"#)])).unwrap();
        let p = jar("nest3.jar", &[("fabric.mod.json", br#"{"id":"normal"}"#), ("META-INF/jars/lib.jar", &lib)]);
        assert!(scan_jar(&p).is_none());
    }
    #[test]
    fn launch_arguments_that_load_outside_code_are_removed() {
        let (keep, gone) = guard_jvm_args(["-Xmx4G", "-javaagent:C:/x/agent.jar", "-agentlib:jdwp=transport=dt_socket", "-Dfabric.addMods=C:/x", "-XX:+UseG1GC", "-Xbootclasspath/a:foo.jar"].iter().map(|s| s.to_string()).collect());
        assert_eq!(keep, vec!["-Xmx4G", "-XX:+UseG1GC"]);
        assert_eq!(gone.len(), 4);
    }
}
