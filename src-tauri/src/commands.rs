//! One dispatcher that mirrors the old Electron `ipcMain.handle(...)` channel names, so the UI code did not have to change.
use crate::{auth, crash, discord, java, launcher, meta, modhelper, modscan, profiles, pvauth, servers, store};
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_autostart::ManagerExt as _;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

fn s(a: &[Value], i: usize) -> String { a.get(i).and_then(|v| v.as_str()).unwrap_or("").to_string() }
fn b(a: &[Value], i: usize) -> bool { a.get(i).and_then(|v| v.as_bool()).unwrap_or(false) }
fn v(a: &[Value], i: usize) -> Value { a.get(i).cloned().unwrap_or(Value::Null) }
fn ok<T: serde::Serialize>(x: T) -> Result<Value, String> { serde_json::to_value(x).map_err(|e| e.to_string()) }
fn prof(id: &str) -> Result<profiles::Profile, String> { profiles::get(id).ok_or("Profile not found.".into()) }
fn inst(id: &str) -> Result<std::path::PathBuf, String> { Ok(profiles::instance_dir(&prof(id)?.id)) }

#[tauri::command]
pub async fn call(app: AppHandle, channel: String, args: Vec<Value>) -> Result<Value, String> {
    let a = &args[..];
    match channel.as_str() {
        // ---- settings
        "settings:get" => ok(store::settings()),
        "settings:set" => {
            let patch = v(a, 0);
            let r = store::patch_settings(&patch);
            if patch.get("openOnStartup").is_some() {
                let al = app.autolaunch();
                let _ = if r["openOnStartup"] == true { al.enable() } else { al.disable() };
            }
            if patch.get("instantLaunch").is_some() {
                if r["instantLaunch"] == true { tauri::async_runtime::spawn(launcher::prewarm(app.clone())); } else { launcher::drop_prelaunched(); }
            }
            if patch.get("discordRpc").is_some() { discord::configure(r["discordRpc"] == true); }
            ok(r)
        }
        "settings:reset" => { let r = store::reset_defaults(); discord::configure(r["discordRpc"] == true); ok(r) }

        // ---- accounts
        "accounts:list" => ok(auth::list().iter().map(auth::to_public).collect::<Vec<_>>()),
        "accounts:select" => { let r = store::patch_settings(&json!({ "selectedAccount": s(a, 0) })); tauri::async_runtime::spawn(launcher::warm_account()); ok(r) }
        "accounts:remove" => { auth::remove(&s(a, 0)); ok(auth::list().iter().map(auth::to_public).collect::<Vec<_>>()) }
        "accounts:addOffline" => { let acc = auth::create_offline(s(a, 0).trim())?; auth::upsert(acc.clone()); ok(auth::to_public(&acc)) }
        "accounts:loginMicrosoft" => {
            auth::cancel_notify().notify_waiters();
            let acc = if auth::has_custom_app() { match auth::login_with_browser_pkce(&app).await { Ok(a) => a, Err(e) if e.contains("cancelled") => return Err(e), Err(_) => auth::login_with_device_code(&app).await? } } else { auth::login_with_window(&app).await? };
            auth::upsert(acc.clone());
            ok(auth::to_public(&acc))
        }
        "accounts:cancelLogin" => { auth::cancel_notify().notify_waiters(); Ok(Value::Null) }

        // ---- profiles + versions
        "profiles:list" => ok(profiles::list()),
        // Looks at the mods folder of every profile. The window calls this when it opens and whenever it is brought back to the front,
        // so a cheat mod dropped into a folder while the launcher was closed is switched off and reported at once.
        "mods:scanAll" => {
            let (app2, list) = (app.clone(), profiles::list());
            let v = tokio::task::spawn_blocking(move || {
                let (mut jars, mut flagged) = (0u64, 0u64);
                for p in &list {
                    modscan::enforce(&app2, &p.id, &profiles::instance_dir(&p.id));
                    let l = modscan::last_scan();
                    jars += l["jars"].as_u64().unwrap_or(0); flagged += l["flagged"].as_u64().unwrap_or(0);
                }
                modscan::set_last(jars as u32, flagged as u32);
                modscan::last_scan()
            }).await.unwrap_or(json!(null));
            let _ = app.emit("mods:scanned", v.clone());
            ok(v)
        }
        "app:ready" => {
            if let Some(w) = app.get_webview_window("main") { if !w.is_visible().unwrap_or(true) { let _ = w.show(); let _ = w.set_focus(); } }
            ok(Value::Null)
        }
        "options:audit" => ok(crate::tuneup::audit(&profiles::instance_dir(&s(a, 0)))),
        "options:apply" => { let id = s(a, 0); crate::tuneup::apply(&profiles::instance_dir(&id), &s(a, 1), launcher::alive(&id)).map_err(|e| e.to_string()) }
        "options:undo" => { let id = s(a, 0); crate::tuneup::undo(&profiles::instance_dir(&id), launcher::alive(&id)).map_err(|e| e.to_string()) }
        "mods:lastScan" => ok(modscan::last_scan()),
        "profiles:select" => {
            let p = prof(&s(a, 0))?;
            let r = store::patch_settings(&json!({ "profile": p.id }));
            tauri::async_runtime::spawn(launcher::prewarm(app.clone())); // get the newly selected profile ready for an instant Play
            ok(r)
        }
        "profiles:create" => {
            let mut input = v(a, 0);
            if input["loader"] == "fabric" && input["loaderVersion"].as_str().map(|x| x.is_empty()).unwrap_or(true) {
                let vl = match meta::read_cached_versions() { Some(x) => x, None => meta::list_versions().await? };
                let lv = vl["latestLoader"].as_str().ok_or("Could not find a Fabric version. Check your internet connection.")?.to_string();
                input["loaderVersion"] = json!(lv);
            }
            ok(profiles::create(&input)?)
        }
        "profiles:update" => ok(profiles::update(&s(a, 0), &v(a, 1))?),
        "profiles:remove" => { profiles::remove(&s(a, 0), b(a, 1)); Ok(Value::Null) }
        "profiles:repair" => { launcher::clear_state(&inst(&s(a, 0))?); Ok(Value::Null) }
        "profiles:openFolder" => { let d = inst(&s(a, 0))?; let _ = std::fs::create_dir_all(&d); open_path(&app, &d.to_string_lossy()) }
        "profiles:openModsFolder" => { let d = inst(&s(a, 0))?.join("mods"); let _ = std::fs::create_dir_all(&d); open_path(&app, &d.to_string_lossy()) }
        "profiles:duplicate" => ok(profiles::duplicate(&s(a, 0))?),
        "profiles:changeVersion" => ok(profiles::change_version(&s(a, 0), &s(a, 1), a.get(2).and_then(|x| x.as_str()).map(String::from)).await?),
        "profiles:shareCode" => ok(profiles::export_code(&s(a, 0))?),
        "profiles:importCode" => ok(profiles::import_code(&s(a, 0)).await?),
        "worlds:list" => ok(profiles::worlds(&s(a, 0))),
        "news:list" => ok(meta::news().await),
        "worlds:all" => ok(profiles::all_worlds()),
        "worlds:copy" => ok(profiles::copy_worlds(&s(a, 0), &v(a, 1))?),
        "browse:toggle" => { meta::set_enabled(&inst(&s(a, 0))?, &s(a, 1), b(a, 2))?; Ok(Value::Null) }
        "browse:updateAll" => { let p = prof(&s(a, 0))?; ok(meta::update_all(&profiles::instance_dir(&p.id), &p.mc_version, &p.loader).await) }
        "versions:list" => {
            if let Some(cached) = meta::read_cached_versions() {
                // Serve the saved list instantly; refresh in the background.
                let app2 = app.clone();
                tauri::async_runtime::spawn(async move { if let Ok(u) = meta::list_versions().await { let _ = app2.emit("versions:updated", u); } });
                ok(cached)
            } else { ok(meta::list_versions().await?) }
        }

        // ---- browse (Modrinth)
        "browse:search" => {
            let o = v(a, 0);
            let p = prof(o["profileId"].as_str().unwrap_or(""))?;
            ok(meta::search(&o, &p.mc_version, &p.loader).await?)
        }
        "browse:plan" => {
            let o = v(a, 0);
            let p = prof(o["profileId"].as_str().unwrap_or(""))?;
            if p.loader == "vanilla" { return Err("Mods need Fabric. Create a Fabric profile first.".into()); }
            ok(modhelper::plan(&profiles::instance_dir(&p.id), &o, &p.mc_version, &p.loader).await?)
        }
        "browse:versions" => {
            let o = v(a, 0);
            let p = prof(o["profileId"].as_str().unwrap_or(""))?;
            ok(modhelper::versions(o["ref"].as_str().unwrap_or(""), "mod", &p.mc_version, &p.loader).await?)
        }
        "browse:install" => {
            let o = v(a, 0);
            let p = prof(o["profileId"].as_str().unwrap_or(""))?;
            let ty = o["type"].as_str().unwrap_or("mod");
            if ty == "mod" && p.loader == "vanilla" { return Err("Mods need Fabric. Create a Fabric profile first.".into()); }
            let dir = profiles::instance_dir(&p.id);
            let r = o["ref"].as_str().unwrap_or("");
            let pick = o["versionId"].as_str();
            match o["deps"].as_array() {
                // The player reviewed the required mods and chose which to add: install exactly those.
                Some(chosen) => {
                    let mut done = meta::install_project(&dir, r, ty, &p.mc_version, &p.loader, false, 0, pick, false).await?;
                    let mut failed: Vec<String> = Vec::new();
                    for d in chosen.iter().filter_map(|x| x.as_str()) {
                        match meta::install_project(&dir, d, "mod", &p.mc_version, &p.loader, true, 1, None, true).await {
                            Ok(mut x) => done.append(&mut x),
                            Err(e) => failed.push(format!("{d}: {e}")),
                        }
                    }
                    for e in o["enable"].as_array().cloned().unwrap_or_default().iter().filter_map(|x| x.as_str()) { let _ = meta::set_enabled(&dir, e, true); }
                    if !failed.is_empty() { return Err(format!("Installed the mod, but couldn't add: {}", failed.join("; "))); }
                    ok(done)
                }
                None => ok(meta::install_project(&dir, r, ty, &p.mc_version, &p.loader, false, 0, pick, true).await?),
            }
        }
        "crash:analyze" => ok(crash::analyze(&s(a, 0), b(a, 1)).await?),
        "crash:apply" => ok(crash::apply(&s(a, 0), &v(a, 1)).await?),
        "setup:status" => {
            let p = prof(&s(a, 0))?;
            let root = store::game_dir();
            let major = store::read_json::<Value>(&root.join("versions").join(&p.mc_version).join(format!("{}.json", p.mc_version)))
                .and_then(|j| j["javaVersion"]["majorVersion"].as_u64()).map(|m| m as u32);
            let java_ready = major.map(|m| java::installed(&root, m)).unwrap_or(false);
            ok(json!({ "javaMajor": major, "javaReady": java_ready, "gameReady": launcher::is_prepared(&p) }))
        }
        "setup:prepare" => { tauri::async_runtime::spawn(launcher::prewarm(app.clone())); Ok(Value::Null) }
        "app:installUpdate" => { crate::update::install(app.clone()).await?; Ok(Value::Null) }
        "app:checkUpdate" => Ok(crate::update::check().await),
        "browse:installed" => {
            let d = inst(&s(a, 0))?;
            // Cheat clients put into the mods folder (by hand or from a download) are switched off the moment the list is read.
            { let (app2, pid, d2) = (app.clone(), s(a, 0), d.clone()); let _ = tokio::task::spawn_blocking(move || modscan::enforce(&app2, &pid, &d2)).await; }
            meta::backfill_icons(&d).await; ok(meta::list_installed(&d))
        }
        "browse:remove" => { meta::remove_installed(&inst(&s(a, 0))?, &s(a, 1))?; Ok(Value::Null) }

        // ---- logs
        "logs:get" => ok(meta::redact(&meta::tail_file(&inst(&s(a, 0))?.join("logs").join("latest.log"), 200_000), None)),
        "logs:upload" => {
            let game = meta::tail_file(&inst(&s(a, 0))?.join("logs").join("latest.log"), 600_000);
            let launcher_log = meta::tail_file(&store::game_dir().join("logs").join("launcher.log"), 100_000);
            let name = auth::get(&store::s_str("selectedAccount")).map(|x| x.name);
            ok(meta::upload_log(&meta::redact(&format!("{launcher_log}\n\n----- latest.log -----\n{game}"), name.as_deref())).await?)
        }

        // ---- game
        "game:launch" => {
            let id = s(a, 0);
            let p = prof(&id)?;
            if store::s_bool("showGameLog") && store::s_str("consoleOnLaunch") != "off" { launcher::open_log_window(&app, &id, &p.name); }
            tauri::async_runtime::spawn(launcher::start_game(app.clone(), id, false));
            Ok(Value::Null)
        }
        "game:launchAnother" => { let id = s(a, 0); tauri::async_runtime::spawn(launcher::start_game(app.clone(), id, true)); Ok(Value::Null) }
        "gamelog:export" => {
            let id = s(a, 0);
            let text = meta::redact(&launcher::get_log(&id).join("\n"), None);
            let dir = store::game_dir().join("logs");
            let _ = std::fs::create_dir_all(&dir);
            let file = dir.join(format!("console-{}-{}.log", id, chrono::Local::now().format("%Y%m%d-%H%M%S")));
            std::fs::write(&file, text).map_err(|e| e.to_string())?;
            open_path(&app, &dir.to_string_lossy())
        }
        // ---- clips
        "clips:list" => ok(crate::clips::list(&app)),
        "clips:delete" => { crate::clips::delete(&s(a, 0))?; Ok(Value::Null) }
        "clips:setTrim" => { let (st, en) = (v(a, 1).as_f64(), v(a, 2).as_f64()); crate::clips::set_trim(&s(a, 0), st, en)?; Ok(Value::Null) }
        "clips:openFolder" => { let d = crate::clips::dir(); let _ = std::fs::create_dir_all(&d); open_path(&app, &d.to_string_lossy()) }
        "stats:get" => ok(crate::stats::get(&s(a, 0))),
        "stats:import" => ok(crate::stats::import(&s(a, 0), v(a, 1))),
        "game:kill" => { launcher::kill_game(&s(a, 0)); Ok(Value::Null) }
        "gamelog:get" => ok(launcher::get_log(&s(a, 0))),
        "gamelog:open" => { let id = s(a, 0); let name = profiles::get(&id).map(|p| p.name).unwrap_or(id.clone()); launcher::open_log_window(&app, &id, &name); Ok(Value::Null) }
        "skin:forget" => { let o = v(a, 0); meta::forget_skin(o["type"].as_str().unwrap_or("offline"), o["uuid"].as_str().unwrap_or(""), o["name"].as_str().unwrap_or(""), a.get(1).and_then(|x| x.as_bool()).unwrap_or(false)); Ok(Value::Null) }
        "skin:get" => { let o = v(a, 0); ok(meta::fetch_skin(o["type"].as_str().unwrap_or("offline"), o["uuid"].as_str().unwrap_or(""), o["name"].as_str().unwrap_or("")).await) }

        // ---- info, dialogs, shell
        "system:info" => ok(json!({
            "customMsApp": auth::has_custom_app(), "totalMemMb": total_mem_mb(), "defaultGameDir": store::default_root().to_string_lossy(),
            "platform": if cfg!(windows) { "win32" } else if cfg!(target_os = "macos") { "darwin" } else { "linux" }, "appVersion": env!("CARGO_PKG_VERSION") })),
        "dialog:pickDirectory" => {
            let app2 = app.clone();
            let r = tokio::task::spawn_blocking(move || app2.dialog().file().blocking_pick_folder()).await.map_err(|e| e.to_string())?;
            ok(r.and_then(|p| p.into_path().ok()).map(|p| p.to_string_lossy().to_string()))
        }
        "shell:openPath" => open_path(&app, &s(a, 0)),
        "shell:openLogs" => open_path(&app, &store::game_dir().join("logs").to_string_lossy()),
        "discord:user" => { let r = tokio::task::spawn_blocking(discord::local_user).await.map_err(|e| e.to_string())?; ok(r) }
        // ---- PvpRac account sign-in (Supabase, PKCE)
        "pvauth:start" => ok(pvauth::start().await?),
        "pvauth:wait" => ok(pvauth::wait().await?),
        "relay:post" => ok(pvauth::relay_post(&s(a, 0), &s(a, 1)).await?),
        "relay:upload" => ok(pvauth::relay_upload(&s(a, 0), &s(a, 1)).await?),
        "relay:download" => ok(pvauth::relay_download(&s(a, 0)).await?),
        "relay:poll" => ok(pvauth::relay_poll(&v(a, 0), &s(a, 1)).await?),
        "pvauth:cancel" => { pvauth::cancel(); Ok(Value::Null) }
        "pvauth:exchange" => ok(pvauth::exchange(&s(a, 0), &s(a, 1), &s(a, 2), &s(a, 3)).await?),
        "shell:openExternal" => { let u = s(a, 0); if u.starts_with("https://") { let _ = app.opener().open_url(u, None::<&str>); } Ok(Value::Null) }

        // ---- window chrome
        "win:minimize" => { if let Some(w) = app.get_webview_window("main") { let _ = w.minimize(); } Ok(Value::Null) }
        "win:toggleMaximize" => { if let Some(w) = app.get_webview_window("main") { let _ = if w.is_maximized().unwrap_or(false) { w.unmaximize() } else { w.maximize() }; } Ok(Value::Null) }
        "win:close" => { if let Some(w) = app.get_webview_window("main") { let _ = w.close(); } Ok(Value::Null) }

        c if c.starts_with("srv:") => server_call(&app, c, a).await,
        other => Err(format!("Unknown call: {other}")),
    }
}

