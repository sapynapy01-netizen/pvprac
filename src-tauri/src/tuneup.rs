//! "PvP tune-up": reads a version's options.txt and points out settings that cost reaction time, with one-click fixes that can be undone.
//! Nothing is changed without a click, a change is only made while the game is closed (the game rewrites options.txt when it exits and would
//! undo it), and the old value of every changed setting is kept in `.pvprac-options-undo.json` next to the file.
use serde_json::{json, Value};
use std::{collections::BTreeMap, fs, path::{Path, PathBuf}};

/// (key, label, why, suggested value). A setting is flagged by `bad`.
const RULES: &[(&str, &str, &str, &str)] = &[
    ("enableVsync", "VSync", "VSync holds each frame back until the screen is ready, which adds input delay.", "false"),
    ("maxFps", "Frame cap", "A low cap limits how often the game can react to you. 260 means unlimited.", "260"),
    ("rawMouseInput", "Raw mouse input", "Skips Windows mouse acceleration, so the same hand movement gives the same turn every time.", "true"),
];

fn bad(key: &str, v: &str) -> bool {
    match key {
        "enableVsync" => v == "true",
        "maxFps" => v.parse::<u32>().map_or(false, |n| n < 120),
        "rawMouseInput" => v == "false",
        _ => false,
    }
}

fn paths(inst: &Path) -> (PathBuf, PathBuf) { (inst.join("options.txt"), inst.join(".pvprac-options-undo.json")) }

fn read(inst: &Path) -> BTreeMap<String, String> {
    let mut m = BTreeMap::new();
    if let Ok(t) = fs::read_to_string(paths(inst).0) {
        for l in t.lines() { if let Some((k, v)) = l.split_once(':') { m.insert(k.trim().to_string(), v.trim().to_string()); } }
    }
    m
}

fn undo_map(inst: &Path) -> BTreeMap<String, String> {
    fs::read_to_string(paths(inst).1).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default()
}

fn set(inst: &Path, key: &str, val: &str) -> Result<(), String> {
    let (p, _) = paths(inst);
    let t = fs::read_to_string(&p).map_err(|e| e.to_string())?;
    let mut found = false;
    let mut out: Vec<String> = t.lines().map(|l| match l.split_once(':') { Some((k, _)) if k.trim() == key => { found = true; format!("{key}:{val}") } _ => l.to_string() }).collect();
    if !found { out.push(format!("{key}:{val}")); }
    fs::write(&p, out.join("\n") + "\n").map_err(|e| e.to_string())
}

pub fn audit(inst: &Path) -> Value {
    let o = read(inst);
    let items: Vec<Value> = RULES.iter().filter_map(|(k, label, why, sug)| {
        let cur = o.get(*k)?;
        bad(k, cur).then(|| json!({ "key": k, "label": label, "current": cur, "suggested": sug, "why": why }))
    }).collect();
    json!({ "items": items, "canUndo": !undo_map(inst).is_empty() })
}

pub fn apply(inst: &Path, key: &str, running: bool) -> Result<Value, String> {
    if running { return Err("Close the game first: it rewrites its settings when it exits.".into()); }
    let Some((k, _, _, sug)) = RULES.iter().find(|r| r.0 == key) else { return Err("Unknown setting.".into()) };
    let cur = read(inst).get(*k).cloned().ok_or("That setting is not in options.txt yet.")?;
    let mut u = undo_map(inst);
    u.entry(k.to_string()).or_insert(cur);   // keep the very first value, so undo goes back to what the player had
    set(inst, k, sug)?;
    let _ = fs::write(paths(inst).1, serde_json::to_string(&u).unwrap_or_default());
    Ok(audit(inst))
}

pub fn undo(inst: &Path, running: bool) -> Result<Value, String> {
    if running { return Err("Close the game first: it rewrites its settings when it exits.".into()); }
    for (k, v) in undo_map(inst) { set(inst, &k, &v)?; }
    let _ = fs::remove_file(paths(inst).1);
    Ok(audit(inst))
}

#[cfg(test)]
mod tests {
    use super::*;
    fn dir(n: &str) -> PathBuf { let d = std::env::temp_dir().join(format!("pvprac-tune-{}-{n}", std::process::id())); let _ = fs::remove_dir_all(&d); fs::create_dir_all(&d).unwrap(); d }
    #[test]
    fn flags_fixes_and_undoes() {
        let d = dir("a");
        fs::write(d.join("options.txt"), "fov:0.5\nenableVsync:true\nmaxFps:60\nrawMouseInput:true\n").unwrap();
        let a = audit(&d);
        assert_eq!(a["items"].as_array().unwrap().len(), 2);
        let a = apply(&d, "enableVsync", false).unwrap();
        assert_eq!(a["items"].as_array().unwrap().len(), 1);
        assert!(fs::read_to_string(d.join("options.txt")).unwrap().contains("enableVsync:false"));
        assert!(fs::read_to_string(d.join("options.txt")).unwrap().contains("fov:0.5"));
        assert_eq!(a["canUndo"], true);
        let a = undo(&d, false).unwrap();
        assert!(fs::read_to_string(d.join("options.txt")).unwrap().contains("enableVsync:true"));
        assert_eq!(a["canUndo"], false);
    }
    #[test]
    fn refuses_while_the_game_runs_and_ignores_missing_file() {
        let d = dir("b");
        assert_eq!(audit(&d)["items"].as_array().unwrap().len(), 0);
        fs::write(d.join("options.txt"), "maxFps:30\n").unwrap();
        assert!(apply(&d, "maxFps", true).is_err());
        assert!(fs::read_to_string(d.join("options.txt")).unwrap().contains("maxFps:30"));
    }
}
