//! Mod install helper: lists a mod's versions, and reviews an install / upgrade / downgrade *before* anything is
//! changed - which required mods are missing or already there, and what could go wrong with the chosen version.
use crate::{http, meta};
use serde_json::{json, Value};
use std::path::Path;

fn note(level: &str, text: impl Into<String>) -> Value { json!({ "level": level, "text": text.into() }) }

pub(crate) fn norm(s: &str) -> String { s.to_lowercase().replace(['_', ' ', '.'], "-") }

fn major(v: &str) -> Option<u64> {
    let digits: String = v.chars().skip_while(|c| !c.is_ascii_digit()).take_while(|c| c.is_ascii_digit()).collect();
    digits.parse().ok()
}

/// Every version of a project that works with this profile's Minecraft version and loader, newest first.
pub async fn versions(r: &str, ty: &str, mc: &str, loader: &str) -> Result<Vec<Value>, String> {
    let mut url = reqwest::Url::parse(&format!("{}/project/{r}/version", meta::API)).map_err(|e| e.to_string())?;
    url.query_pairs_mut().append_pair("game_versions", &json!([mc]).to_string());
    if ty == "mod" { url.query_pairs_mut().append_pair("loaders", &json!([loader]).to_string()); }
    let list: Vec<Value> = http::get_json(url.as_str(), 10_000).await?;
    Ok(list.iter().map(|v| json!({
        "id": v["id"], "number": v["version_number"], "name": v["name"], "type": v["version_type"],
        "date": v["date_published"], "downloads": v["downloads"],
    })).collect())
}

