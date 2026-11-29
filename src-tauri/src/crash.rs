//! Crash helper: reads the game log + crash report, works out what most likely went wrong, and offers every fix that
//! makes sense. Fixes marked automatic are applied by `apply` only after the player picks one; nothing is changed
//! on its own. Every diagnosis also carries plain "do it yourself" steps.
use crate::{commands, http, launcher, meta, modhelper::norm, profiles};
use regex::Regex;
use serde_json::{json, Value};
use std::{fs, path::{Path, PathBuf}, time::{Duration, SystemTime}};

fn re(p: &str) -> Regex { Regex::new(p).unwrap() }

fn fix(id: &str, action: &str, label: &str, detail: &str, recommended: bool, params: Value) -> Value {
    json!({ "id": id, "action": action, "label": label, "detail": detail, "recommended": recommended, "params": params })
}

struct Ctx { id: String, mc: String, loader: String, dir: PathBuf, text: String, jars: Vec<meta::JarMod>, items: Vec<Value> }

#[derive(Clone)]
struct ModRef { modid: String, name: String, item_id: Option<String>, tracked: bool }

impl Ctx {
    fn has(&self, pat: &str) -> bool { re(pat).is_match(&self.text) }
    fn evidence(&self, pat: &str, n: usize) -> Vec<String> {
        let r = re(pat);
        self.text.lines().filter(|l| r.is_match(l)).take(n).map(|l| l.trim().chars().take(220).collect()).collect()
    }
    fn mod_by_id(&self, modid: &str) -> Option<ModRef> {
        let j = self.jars.iter().find(|j| norm(&j.id) == norm(modid))?;
        let item = self.items.iter().find(|i| i["file"].as_str().map(|f| f.strip_suffix(".disabled").unwrap_or(f) == j.file).unwrap_or(false));
        Some(ModRef { modid: j.id.clone(), name: j.name.clone(), item_id: item.and_then(|i| i["id"].as_str().map(String::from)), tracked: item.map(|i| i["manual"] != true).unwrap_or(false) })
    }
    /// Mods the log points at: "Suspected Mods", mixin config names, and mod ids found in stack frames.
    fn culprits(&self) -> Vec<ModRef> {
        let skip = ["minecraft", "fabricloader", "fabric-loader", "java", "mixinextras", "fabric-api-base"];
        let mut ids: Vec<String> = Vec::new();
        if let Some(pos) = self.text.find("Suspected Mods:") {
            for l in self.text[pos..].lines().skip(1).take(8) {
                if l.trim().is_empty() { break; }
                if let Some(c) = re(r"\(([A-Za-z0-9_.\-]+)\),? Version").captures(l) { ids.push(c[1].to_string()); }
            }
        }
        for c in re(r"\[([A-Za-z0-9_\-]+)(?:\.[A-Za-z0-9_.\-]*)?\.mixins?\.json").captures_iter(&self.text) { ids.push(c[1].to_string()); }
        for c in re(r"(?:from|for) mod '?([A-Za-z0-9_\-]+)'?").captures_iter(&self.text) { ids.push(c[1].to_string()); }
        if ids.is_empty() {
            // fall back to whichever installed mod's id shows up most in the stack trace
            let frames: Vec<&str> = self.text.lines().filter(|l| l.trim_start().starts_with("at ")).collect();
            let mut counts: Vec<(String, usize)> = Vec::new();
            for j in &self.jars {
                let n = norm(&j.id).replace('-', "");
                if n.len() < 4 || skip.contains(&j.id.as_str()) { continue; }
                let hits = frames.iter().filter(|l| l.to_lowercase().replace(['_', '-'], "").contains(&format!(".{n}."))).count();
                if hits > 0 { counts.push((j.id.clone(), hits)); }
            }
            counts.sort_by(|a, b| b.1.cmp(&a.1));
            ids.extend(counts.into_iter().take(2).map(|c| c.0));
        }
        let mut out: Vec<ModRef> = Vec::new();
        for id in ids {
            if skip.contains(&id.as_str()) { continue; }
            if let Some(m) = self.mod_by_id(&id) { if !out.iter().any(|o| o.modid == m.modid) { out.push(m); } }
        }
        out
    }
    fn mod_fixes(&self, m: &ModRef, tag: &str, first_recommended: bool) -> Vec<Value> {
        let mut v = Vec::new();
        if let (true, Some(id)) = (m.tracked, &m.item_id) {
            v.push(fix(&format!("{tag}-upd-{}", m.modid), "update_mod", &format!("Update {}", m.name), "Fetch the newest build of this mod that works with your Minecraft version.", first_recommended, json!({ "id": id })));
        }
        if let Some(id) = &m.item_id {
            v.push(fix(&format!("{tag}-off-{}", m.modid), "disable_mod", &format!("Turn off {}", m.name), "Keeps the file but stops it loading. You can switch it back on in the profile's Content tab.", false, json!({ "id": id })));
        }
        v
    }
}

