//! "Update available" check against GitHub Releases. Set REPO to your own "owner/name".
use serde_json::{json, Value};

pub const REPO: &str = "sapynapy01-netizen/pvprac";

fn newer(a: &str, b: &str) -> bool {
    let p = |s: &str| s.trim_start_matches('v').split('.').map(|x| x.chars().take_while(|c| c.is_ascii_digit()).collect::<String>().parse::<u64>().unwrap_or(0)).collect::<Vec<_>>();
    let (x, y) = (p(a), p(b));
    for i in 0..x.len().max(y.len()) { let (m, n) = (x.get(i).copied().unwrap_or(0), y.get(i).copied().unwrap_or(0)); if m != n { return m > n; } }
    false
}

pub async fn check() -> Value {
    let cur = env!("CARGO_PKG_VERSION");
    if REPO.starts_with("YOUR_") { return json!({ "available": false, "current": cur }); }
    let Ok(r) = crate::http::get_json::<Value>(&format!("https://api.github.com/repos/{REPO}/releases/latest"), 6_000).await else { return json!({ "available": false, "current": cur }) };
    let tag = r["tag_name"].as_str().unwrap_or("");
    let asset = r["assets"].as_array().and_then(|a| a.iter().find(|x| x["name"].as_str().map(|n| n.ends_with(".exe")).unwrap_or(false))).and_then(|x| x["browser_download_url"].as_str());
    json!({ "available": !tag.is_empty() && newer(tag, cur), "current": cur, "version": tag.trim_start_matches('v'),
            "url": asset.or(r["html_url"].as_str()), "notes": r["body"] })
}

/// Downloads the newest installer from the release and runs it in "update" mode (progress window, relaunches the launcher), then quits.
pub async fn install(app: tauri::AppHandle) -> Result<(), String> {
    #[cfg(not(windows))]
    { let _ = app; return Err("Automatic updates are only available on Windows.".into()); }
    #[cfg(windows)]
    {
        let r = crate::http::get_json::<Value>(&format!("https://api.github.com/repos/{REPO}/releases/latest"), 8_000).await?;
        let url = r["assets"].as_array().and_then(|a| a.iter().find(|x| x["name"].as_str().map(|n| n.ends_with("-setup.exe")).unwrap_or(false)))
            .and_then(|x| x["browser_download_url"].as_str()).ok_or("The release has no installer file.")?.to_string();
        let dest = std::env::temp_dir().join("pvprac-launcher-update.exe");
        crate::http::download_file(&url, &dest, &crate::http::DlOpts::default()).await?;
        crate::servers::stop_all().await;

        // The running launcher's own .exe is locked while this process is alive, so the silent install (/S, the real
        // NSIS switch - the old code sent made-up flags the installer ignored, which is why nothing happened) has to run
        // AFTER we exit, then relaunch us. A tiny detached `cmd` does the waiting; `app.exit(0)` below starts the clock.
        let app_exe = std::env::current_exe().map_err(|e| e.to_string())?;
        let script = format!(
            "@echo off\r\n:wait\r\ntasklist /fi \"PID eq {pid}\" | find \"{pid}\" >nul && (timeout /t 1 /nobreak >nul & goto wait)\r\n\"{inst}\" /S\r\nstart \"\" \"{app}\"\r\ndel \"%~f0\"\r\n",
            pid = std::process::id(), inst = dest.to_string_lossy(), app = app_exe.to_string_lossy());
        let bat = std::env::temp_dir().join("pvprac-update.bat");
        std::fs::write(&bat, script).map_err(|e| e.to_string())?;
        #[cfg(windows)] use std::os::windows::process::CommandExt as _;
        let mut cmd = std::process::Command::new("cmd");
        cmd.args(["/c", "start", "/min", "", &bat.to_string_lossy()]);
        #[cfg(windows)] { cmd.creation_flags(0x0800_0000); } // CREATE_NO_WINDOW
        cmd.spawn().map_err(|e| e.to_string())?;
        app.exit(0);
        Ok(())
    }
}