/// Reviews installing `o["ref"]` (optionally a specific `o["versionId"]`) into the instance at `dir`.
pub async fn plan(dir: &Path, o: &Value, mc: &str, loader: &str) -> Result<Value, String> {
    let r = o["ref"].as_str().unwrap_or("");
    if r.is_empty() { return Err("Nothing to install.".into()); }
    let purl = format!("{}/project/{r}", meta::API);
    let project: Value = http::get_json(&purl, 10_000).await?;
    let pid = project["id"].as_str().unwrap_or(r).to_string();
    let title = project["title"].as_str().unwrap_or(r).to_string();

    // all compatible versions (also tells us whether the chosen one is newer or older than what is installed)
    let all = versions(&pid, "mod", mc, loader).await.unwrap_or_default();
    let version: Value = match o["versionId"].as_str() {
        Some(vid) => http::get_json(&format!("{}/version/{vid}", meta::API), 10_000).await?,
        None => {
            let pick = all.iter().find(|v| v["type"] == "release").or(all.first()).ok_or_else(|| format!("{title} has no {loader} build for Minecraft {mc}."))?;
            http::get_json(&format!("{}/version/{}", meta::API, pick["id"].as_str().unwrap_or("")), 10_000).await?
        }
    };
    let vid = version["id"].as_str().unwrap_or("").to_string();
    let vnum = version["version_number"].as_str().unwrap_or("").to_string();
    let vtype = version["version_type"].as_str().unwrap_or("release").to_string();

    let manifest = meta::read_manifest(dir);
    let items = meta::list_installed(dir);
    let jars = meta::scan_jars(dir);
    let installed = manifest.get(&pid).cloned();
    let mut warnings: Vec<Value> = Vec::new();

    // ---- is this a new install, the same version, an upgrade or a downgrade?
    let mut direction = "new";
    if let Some(inst) = &installed {
        let cur_id = inst["versionId"].as_str().unwrap_or("");
        let cur_num = inst["version"].as_str().unwrap_or("");
        if (!cur_id.is_empty() && cur_id == vid) || (cur_id.is_empty() && cur_num == vnum) {
            direction = "same";
            warnings.push(note("info", "This is the version that is already installed."));
        } else {
            let pos = |id: &str, num: &str| all.iter().position(|v| (!id.is_empty() && v["id"] == id) || (id.is_empty() && v["number"] == num));
            direction = match (pos(cur_id, cur_num), pos(&vid, &vnum)) {
                (Some(a), Some(b)) if b < a => "upgrade",     // index 0 = newest
                (Some(a), Some(b)) if b > a => "downgrade",
                _ => "unknown",
            };
            let (cm, nm) = (major(cur_num), major(&vnum));
            match direction {
                "downgrade" => warnings.push(note("warn", format!("Downgrading from {cur_num} to {vnum}. Worlds, configs or saved data made with the newer version may not load, and anything built on the newer version can break."))),
                "unknown" => warnings.push(note("info", format!("Could not tell whether {vnum} is newer or older than {cur_num}, so double-check before switching."))),
                _ => {}
            }
            if let (Some(a), Some(b)) = (cm, nm) {
                if a != b { warnings.push(note("warn", format!("Big version jump ({cur_num} to {vnum}). Settings can reset and other mods made for the old version may stop working."))); }
            }
        }
    }
    if vtype != "release" { warnings.push(note("warn", format!("{vnum} is a {vtype} build. It may be unstable or unfinished."))); }

    // ---- does this build actually match the profile?
    let gv: Vec<&str> = version["game_versions"].as_array().map(|a| a.iter().filter_map(|x| x.as_str()).collect()).unwrap_or_default();
    if !gv.is_empty() && !gv.contains(&mc) { warnings.push(note("danger", format!("This build is made for Minecraft {}, not {mc}. It will most likely crash the game.", gv.join(", ")))); }
    let ld: Vec<&str> = version["loaders"].as_array().map(|a| a.iter().filter_map(|x| x.as_str()).collect()).unwrap_or_default();
    if !ld.is_empty() && !ld.contains(&loader) { warnings.push(note("danger", format!("This build is for {}, but this profile uses {loader}.", ld.join(", ")))); }

    // ---- dependencies
    struct Dep { pid: String, kind: String, want_vid: Option<String> }
    let mut deps: Vec<Dep> = Vec::new();
    for d in version["dependencies"].as_array().cloned().unwrap_or_default() {
        let kind = d["dependency_type"].as_str().unwrap_or("").to_string();
        if !["required", "optional", "incompatible"].contains(&kind.as_str()) { continue; }
        let want_vid = d["version_id"].as_str().map(String::from);
        let id = match d["project_id"].as_str() {
            Some(x) => x.to_string(),
            None => match &want_vid {
                Some(v) => match http::get_json::<Value>(&format!("{}/version/{v}", meta::API), 8_000).await { Ok(x) => x["project_id"].as_str().unwrap_or("").to_string(), Err(_) => continue },
                None => continue,
            },
        };
        if id.is_empty() || id == pid || deps.iter().any(|x| x.pid == id) { continue; }
        deps.push(Dep { pid: id, kind, want_vid });
    }
    let mut meta_by_id = std::collections::HashMap::<String, Value>::new();
    if !deps.is_empty() {
        let ids: Vec<&str> = deps.iter().map(|d| d.pid.as_str()).collect();
        if let Ok(list) = http::get_json::<Vec<Value>>(&format!("{}/projects?ids={}", meta::API, json!(ids)), 8_000).await {
            for p in list { if let Some(i) = p["id"].as_str() { meta_by_id.insert(i.to_string(), p); } }
        }
    }
    let mut rows: Vec<Value> = Vec::new();
    for d in &deps {
        let info = meta_by_id.get(&d.pid);
        let dtitle = info.and_then(|p| p["title"].as_str()).unwrap_or(&d.pid).to_string();
        let slug = info.and_then(|p| p["slug"].as_str()).unwrap_or("").to_string();
        let icon = info.and_then(|p| p["icon_url"].as_str()).map(String::from);
        // already in this instance? tracked install first, then any jar with the same mod id (hand-added mods)
        let tracked = items.iter().find(|i| i["id"] == d.pid.as_str() && i["type"] == "mod");
        let by_jar = if slug.is_empty() { None } else { jars.iter().find(|j| norm(&j.id) == norm(&slug)) };
        let (status, mut dnote): (&str, Option<String>) = if let Some(t) = tracked {
            if t["enabled"] == false { ("disabled", Some("Added, but switched off.".into())) } else { ("installed", None) }
        } else if let Some(j) = by_jar {
            if j.enabled { ("installed", Some(format!("Found {} in your mods folder.", j.file))) } else { ("disabled", Some(format!("{} is in your mods folder but switched off.", j.file))) }
        } else { ("missing", None) };

        match d.kind.as_str() {
            "incompatible" => {
                if status != "missing" { warnings.push(note("danger", format!("This version is marked incompatible with {dtitle}, which you have installed. Having both can stop the game from starting."))); }
            }
            _ => {
                if let (Some(want), Some(t)) = (&d.want_vid, tracked) {
                    if t["versionId"].as_str().map(|c| c != want.as_str()).unwrap_or(false) { dnote = Some("Installed, but this mod asks for a specific other version of it.".into()); warnings.push(note("warn", format!("{title} asks for a particular version of {dtitle}. Yours is different, so it may not work correctly."))); }
                }
                rows.push(json!({ "id": d.pid, "title": dtitle, "icon": icon, "status": status, "optional": d.kind == "optional", "note": dnote }));
            }
        }
    }
    let missing_required = rows.iter().filter(|r| r["status"] == "missing" && r["optional"] == false).count();
    if missing_required > 0 && direction != "new" { warnings.push(note("warn", format!("This version needs {missing_required} mod{} that {} installed yet.", if missing_required == 1 { "" } else { "s" }, if missing_required == 1 { "isn't" } else { "aren't" }))); }

    // ---- mods you already have that rely on this one
    if installed.is_some() && direction != "same" {
        let users: Vec<String> = manifest.values().filter(|m| m["id"] != pid.as_str() && m["deps"].as_array().map(|a| a.iter().any(|x| x == pid.as_str())).unwrap_or(false))
            .filter_map(|m| m["title"].as_str().map(String::from)).collect();
        if !users.is_empty() { warnings.push(note("warn", format!("These installed mods need {title}: {}. Changing its version could break them.", users.join(", ")))); }
    }

    let file = version["files"].as_array().and_then(|f| f.iter().find(|x| x["primary"] == true).or(f.first())).cloned().unwrap_or(Value::Null);
    Ok(json!({
        "project": { "id": pid, "title": title, "icon": project["icon_url"], "slug": project["slug"] },
        "version": { "id": vid, "number": vnum, "name": version["name"], "type": vtype, "date": version["date_published"], "file": file["filename"], "size": file["size"] },
        "installed": installed.map(|i| json!({ "version": i["version"], "versionId": i["versionId"] })),
        "direction": direction,
        "deps": rows,
        "warnings": warnings,
        "needsReview": !rows.is_empty() || !warnings.is_empty() || direction != "new",
    }))
}
