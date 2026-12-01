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
        let asset = r["assets"].as_array().and_then(|a| a.iter().find(|x| x["name"].as_str().map(|n| n.ends_with("-setup.exe") && n.contains("x64")).unwrap_or(false)))
            .ok_or("The release has no 64-bit Windows installer.")?;
        let url = asset["browser_download_url"].as_str().ok_or("The installer has no download link.")?.to_string();
        // Integrity: GitHub publishes a SHA-256 for every uploaded asset. Refuse to run an installer we cannot verify.
        let digest = asset["digest"].as_str().and_then(|d| d.strip_prefix("sha256:")).filter(|d| d.len() == 64 && d.chars().all(|c| c.is_ascii_hexdigit()))
            .ok_or("GitHub did not provide a checksum for this installer, so it was not installed. Download it manually from the release page.")?.to_string();
        let dest = std::env::temp_dir().join("pvprac-launcher-update.exe");
        let _ = std::fs::remove_file(&dest);
        let opts = crate::http::DlOpts { hash: Some(crate::http::Hash { alg: "sha256", hex: digest }), ..Default::default() };
        crate::http::download_file(&url, &dest, &opts).await.map_err(|e| if e.contains("Checksum") { "The downloaded installer did not match its published checksum and was discarded.".to_string() } else { format!("Update download failed: {e}") })?;
        crate::servers::stop_all().await;

        // The running launcher's own .exe is locked while this process is alive, so the silent install (/S, the real
        // NSIS switch) has to run AFTER we exit, then relaunch us. A short, fixed delay is used instead of polling for
        // our PID to disappear: a `tasklist | find` poll is sensitive to locale and to special characters (spaces,
        // parentheses) in the temp path, and a previous version of this script broke exactly that way, leaving a
        // visible cmd window stuck on "no such batch found". `app.exit(0)` below starts the clock; this process also
        // never runs through `start`, so no extra console window is ever created for it.
        let app_exe = std::env::current_exe().map_err(|e| e.to_string())?;
        let script = format!(
            "@echo off\r\nping -n 4 127.0.0.1 >nul\r\n\"{inst}\" /S\r\nstart \"\" \"{app}\"\r\n(goto) 2>nul & del \"%~f0\"\r\n",
            inst = dest.to_string_lossy(), app = app_exe.to_string_lossy());
        let bat = std::env::temp_dir().join("pvprac-update.bat");
        std::fs::write(&bat, script).map_err(|e| e.to_string())?;
        #[cfg(windows)] use std::os::windows::process::CommandExt as _;
        let mut cmd = std::process::Command::new("cmd");
        cmd.args(["/c", &bat.to_string_lossy()]).stdin(std::process::Stdio::null()).stdout(std::process::Stdio::null()).stderr(std::process::Stdio::null());
        #[cfg(windows)] { cmd.creation_flags(0x0800_0000 | 0x0000_0200); } // CREATE_NO_WINDOW | CREATE_NEW_PROCESS_GROUP. (DETACHED_PROCESS must not be combined with CREATE_NO_WINDOW: it makes cmd open its own visible console.)
        cmd.spawn().map_err(|e| e.to_string())?;
        app.exit(0);
        Ok(())
    }
}