async fn server_call(app: &AppHandle, ch: &str, a: &[Value]) -> Result<Value, String> {
    let id = s(a, 0);
    match ch {
        "srv:list" => ok(json!({ "servers": servers::list(), "states": servers::states() })),
        "srv:versions" => ok(servers::versions(&s(a, 0), b(a, 1)).await?),
        "srv:create" => ok(servers::create(&v(a, 0))?),
        "srv:update" => ok(servers::update(&id, &v(a, 1))?),
        "srv:remove" => { servers::remove(&id)?; Ok(Value::Null) }
        "srv:retrySetup" => { servers::retry_setup(&id).await?; Ok(Value::Null) }
        "srv:changeVersion" => { servers::change_version(&id, &s(a, 1), &s(a, 2)).await?; Ok(Value::Null) }
        "srv:start" => { servers::start(&id).await?; Ok(Value::Null) }
        "srv:stop" => { servers::stop(&id); Ok(Value::Null) }
        "srv:restart" => { servers::restart(&id).await?; Ok(Value::Null) }
        "srv:kill" => { servers::kill(&id); Ok(Value::Null) }
        "srv:command" => { servers::command(&id, &s(a, 1)); Ok(Value::Null) }
        "srv:log" => ok(servers::log_of(&id)),
        "srv:metrics" => servers::metrics(&id).await,
        "srv:files:list" => { servers::list_dir(&id, &s(a, 1)) }
        "srv:files:read" => { ok(servers::read_text(&id, &s(a, 1))?) }
        "srv:files:write" => { servers::write_text(&id, &s(a, 1), &s(a, 2))?; Ok(Value::Null) }
        "srv:files:delete" => { servers::delete_entry(&id, &s(a, 1))?; Ok(Value::Null) }
        "srv:files:rename" => { servers::rename_entry(&id, &s(a, 1), &s(a, 2))?; Ok(Value::Null) }
        "srv:files:add" => {
            let exts: Vec<String> = a.get(2).and_then(|x| x.as_array()).map(|x| x.iter().filter_map(|e| e.as_str().map(String::from)).collect()).unwrap_or_default();
            let app2 = app.clone();
            let picked = tokio::task::spawn_blocking(move || {
                let mut d = app2.dialog().file();
                if !exts.is_empty() { let refs: Vec<&str> = exts.iter().map(|e| e.as_str()).collect(); d = d.add_filter("Files", &refs); }
                d.blocking_pick_files()
            }).await.map_err(|e| e.to_string())?;
            let paths: Vec<std::path::PathBuf> = picked.unwrap_or_default().into_iter().filter_map(|p| p.into_path().ok()).collect();
            if !paths.is_empty() { servers::add_files(&id, &s(a, 1), &paths)?; }
            ok(paths.len())
        }
        "srv:files:download" => ok(servers::download_into(&id, &s(a, 1), &s(a, 2)).await?),
        "srv:openFolder" => { let rel = s(a, 1); let d = if rel.is_empty() { servers::server_dir(&id) } else { servers::server_dir(&id).join(rel) }; open_path(app, &d.to_string_lossy()) }
        "srv:props:get" => ok(servers::get_props(&id)),
        "srv:props:set" => { ok(servers::set_server_prop(&id, &s(a, 1), &s(a, 2))?) }
        "srv:backups:list" => Ok(servers::list_backups(&id)),
        "srv:backups:create" => { ok(servers::create_backup(&id).await?) }
        "srv:backups:restore" => { servers::restore_backup(&id, &s(a, 1)).await?; Ok(Value::Null) }
        "srv:backups:delete" => { servers::delete_backup(&id, &s(a, 1))?; Ok(Value::Null) }
        "srv:address" => {
            // Connecting a UDP socket sends nothing; it just lets the OS pick the LAN interface.
            let lan = std::net::UdpSocket::bind("0.0.0.0:0").ok().and_then(|sk| { sk.connect("8.8.8.8:80").ok()?; sk.local_addr().ok() }).map(|ad| ad.ip().to_string());
            ok(json!({ "lan": lan }))
        }
        other => Err(format!("Unknown call: {other}")),
    }
}

