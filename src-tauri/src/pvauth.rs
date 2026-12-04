//! Sign-in for the PvpRac account (Supabase OAuth with PKCE). The system browser does the sign-in and comes back to a
//! one-shot page on this PC (127.0.0.1); the launcher then swaps the returned code for a session. No secret lives here:
//! only the public project URL and publishable key are used, and PKCE ties the code to this launcher.
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;
use tokio::sync::Notify;

static LISTENER: Mutex<Option<TcpListener>> = Mutex::new(None);

fn cancel_signal() -> &'static Notify {
    static N: OnceLock<Notify> = OnceLock::new();
    N.get_or_init(Notify::new)
}

const PAGE: &str = "<!doctype html><html><head><meta charset=\"utf-8\"><title>PvpRac</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0a0a0a;color:#f4f3f5;font:16px 'Segoe UI',Arial,sans-serif;text-align:center}div{padding:32px}h1{font-size:24px;margin:0 0 8px}p{color:#a3a3a3;margin:0}</style></head><body><div><h1>You are signed in</h1><p>You can close this tab and go back to the PvpRac launcher.</p></div></body></html>";

/// Opens the one-shot listener and makes the PKCE pair. Returns { port, verifier, challenge }.
pub async fn start() -> Result<Value, String> {
    // A fixed port (first free one of a short list) so the exact return address can be allowed in Supabase; any free port as a last resort.
    let mut bound: Option<TcpListener> = None;
    for port in 53682u16..=53691 {
        if let Ok(l) = TcpListener::bind(("127.0.0.1", port)).await { bound = Some(l); break; }
    }
    let l = match bound {
        Some(l) => l,
        None => TcpListener::bind(("127.0.0.1", 0)).await.map_err(|e| format!("Could not open the sign-in listener: {e}"))?,
    };
    let port = l.local_addr().map_err(|e| e.to_string())?.port();
    let mut raw = [0u8; 48];
    getrandom::getrandom(&mut raw).map_err(|e| e.to_string())?;
    let verifier = URL_SAFE_NO_PAD.encode(raw);
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()));
    {
        let mut g = LISTENER.lock().map_err(|e| e.to_string())?;
        *g = Some(l);
    }
    Ok(json!({ "port": port, "verifier": verifier, "challenge": challenge }))
}

/// Waits for the browser to come back to /callback and returns its query string (code=... or error=...).
pub async fn wait() -> Result<String, String> {
    let l = {
        let mut g = LISTENER.lock().map_err(|e| e.to_string())?;
        g.take()
    };
    let l = l.ok_or_else(|| "Sign-in was not started.".to_string())?;
    let work = async {
        loop {
            let (mut sock, _) = l.accept().await.map_err(|e| e.to_string())?;
            let mut buf = vec![0u8; 8192];
            let n = match tokio::time::timeout(Duration::from_secs(5), sock.read(&mut buf)).await {
                Ok(Ok(n)) => n,
                _ => continue,
            };
            let req = String::from_utf8_lossy(&buf[..n]).to_string();
            let target = req.lines().next().and_then(|x| x.split_whitespace().nth(1)).unwrap_or("").to_string();
            if let Some(rest) = target.strip_prefix("/callback") {
                let q = rest.trim_start_matches('?').to_string();
                let resp = format!("HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}", PAGE.len(), PAGE);
                let _ = sock.write_all(resp.as_bytes()).await;
                let _ = sock.shutdown().await;
                return Ok::<String, String>(q);
            }
            let _ = sock.write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n").await;
        }
    };
    tokio::select! {
        r = work => r,
        _ = cancel_signal().notified() => Err("Sign-in cancelled.".to_string()),
        _ = tokio::time::sleep(Duration::from_secs(300)) => Err("Sign-in timed out. Try again.".to_string()),
    }
}

pub fn cancel() {
    cancel_signal().notify_waiters();
    if let Ok(mut g) = LISTENER.lock() { *g = None; }
}

/// Swaps the code from the browser for a session (access + refresh token and the user).
pub async fn exchange(url: &str, key: &str, code: &str, verifier: &str) -> Result<Value, String> {
    let host_ok = url.strip_prefix("https://").map(|h| h.ends_with(".supabase.co") && !h.contains('/')).unwrap_or(false);
    if !host_ok { return Err("Unknown sign-in server.".to_string()); }
    let c = reqwest::Client::builder().timeout(Duration::from_secs(20)).build().map_err(|e| e.to_string())?;
    let r = c
        .post(format!("{url}/auth/v1/token?grant_type=pkce"))
        .header("apikey", key)
        .json(&json!({ "auth_code": code, "code_verifier": verifier }))
        .send().await
        .map_err(|e| format!("Could not reach the sign-in server: {e}"))?;
    let status = r.status();
    let v: Value = r.json().await.map_err(|e| e.to_string())?;
    if !status.is_success() {
        let m = v.get("error_description").or_else(|| v.get("msg")).and_then(|x| x.as_str()).unwrap_or("Sign-in failed.");
        return Err(m.to_string());
    }
    Ok(v)
}

fn valid_name(n: &str) -> bool { (3..=16).contains(&n.len()) && n.chars().all(|c| c.is_ascii_alphanumeric() || c == '_') }

/** Finds a player for the friends list. `query` is a UID (Minecraft UUID, with or without dashes) or a premium name. A UID Mojang does not know
 *  belongs to an offline player: it is accepted when `hint` is their name and the name really produces that UID. Answers { uuid, name, premium }. */
pub async fn mc_lookup(query: &str, hint: &str) -> Result<Value, String> {
    let q = query.trim().replace('-', "").to_lowercase();
    if q.len() == 32 && q.chars().all(|c| c.is_ascii_hexdigit()) {
        if let Ok(p) = crate::http::get_json::<Value>(&format!("https://sessionserver.mojang.com/session/minecraft/profile/{q}"), 8000).await {
            if let (Some(id), Some(name)) = (p["id"].as_str(), p["name"].as_str()) {
                return Ok(json!({ "uuid": id, "name": name, "premium": true }));
            }
        }
        let h = hint.trim();
        if h.is_empty() { return Err("needs-name".to_string()); }
        if valid_name(h) && crate::auth::offline_uuid(h) == q { return Ok(json!({ "uuid": q, "name": h, "premium": false })); }
        return Err("That name does not match this UID.".to_string());
    }
    let n = query.trim().trim_start_matches('@');
    if !valid_name(n) { return Err("Paste their UID (like 646017d0-1b07-4dce-bdc4-6fcc406e1d99).".to_string()); }
    match crate::http::get_json::<Value>(&format!("https://api.mojang.com/minecraft/profile/lookup/name/{n}"), 8000).await {
        Ok(p) => match (p["id"].as_str(), p["name"].as_str()) {
            (Some(id), Some(name)) => Ok(json!({ "uuid": id, "name": name, "premium": true })),
            _ => Err("No premium player has that name. Ask them for their UID.".to_string()),
        },
        Err(_) => Err("No premium player has that name. Ask them for their UID.".to_string()),
    }
}