fn diag(id: &str, title: &str, severity: &str, summary: &str, evidence: Vec<String>, fixes: Vec<Value>, manual: Vec<String>) -> Value {
    json!({ "id": id, "title": title, "severity": severity, "summary": summary, "evidence": evidence, "fixes": fixes, "manual": manual })
}

fn newest_report(dir: &Path) -> Option<PathBuf> {
    let now = SystemTime::now();
    let mut best: Option<(SystemTime, PathBuf)> = None;
    let mut consider = |p: PathBuf| {
        if let Ok(t) = fs::metadata(&p).and_then(|m| m.modified()) {
            if now.duration_since(t).map(|d| d < Duration::from_secs(1800)).unwrap_or(true) && best.as_ref().map(|b| t > b.0).unwrap_or(true) { best = Some((t, p)); }
        }
    };
    if let Ok(rd) = fs::read_dir(dir.join("crash-reports")) { for e in rd.flatten() { if e.file_name().to_string_lossy().ends_with(".txt") { consider(e.path()); } } }
    if let Ok(rd) = fs::read_dir(dir) { for e in rd.flatten() { let n = e.file_name().to_string_lossy().to_string(); if n.starts_with("hs_err_pid") && n.ends_with(".log") { consider(e.path()); } } }
    best.map(|b| b.1)
}

fn ram_numbers(p: &profiles::Profile) -> (u64, u64) {
    let cur = p.ram_mb.unwrap_or_else(|| crate::store::s_u64("ramMb").max(1024));
    (cur, commands::total_mem_mb())
}
fn round512(mb: f64) -> u64 { ((mb / 512.0).floor() as u64).max(2) * 512 }