fn open_path(app: &AppHandle, p: &str) -> Result<Value, String> {
    app.opener().open_path(p, None::<&str>).map_err(|e| e.to_string())?;
    Ok(json!(""))
}

#[cfg(windows)]
pub fn total_mem_mb() -> u64 {
    #[repr(C)] struct MemStatus { len: u32, load: u32, total_phys: u64, avail_phys: u64, total_page: u64, avail_page: u64, total_virt: u64, avail_virt: u64, avail_ext: u64 }
    extern "system" { fn GlobalMemoryStatusEx(b: *mut MemStatus) -> i32; }
    let mut m = MemStatus { len: std::mem::size_of::<MemStatus>() as u32, load: 0, total_phys: 0, avail_phys: 0, total_page: 0, avail_page: 0, total_virt: 0, avail_virt: 0, avail_ext: 0 };
    unsafe { GlobalMemoryStatusEx(&mut m); }
    m.total_phys / 1_048_576
}
#[cfg(target_os = "linux")]
pub fn total_mem_mb() -> u64 {
    std::fs::read_to_string("/proc/meminfo").ok().and_then(|t| t.lines().find(|l| l.starts_with("MemTotal:")).and_then(|l| l.split_whitespace().nth(1).and_then(|k| k.parse::<u64>().ok()))).map(|k| k / 1024).unwrap_or(8192)
}
#[cfg(target_os = "macos")]
pub fn total_mem_mb() -> u64 {
    std::process::Command::new("sysctl").args(["-n", "hw.memsize"]).output().ok().and_then(|o| String::from_utf8_lossy(&o.stdout).trim().parse::<u64>().ok()).map(|b| b / 1_048_576).unwrap_or(8192)
}
