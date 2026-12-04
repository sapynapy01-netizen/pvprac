#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod auth;
mod clips;
mod modscan;
mod tuneup;
mod commands;
mod crash;
mod discord;
mod engine;
mod http;
mod java;
mod launcher;
mod meta;
mod modhelper;
mod procstats;
mod pvauth;
mod profiles;
mod servers;
mod stats;
mod store;
mod update;

use std::{io::Write, sync::OnceLock, time::Duration};
use tauri::{Emitter, Listener, Manager, WindowEvent};

/// Appends to <gameDir>/logs/launcher.log. Never panics and never blocks startup (the file is only opened on the first line).
pub fn log(msg: &str) {
    static F: OnceLock<Option<std::sync::Mutex<std::fs::File>>> = OnceLock::new();
    let f = F.get_or_init(|| {
        let dir = store::game_dir().join("logs");
        std::fs::create_dir_all(&dir).ok()?;
        std::fs::OpenOptions::new().create(true).append(true).open(dir.join("launcher.log")).ok().map(std::sync::Mutex::new)
    });
    let line = format!("[{}] {msg}\n", chrono::Utc::now().to_rfc3339());
    if let Some(f) = f { let _ = f.lock().map(|mut f| f.write_all(line.as_bytes())); }
    if std::env::var_os("PVPRAC_DEBUG").is_some() { eprint!("{line}"); }
}

fn main() {
    // "Software" graphics mode (old/buggy GPUs): ask WebView2 not to use the GPU. Must be set before the webview exists.
    // Trim WebView2 background work so the window comes up sooner. Must be set before the webview exists.
    #[cfg(windows)]
    {
        let mut args = String::from("--disable-background-networking --disable-component-update --disable-sync --disable-default-apps --disable-extensions --no-first-run --disable-breakpad --disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection,Translate");
        if store::s_str("graphicsRenderer") == "software" { args.push_str(" --disable-gpu"); }
        std::env::set_var("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS", args);
    }

    tauri::Builder::default()
        // Must be the first plugin: pressing "open PvpRac" again (shortcut, tray, startup entry) brings the window that is already running to the
        // front instead of starting a second launcher.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.show();
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, Some(vec!["--startup"])))
        .invoke_handler(tauri::generate_handler![commands::call])
        .setup(|app| {
            servers::init(app.handle().clone());
            // Create the window ourselves so settings/accounts/profiles ride along as a script: the UI paints with data on frame 1
            // instead of waiting for three round trips to Rust.
            let init = serde_json::json!({
                "settings": store::settings(),
                "accounts": auth::list().iter().map(auth::to_public).collect::<Vec<_>>(),
                "profiles": profiles::list(),
            });
            let script = format!("window.__PVPRAC_INIT__ = {};", init);
            let cfg = app.config().app.windows.first().cloned().expect("main window config");
            // The window stays hidden until the page has painted (the page asks for it with "app:ready"), so it opens fully drawn instead of
            // showing an empty frame first. A launch at Windows startup into the tray is not shown at all, as before.
            let startup_tray = std::env::args().any(|a| a == "--startup") && store::s_str("startupMode") == "tray";
            let mut wb = tauri::WebviewWindowBuilder::from_config(app.handle(), &cfg)?.initialization_script(&script).visible(startup_tray);
            if let Ok(Some(m)) = app.primary_monitor() {
                let sc = m.scale_factor().max(0.5);
                let (mw, mh) = (m.size().width as f64 / sc, m.size().height as f64 / sc);
                wb = wb.inner_size((1640.0f64).min(mw * 0.92).max(1000.0), (930.0f64).min(mh * 0.9).max(600.0)).center();
            }
            wb.build()?;
            if startup_tray {
                if let Some(w) = app.get_webview_window("main") { let _ = w.minimize(); }
            } else {
                // Safety net: if the page never reports in (a script error, a slow disk), the window still appears.
                let hh = app.handle().clone();
                tauri::async_runtime::spawn(async move {
                    tokio::time::sleep(Duration::from_millis(2500)).await;
                    if let Some(w) = hh.get_webview_window("main") { if !w.is_visible().unwrap_or(true) { let _ = w.show(); let _ = w.set_focus(); } }
                });
            }
            // Everything below runs AFTER the window exists, so none of it delays first paint.
            let h = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                tokio::time::sleep(Duration::from_millis(600)).await;
                log("launcher started");
                tauri::async_runtime::spawn(launcher::warm_account());
                launcher::prewarm(h.clone()).await;
                if meta::read_cached_versions().is_none() { if let Ok(u) = meta::list_versions().await { let _ = h.emit("versions:updated", u); } }   // first run only; later runs refresh when the UI asks
            });
            let h2 = app.handle().clone();
            app.listen("launcher:reprewarm", move |_| { let h3 = h2.clone(); tauri::async_runtime::spawn(async move { launcher::prewarm(h3).await; }); });   // the game was closed: load the next one
            tauri::async_runtime::spawn(async { tokio::time::sleep(Duration::from_millis(300)).await; let _ = meta::steve().await; });
            if store::s_bool("discordRpc") { discord::configure(true); }
            Ok(())
        })
        .on_window_event(|win, ev| {
            if let (WindowEvent::CloseRequested { api, .. }, "main") = (ev, win.label()) {
                // Let hosted servers save and stop before the launcher exits (returns at once when none are running).
                api.prevent_close();
                let app = win.app_handle().clone();
                tauri::async_runtime::spawn(async move { servers::stop_all().await; app.exit(0); });
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running PvpRac");
}