pub async fn analyze(profile_id: &str, crashed: bool) -> Result<Value, String> {
    let p = profiles::get(profile_id).ok_or("Profile not found.")?;
    let dir = profiles::instance_dir(&p.id);
    let report = newest_report(&dir);
    let mut text = launcher::get_log(profile_id).join("\n");
    if let Some(r) = &report {
        let bytes = fs::read(r).unwrap_or_default();
        let cut = bytes.len().min(300_000);
        text.push('\n'); text.push_str(&String::from_utf8_lossy(&bytes[..cut]));
    }
    let c = Ctx { id: p.id.clone(), mc: p.mc_version.clone(), loader: p.loader.clone(), dir: dir.clone(), jars: meta::scan_jars(&dir), items: meta::list_installed(&dir), text };
    let mut out: Vec<Value> = Vec::new();
    let (cur_ram, sys_ram) = ram_numbers(&p);

    // ---------- Fabric dependency problems
    let missing_re = re(r"Mod '([^']+)' \(([^)]+)\) \S+ requires (?:any version|version [^\n]*?) of (?:mod )?(?:'[^']*' \(([A-Za-z0-9_.\-]+)\)|'?([A-Za-z0-9_.\-]+)'?),? which is missing");
    let mut missing: Vec<(String, Vec<String>)> = Vec::new();    // target -> requester mod ids
    for cap in missing_re.captures_iter(&c.text) {
        let target = cap.get(3).or(cap.get(4)).map(|m| m.as_str().to_string()).unwrap_or_default();
        let requester = cap[2].to_string();
        if target.is_empty() { continue; }
        match missing.iter_mut().find(|m| m.0 == target) { Some(m) => { if !m.1.contains(&requester) { m.1.push(requester) } } None => missing.push((target, vec![requester])) }
    }
    for (target, requesters) in &missing {
        let t = target.as_str();
        if ["minecraft", "fabricloader", "java"].contains(&t) { continue; }
        let names: Vec<String> = requesters.iter().map(|r| c.mod_by_id(r).map(|m| m.name).unwrap_or(r.clone())).collect();
        let mut fixes = vec![fix(&format!("dep-{t}"), "install_dep", &format!("Install {t} for me"), "Downloads the right version from Modrinth, along with anything it needs.", true, json!({ "ref": t }))];
        for r in requesters { if let Some(m) = c.mod_by_id(r) { fixes.extend(c.mod_fixes(&m, "dep", false).into_iter().filter(|f| f["action"] == "disable_mod")); } }
        out.push(diag(&format!("missing-{t}"), &format!("A required mod is missing: {t}"), "high",
            &format!("{} needs {t} to run, but it isn't installed in this profile.", names.join(" and ")),
            c.evidence(&format!(r"requires .* {}.*which is missing", regex::escape(t)), 3), fixes,
            vec![format!("Open the profile, press Add content and search for \"{t}\"."), format!("Install the version made for Minecraft {} and {}.", c.mc, c.loader), "Start the game again.".into()]));
    }
    let wrong_re = re(r"Mod '([^']+)' \(([^)]+)\) \S+ requires (?:any version|version [^\n]*?) of (?:mod )?(?:'[^']*' \(([A-Za-z0-9_.\-]+)\)|'?([A-Za-z0-9_.\-]+)'?),? but only the wrong version is present");
    let mut wrong_seen: Vec<String> = Vec::new();
    for cap in wrong_re.captures_iter(&c.text) {
        let requester = cap[2].to_string();
        let target = cap.get(3).or(cap.get(4)).map(|m| m.as_str().to_string()).unwrap_or_default();
        if wrong_seen.contains(&target) { continue; }
        wrong_seen.push(target.clone());
        if ["minecraft", "fabricloader"].contains(&target.as_str()) {
            let mut fixes = Vec::new();
            if target == "fabricloader" { fixes.push(fix("loader-latest", "latest_loader", "Update Fabric Loader", "Switches this profile to the newest stable Fabric Loader.", true, json!({}))); }
            if let Some(m) = c.mod_by_id(&requester) { fixes.extend(c.mod_fixes(&m, "wv", target != "fabricloader")); }
            out.push(diag(&format!("wrongver-{target}"), &format!("A mod doesn't match your {}", if target == "minecraft" { "Minecraft version" } else { "Fabric Loader" }),
                "high", &format!("{} was built for a different {}.", c.mod_by_id(&requester).map(|m| m.name).unwrap_or(requester.clone()), if target == "minecraft" { format!("Minecraft version (this profile uses {})", c.mc) } else { "Fabric Loader version".into() }),
                c.evidence(r"but only the wrong version is present", 3), fixes,
                vec!["Update the mod, or switch to a version of it made for your Minecraft version.".into(), "Or change this profile's Minecraft version to match the mod (Change version).".into()]));
        } else {
            let mut fixes = Vec::new();
            if let Some(m) = c.mod_by_id(&target) { fixes.extend(c.mod_fixes(&m, "wd", true)); }
            if let Some(m) = c.mod_by_id(&requester) { fixes.extend(c.mod_fixes(&m, "wd2", false)); }
            out.push(diag(&format!("wrongdep-{target}"), &format!("Wrong version of {target}"), "high",
                &format!("{} needs a different version of {target} than the one installed.", c.mod_by_id(&requester).map(|m| m.name).unwrap_or(requester.clone())),
                c.evidence(r"but only the wrong version is present", 3), fixes,
                vec![format!("Update {target} and {requester} to their newest versions in the Content tab.")]));
        }
    }
    let conflict_re = re(r"Mod '([^']+)' \(([^)]+)\) \S+ (?:conflicts with|is incompatible with|breaks)[^\n]*? (?:mod )?'([^']+)' \(([^)]+)\)");
    let mut conflict_seen: Vec<String> = Vec::new();
    for cap in conflict_re.captures_iter(&c.text) {
        let (a, b) = (cap[2].to_string(), cap[4].to_string());
        let key = format!("{a}|{b}");
        if conflict_seen.contains(&key) { continue; }
        conflict_seen.push(key);
        let (ma, mb) = (c.mod_by_id(&a), c.mod_by_id(&b));
        let (na, nb) = (ma.as_ref().map(|m| m.name.clone()).unwrap_or(a.clone()), mb.as_ref().map(|m| m.name.clone()).unwrap_or(b.clone()));
        let mut fixes = Vec::new();
        for m in [&ma, &mb].into_iter().flatten() { fixes.extend(c.mod_fixes(m, "cf", false).into_iter().filter(|f| f["action"] == "disable_mod")); }
        out.push(diag(&format!("conflict-{a}-{b}"), "Two mods don't work together", "high", &format!("{na} and {nb} can't be used at the same time."),
            c.evidence(r"(conflicts with|is incompatible with|breaks)", 3), fixes,
            vec![format!("Remove or switch off either {na} or {nb} in the Content tab."), "If you need both, look for versions that are compatible with each other.".into()]));
    }

    // ---------- duplicate jars
    if c.has(r"(?i)duplicate mod|multiple jars|mod id .* is (?:provided|contained)") {
        let mut seen: Vec<(String, Vec<&meta::JarMod>)> = Vec::new();
        for j in c.jars.iter().filter(|j| j.enabled) {
            match seen.iter_mut().find(|s| s.0 == norm(&j.id)) { Some(s) => s.1.push(j), None => seen.push((norm(&j.id), vec![j])) }
        }
        for (_, group) in seen.iter().filter(|s| s.1.iter().map(|j| j.file.as_str()).collect::<std::collections::HashSet<_>>().len() > 1) {
            let mut fixes = Vec::new();
            for j in group {
                let item = c.items.iter().find(|i| i["file"].as_str().map(|f| f.strip_suffix(".disabled").unwrap_or(f) == j.file).unwrap_or(false));
                if let Some(id) = item.and_then(|i| i["id"].as_str()) { fixes.push(fix(&format!("dup-{}", j.file), "disable_mod", &format!("Turn off {}", j.file), "Keep the other copy and switch this one off.", false, json!({ "id": id }))); }
            }
            out.push(diag(&format!("dup-{}", group[0].id), &format!("{} is installed twice", group[0].name), "high", "The same mod is in your mods folder more than once, and the game refuses to load both.",
                c.evidence(r"(?i)duplicate", 2), fixes, vec!["Open the mods folder and delete the older copy of the file.".into()]));
        }
    }

    // ---------- mod code failing (mixins, missing methods/classes)
    let mixin = c.has(r"(?i)mixin (?:apply|transformation|prepare)[^\n]*failed|InvalidInjectionException|MixinApplyError|MixinTransformerError|InjectionError");
    let linkage = c.has(r"NoSuchMethodError|NoSuchFieldError|AbstractMethodError|IncompatibleClassChangeError|NoClassDefFoundError: (?:net/fabricmc|com|org|me|dev)|ClassNotFoundException: (?:com|org|me|dev)");
    let culprits = c.culprits();
    if mixin || linkage || (!culprits.is_empty() && c.has(r"Suspected Mods:")) {
        let mut fixes = Vec::new();
        for (i, m) in culprits.iter().enumerate() { fixes.extend(c.mod_fixes(m, "mc", i == 0)); }
        if c.items.iter().any(|i| i["manual"] != true && i["type"] == "mod") { fixes.push(fix("mc-updall", "update_all", "Update all my mods", "Checks every mod from Modrinth for a newer build for your Minecraft version.", culprits.is_empty(), json!({}))); }
        fixes.push(fix("mc-off-all", "disable_all", "Turn off all extra mods to test", "Switches every mod off (Fabric API and similar stay as you set them) so you can see if the game starts, then turn them back on one by one.", false, json!({})));
        let names: Vec<String> = culprits.iter().map(|m| m.name.clone()).collect();
        out.push(diag("mod-crash", "A mod crashed the game", "high",
            &if names.is_empty() { "A mod's code failed while loading. It is usually a mod built for a different Minecraft version, or two mods whose versions don't match.".to_string() }
              else { format!("The crash points at: {}. This usually means the mod is out of date for your Minecraft version, or doesn't match another mod.", names.join(", ")) },
            c.evidence(r"Mixin|NoSuchMethodError|NoSuchFieldError|NoClassDefFoundError|ClassNotFoundException|Suspected", 4), fixes,
            vec!["Open the profile's Content tab and update the mods named above.".into(), "If that doesn't help, switch the mods off one at a time and start the game until the crash stops.".into(), format!("Make sure every mod is built for Minecraft {} and {}.", c.mc, c.loader)]));
    }

    // ---------- memory
    if c.has(r"java\.lang\.OutOfMemoryError: (?:Java heap space|GC overhead)|There is insufficient memory for the Java Runtime|OutOfMemoryError: Direct buffer") && !c.has(r"OutOfMemoryError: Metaspace") {
        let target = round512((cur_ram as f64 * 1.5).max(cur_ram as f64 + 1024.0)).min(round512(sys_ram as f64 * 0.7));
        let mut fixes = Vec::new();
        if target > cur_ram { fixes.push(fix("ram-up", "ram", &format!("Give the game more memory ({:.1} GB)", target as f64 / 1024.0), &format!("Raises this profile from {:.1} GB to {:.1} GB.", cur_ram as f64 / 1024.0, target as f64 / 1024.0), true, json!({ "mb": target }))); }
        if c.items.iter().any(|i| i["type"] == "shader" && i["enabled"] != false) { fixes.push(fix("ram-shader", "disable_shaders", "Turn off shader packs", "Shaders use a lot of memory.", false, json!({}))); }
        fixes.push(fix("ram-off-all", "disable_all", "Turn off all extra mods to test", "Fewer mods means less memory used.", false, json!({})));
        out.push(diag("oom", "The game ran out of memory", "high",
            &format!("Minecraft used all {:.1} GB it was given. Your PC has about {:.0} GB in total.", cur_ram as f64 / 1024.0, sys_ram as f64 / 1024.0),
            c.evidence(r"OutOfMemoryError|insufficient memory", 3), fixes,
            vec!["In the profile's Settings tab, turn on Custom memory and raise it (leave about 4 GB free for Windows).".into(), "Lower the render distance in the game's video settings.".into(), "Close other programs like browsers while playing.".into(), "Remove or switch off heavy mods and shaders.".into()]));
    }
    if c.has(r"OutOfMemoryError: Metaspace|Metaspace") && c.has(r"OutOfMemoryError") {
        out.push(diag("metaspace", "Java ran out of class space", "medium", "Too many mod classes were loaded for Java's default class memory.", c.evidence(r"Metaspace", 2),
            vec![fix("meta-reset", "reset_jvm", "Reset custom Java arguments", "Clears any custom JVM arguments that may limit class memory.", true, json!({})), fix("meta-off", "disable_all", "Turn off all extra mods to test", "Fewer mods means fewer classes.", false, json!({}))],
            vec!["Remove mods you don't need.".into(), "Add -XX:MaxMetaspaceSize=512m to the profile's Java arguments if you set a lower limit yourself.".into()]));
    }
    if c.has(r"Could not reserve enough space|Invalid maximum heap size|Native memory allocation \(mmap\) failed|The specified size exceeds the maximum|Error occurred during initialization of VM") {
        let safe = round512((sys_ram as f64 * 0.5).min(cur_ram as f64 - 512.0).max(1024.0));
        let mut fixes = Vec::new();
        if safe < cur_ram { fixes.push(fix("res-down", "ram", &format!("Lower memory to {:.1} GB", safe as f64 / 1024.0), "More memory was requested than Windows could give. This lowers it.", true, json!({ "mb": safe }))); }
        fixes.push(fix("res-jvm", "reset_jvm", "Reset custom Java arguments", "Removes any custom flags that could be invalid.", fixes.is_empty(), json!({})));
        out.push(diag("reserve", "Java couldn't start with this much memory", "high", &format!("The game asked for {:.1} GB but your PC (about {:.0} GB) couldn't provide it right now.", cur_ram as f64 / 1024.0, sys_ram as f64 / 1024.0),
            c.evidence(r"Could not reserve|Invalid maximum heap|Native memory allocation|Error occurred during initialization", 3), fixes,
            vec!["Lower the memory in the profile's Settings tab, or close other programs and try again.".into(), "Restart your PC to free memory that other programs are holding.".into()]));
    }
    if c.has(r"Unrecognized (?:VM )?option|Improperly specified VM option|Could not create the Java Virtual Machine") && !c.has(r"Could not reserve enough space|Invalid maximum heap size") {
        out.push(diag("jvm-args", "Custom Java arguments are invalid", "high", "Java refused to start because of an option in your Java arguments.", c.evidence(r"Unrecognized|Improperly specified|Could not create the Java", 3),
            vec![fix("jvm-reset", "reset_jvm", "Reset Java arguments", "Clears custom Java arguments for this profile and in the global settings.", true, json!({}))],
            vec!["Open Settings and clear the Java arguments box, or remove the option named in the error.".into()]));
    }

    // ---------- Java version
    if let Some(cap) = re(r"class file version (\d+)\.|UnsupportedClassVersionError[^\n]*?(\d{2})\.0").captures(&c.text) {
        let v: u32 = cap.get(1).or(cap.get(2)).and_then(|m| m.as_str().parse().ok()).unwrap_or(0);
        let major = v.saturating_sub(44);
        out.push(diag("java-old", &format!("The game needs Java {major}"), "high", &format!("Something was built for Java {major}, but the game started with an older Java."), c.evidence(r"UnsupportedClassVersionError|class file version", 2),
            vec![fix("java-managed", "java_managed", "Use the launcher's own Java", &format!("Stops using a custom Java path so the launcher's Java {major} is used."), true, json!({ "major": major })),
                 fix("java-reinstall", "reinstall_java", &format!("Re-download Java {major}"), "Deletes the launcher's copy so a fresh one downloads on the next launch.", false, json!({ "major": major }))],
            vec![format!("Install Java {major} from adoptium.net, or clear the Java path in Settings so the launcher uses its own.")]));
    }

    // ---------- broken files
    if c.has(r"ZipException|zip END header not found|Invalid or corrupt jarfile|error in opening zip file|zip file is empty") {
        let bad = re(r"([A-Za-z0-9_.+\-]+\.jar)").captures_iter(&c.evidence(r"ZipException|zip END header|corrupt jarfile|opening zip file|zip file is empty", 4).join("\n")).map(|x| x[1].to_string()).collect::<Vec<_>>();
        let mut fixes = Vec::new();
        for f in bad.iter().take(2) {
            if let Some(it) = c.items.iter().find(|i| i["file"].as_str().map(|x| x == f.as_str()).unwrap_or(false)) {
                if it["manual"] != true { fixes.push(fix(&format!("zip-re-{f}"), "update_mod", &format!("Download {f} again"), "Replaces the damaged file with a fresh download.", true, json!({ "id": it["id"] }))); }
                fixes.push(fix(&format!("zip-off-{f}"), "disable_mod", &format!("Turn off {f}"), "Stops the game loading the damaged file.", false, json!({ "id": it["id"] })));
            }
        }
        fixes.push(fix("zip-repair", "repair_files", "Repair the game files", "Forces the game and loader files to be downloaded again.", fixes.is_empty(), json!({})));
        out.push(diag("bad-jar", "A game or mod file is damaged", "high", "Java couldn't open a .jar file. It's usually from an interrupted download or a disk problem.", c.evidence(r"ZipException|zip END header|corrupt jarfile|opening zip file", 3), fixes,
            vec!["Delete the damaged file from the mods folder and install it again.".into(), "If it keeps happening, check your disk for errors.".into()]));
    }
    if c.has(r"Could not find or load main class|Unable to initialize main class|NoClassDefFoundError: (?:net/minecraft|net/fabricmc/loader)|ClassNotFoundException: net\.(?:minecraft|fabricmc)") {
        out.push(diag("main-class", "Game files are missing or incomplete", "high", "The game or Fabric loader couldn't be found. Their files are probably incomplete.", c.evidence(r"main class|NoClassDefFoundError|ClassNotFoundException", 3),
            vec![fix("main-repair", "repair_files", "Repair the game files", "Re-downloads the game jar, Fabric loader and natives on the next launch.", true, json!({}))],
            vec!["In the profile's Settings tab, use Change version to re-select the same version.".into(), "Check your antivirus didn't quarantine files in the .blockforge folder.".into()]));
    }
    if c.has(r"UnsatisfiedLinkError|Failed to locate library|lwjgl[^\n]*(?:\.dll|natives)[^\n]*(?:not found|failed|Access)|Failed to load native") {
        out.push(diag("natives", "The game's native libraries failed to load", "high", "Windows blocked or couldn't find a DLL the game needs (for example the LWJGL graphics library).", c.evidence(r"UnsatisfiedLinkError|Failed to locate|lwjgl|Failed to load native", 3),
            vec![fix("nat-repair", "repair_files", "Repair the game files", "Deletes and re-extracts the native libraries.", true, json!({}))],
            vec!["Check your antivirus's quarantine list. If it removed a game DLL, restore it and allow it yourself.".into(), "Make sure your user folder isn't full or on a drive that's offline.".into()]));
    }

    // ---------- graphics
    if c.has(r"GLFW error 65542|WGL: The driver does not appear to support OpenGL|Pixel format not accelerated|Failed to create window|Problematic frame:[^\n]*(?:nvoglv|atio6|atig6|ig\d+icd|amdxx|aticfx|igd\w*umd)|nvoglv64|atio6axx|ig9icd64|ig75icd64|ig4icd64") {
        let mut fixes = vec![fix("gpu-opts", "reset_options", "Reset video settings", "Saves your options.txt as a backup and lets the game create a fresh one.", false, json!({}))];
        if crate::store::settings()["highPerfGpu"] != false { fixes.insert(0, fix("gpu-off", "gpu_off", "Stop forcing the high-performance graphics card", "Some laptops crash when forced onto the discrete GPU. Turns the launcher's GPU preference off.", true, json!({}))); }
        fixes.push(fix("gpu-off-all", "disable_all", "Turn off all extra mods to test", "Rules out a rendering mod causing it.", false, json!({})));
        out.push(diag("graphics", "A graphics driver problem", "high", "The game crashed inside the graphics driver, or Windows couldn't give it an OpenGL window. Old or broken graphics drivers are the usual cause.", c.evidence(r"GLFW error|WGL:|Pixel format|Failed to create window|EXCEPTION_ACCESS_VIOLATION|Problematic frame|nvoglv|atio6|ig\d+icd", 3), fixes,
            vec!["Update your graphics driver from nvidia.com/drivers, amd.com/support or Intel's Driver & Support Assistant.".into(), "Restart your PC after installing it.".into(), "If you have two graphics cards, try Windows Settings > Graphics and pick the other one for Java.".into(), "Remove shader packs and rendering mods, then try again.".into()]));
    }
    if c.has(r"No space left on device|There is not enough space on the disk") {
        out.push(diag("disk", "Your disk is full", "high", "The game couldn't write files because the drive has no free space.", c.evidence(r"No space left|not enough space", 2), vec![],
            vec!["Free up space on the drive that holds the game folder (Settings shows where it is).".into(), "Delete old worlds or profiles you don't use.".into()]));
    }
    if c.has(r"Access is denied|being used by another process|AccessDeniedException|Failed to delete|FileSystemException") {
        out.push(diag("locked", "A file was locked by something else", "medium", "Windows wouldn't let the game use a file, usually because another copy is still running or antivirus is scanning it.", c.evidence(r"Access is denied|used by another process|AccessDenied|FileSystemException", 2), vec![],
            vec!["Close every Minecraft window (check Task Manager for javaw.exe) and try again.".into(), "Wait a minute for your antivirus to finish scanning, then retry.".into()]));
    }

    // ---------- nothing specific found
    let crashish = crashed || c.has(r"Exception|Caused by:|FATAL|Crash report|hs_err");
    if out.is_empty() && crashish {
        let mut fixes = Vec::new();
        fixes.push(fix("u-off-all", "disable_all", "Find the culprit: turn off all extra mods", "Switches every mod off. If the game then starts, turn them back on a few at a time to find the bad one.", true, json!({})));
        if c.items.iter().any(|i| i["manual"] != true && i["type"] == "mod") { fixes.push(fix("u-updall", "update_all", "Update all my mods", "Gets the newest build of every mod for your Minecraft version.", false, json!({}))); }
        fixes.push(fix("u-repair", "repair_files", "Repair the game files", "Re-downloads the game and loader files on the next launch.", false, json!({})));
        fixes.push(fix("u-opts", "reset_options", "Reset video settings", "Backs up options.txt and lets the game make a fresh one.", false, json!({})));
        if cur_ram < 3072 && sys_ram >= 8192 { fixes.push(fix("u-ram", "ram", "Give the game 4 GB", "Some modded setups need more than the default.", false, json!({ "mb": 4096 }))); }
        out.push(diag("unknown", "I couldn't pin down the exact cause", "medium", "The log doesn't match a known problem. These steps fix most unexplained crashes, starting with the one most likely to help.",
            c.evidence(r"Exception|Caused by:|FATAL", 4), fixes,
            vec!["Use Upload and copy link in the Logs tab and share it where you ask for help.".into(), "Check the crash-reports folder inside the profile folder for a full report.".into()]));
    }
    // offer to undo an earlier "turn everything off"
    if c.dir.join(".pvprac-disabled-by-crash-helper.json").exists() {
        let restore = fix("restore-mods", "restore_mods", "Turn my mods back on", "Re-enables the mods the crash helper switched off earlier.", false, json!({}));
        match out.first_mut() { Some(d) => d["fixes"].as_array_mut().unwrap().push(restore), None => out.push(diag("restore", "Mods are switched off", "low", "The crash helper switched off your mods earlier.", vec![], vec![restore], vec![])) }
    }

    Ok(json!({ "profileId": profile_id, "profileName": p.name, "diagnoses": out, "report": report.map(|r| r.to_string_lossy().to_string()), "crashed": crashed }))
}

async fn latest_fabric_loader() -> Result<String, String> {
    let list: Vec<Value> = http::get_json("https://meta.fabricmc.net/v2/versions/loader", 10_000).await?;
    list.iter().find(|v| v["stable"] == true).or(list.first()).and_then(|v| v["version"].as_str().map(String::from)).ok_or("Couldn't read Fabric's version list.".into())
}

/// Applies one fix the player chose.
pub async fn apply(profile_id: &str, f: &Value) -> Result<Value, String> {
    let p = profiles::get(profile_id).ok_or("Profile not found.")?;
    let dir = profiles::instance_dir(&p.id);
    let root = crate::store::game_dir();
    let (mc, loader) = (p.mc_version.clone(), p.loader.clone());
    let pr = &f["params"];
    let msg: String = match f["action"].as_str().unwrap_or("") {
        "ram" => { let mb = pr["mb"].as_u64().ok_or("Missing memory value.")?; profiles::update(profile_id, &json!({ "ramMb": mb }))?; format!("This profile now uses {:.1} GB of memory.", mb as f64 / 1024.0) }
        "reset_jvm" => { crate::store::patch_settings(&json!({ "jvmArgs": "" })); profiles::update(profile_id, &json!({ "jvmArgs": "" }))?; "Custom Java arguments were cleared.".into() }
        "java_managed" => {
            let major = pr["major"].as_u64().unwrap_or(0);
            let mut jo = crate::store::settings()["javaOverride"].clone();
            if let Some(o) = jo.as_object_mut() { let k = format!("j{major}"); if o.contains_key(&k) { o.insert(k, json!(false)); } }
            crate::store::patch_settings(&json!({ "javaOverride": jo }));
            "The launcher will use its own Java from now on.".into()
        }
        "reinstall_java" => {
            let major = pr["major"].as_u64().unwrap_or(0);
            if major == 0 { return Err("Unknown Java version.".into()); }
            let _ = fs::remove_dir_all(root.join("runtime").join(format!("java{major}")));
            format!("Java {major} will be downloaded again the next time you play.")
        }
        "install_dep" => {
            let r = pr["ref"].as_str().ok_or("Missing mod.")?;
            let done = meta::install_project(&dir, r, "mod", &mc, &loader, true, 0, None, true).await?;
            if done.is_empty() { if let Some(id) = meta::read_manifest(&dir).get(r).map(|m| m["id"].as_str().unwrap_or(r).to_string()) { let _ = meta::set_enabled(&dir, &id, true); } "It was already there, so I made sure it is switched on.".into() }
            else { format!("Installed {}.", done.iter().filter_map(|d| d["title"].as_str()).collect::<Vec<_>>().join(", ")) }
        }
        "update_mod" => {
            let id = pr["id"].as_str().ok_or("Missing mod.")?;
            let m = meta::read_manifest(&dir);
            let it = m.get(id).ok_or("That mod isn't tracked, so I can't update it automatically.")?;
            let was = it["file"].as_str().unwrap_or("").to_string();
            let done = meta::install_project(&dir, id, it["type"].as_str().unwrap_or("mod"), &mc, &loader, it["dep"] == true, 0, None, true).await?;
            let _ = meta::set_enabled(&dir, id, true);
            if done.iter().any(|d| d["file"].as_str() != Some(was.as_str()) && d["id"] == id) { format!("Updated {}.", it["title"].as_str().unwrap_or("the mod")) }
            else { format!("{} is already the newest version for Minecraft {mc}. Try turning it off instead.", it["title"].as_str().unwrap_or("The mod")) }
        }
        "update_all" => { let r = meta::update_all(&dir, &mc, &loader).await; format!("Checked your mods. Updated {}, {} had no build for Minecraft {mc}.", r["updated"].as_array().map(|a| a.len()).unwrap_or(0), r["failed"].as_array().map(|a| a.len()).unwrap_or(0)) }
        "disable_mod" => { let id = pr["id"].as_str().ok_or("Missing mod.")?; meta::set_enabled(&dir, id, false)?; "Switched off. You can turn it back on in the Content tab.".into() }
        "disable_all" => {
            let mut off: Vec<String> = Vec::new();
            for it in meta::list_installed(&dir) {
                if it["type"] == "mod" && it["enabled"] != false { if let Some(id) = it["id"].as_str() { if meta::set_enabled(&dir, id, false).is_ok() { off.push(id.to_string()); } } }
            }
            let _ = fs::write(dir.join(".pvprac-disabled-by-crash-helper.json"), json!(off).to_string());
            format!("Switched off {} mod{}. Start the game, then turn them back on a few at a time.", off.len(), if off.len() == 1 { "" } else { "s" })
        }
        "disable_shaders" => {
            let mut n = 0;
            for it in meta::list_installed(&dir) { if it["type"] == "shader" && it["enabled"] != false { if let Some(id) = it["id"].as_str() { if meta::set_enabled(&dir, id, false).is_ok() { n += 1; } } } }
            format!("Switched off {n} shader pack{}.", if n == 1 { "" } else { "s" })
        }
        "restore_mods" => {
            let ids: Vec<String> = fs::read_to_string(dir.join(".pvprac-disabled-by-crash-helper.json")).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default();
            for id in &ids { let _ = meta::set_enabled(&dir, id, true); }
            let _ = fs::remove_file(dir.join(".pvprac-disabled-by-crash-helper.json"));
            format!("Switched {} mod{} back on.", ids.len(), if ids.len() == 1 { "" } else { "s" })
        }
        "repair_files" => {
            launcher::clear_state(&dir);
            let _ = fs::remove_file(root.join("versions").join(&mc).join(format!("{mc}.jar")));
            let vname = if loader == "fabric" { format!("fabric-loader-{}-{mc}", p.loader_version.clone().unwrap_or_default()) } else { mc.clone() };
            let _ = fs::remove_dir_all(root.join("versions").join(&vname).join("natives"));
            if loader == "fabric" { let _ = fs::remove_file(root.join("versions").join(&vname).join(format!("{vname}.json"))); }
            "The game files will be checked and downloaded again the next time you play.".into()
        }
        "reset_options" => {
            let o = dir.join("options.txt");
            if o.exists() { let ts = SystemTime::now().duration_since(SystemTime::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0); fs::rename(&o, dir.join(format!("options.txt.bak-{ts}"))).map_err(|e| e.to_string())?; "Your video settings were reset. The old file is saved as options.txt.bak next to it.".into() }
            else { "There was no options.txt to reset.".into() }
        }
        "gpu_off" => { crate::store::patch_settings(&json!({ "highPerfGpu": false })); "The launcher no longer forces the high-performance graphics card.".into() }
        "latest_loader" => { let v = latest_fabric_loader().await?; profiles::update(profile_id, &json!({ "loaderVersion": v }))?; format!("This profile now uses Fabric Loader {v}.") }
        other => return Err(format!("Unknown fix: {other}")),
    };
    Ok(json!({ "ok": true, "message": msg }))
}
