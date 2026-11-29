//! Accounts (offline + Microsoft/premium). Microsoft chain: MS token -> Xbox Live -> XSTS -> Minecraft services.
use crate::{http::client, store};
use md5::{Digest as _, Md5};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{sync::{Mutex, OnceLock}, time::Duration};
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_opener::OpenerExt;
use tokio::sync::Notify;

const MS_CLIENT_ID: &str = match option_env!("PVPRAC_MS_CLIENT_ID") { Some(v) => v, None => "" };

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct StoredAccount {
    pub id: String,
    #[serde(rename = "type")]
    pub kind: String,                 // "msa" | "offline"
    pub name: String,
    pub uuid: String,
    #[serde(skip_serializing_if = "Option::is_none")] pub via: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")] pub refresh_token: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")] pub mc_token: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")] pub mc_expires_at: Option<i64>,
}

pub fn to_public(a: &StoredAccount) -> Value { json!({ "id": a.id, "type": a.kind, "name": a.name, "uuid": a.uuid }) }

// ---------- storage ----------
fn file() -> std::path::PathBuf { store::user_dir().join("accounts.json") }
fn lock() -> &'static Mutex<()> { static L: OnceLock<Mutex<()>> = OnceLock::new(); L.get_or_init(|| Mutex::new(())) }

pub fn list() -> Vec<StoredAccount> { store::read_json(&file()).unwrap_or_default() }
pub fn get(id: &str) -> Option<StoredAccount> { list().into_iter().find(|a| a.id == id) }
fn save(list: &[StoredAccount]) { let _ = store::atomic_write(&file(), serde_json::to_string(list).unwrap_or_default().as_bytes()); }

pub fn upsert(acc: StoredAccount) {
    let _g = lock().lock().unwrap();
    let mut l: Vec<_> = list().into_iter().filter(|a| a.id != acc.id).collect();
    let id = acc.id.clone();
    l.push(acc);
    save(&l);
    store::patch_settings(&json!({ "selectedAccount": id }));
}

pub fn remove(id: &str) {
    let _g = lock().lock().unwrap();
    let l: Vec<_> = list().into_iter().filter(|a| a.id != id).collect();
    save(&l);
    if store::settings()["selectedAccount"] == id { store::patch_settings(&json!({ "selectedAccount": l.first().map(|a| a.id.clone()) })); }
}

// ---------- offline ----------
/// Same UUID the vanilla server derives in offline mode: MD5("OfflinePlayer:<name>"), version 3.
pub fn offline_uuid(name: &str) -> String {
    let mut h: [u8; 16] = Md5::digest(format!("OfflinePlayer:{name}").as_bytes()).into();
    h[6] = (h[6] & 0x0f) | 0x30;
    h[8] = (h[8] & 0x3f) | 0x80;
    hex::encode(h)
}

pub fn create_offline(name: &str) -> Result<StoredAccount, String> {
    if !(3..=16).contains(&name.len()) || !name.chars().all(|c| c.is_ascii_alphanumeric() || c == '_') {
        return Err("Use 3 to 16 letters, numbers or underscores.".into());
    }
    let uuid = offline_uuid(name);
    Ok(StoredAccount { id: format!("offline-{uuid}"), kind: "offline".into(), name: name.into(), uuid, ..Default::default() })
}

// ---------- microsoft ----------
pub fn has_custom_app() -> bool { !MS_CLIENT_ID.trim().is_empty() && !MS_CLIENT_ID.starts_with("YOUR") }

const LIVE_ID: &str = "00000000402b5328";
const LIVE_DEVICE_ID: &str = "00000000441cc96b";
const LIVE_DEVICE: &str = "https://login.live.com/oauth20_connect.srf";
const LIVE_AUTH: &str = "https://login.live.com/oauth20_authorize.srf";
const LIVE_TOKEN: &str = "https://login.live.com/oauth20_token.srf";
const LIVE_REDIRECT: &str = "https://login.live.com/oauth20_desktop.srf";
const LIVE_SCOPE: &str = "service::user.auth.xboxlive.com::MBI_SSL";
const AAD_BASE: &str = "https://login.microsoftonline.com/consumers/oauth2/v2.0";
const AAD_SCOPE: &str = "XboxLive.signin offline_access";

fn xsts_error(code: i64) -> Option<&'static str> {
    Some(match code {
        2148916233 => "This Microsoft account has no Xbox profile. Sign in at minecraft.net once to create one.",
        2148916235 => "Xbox Live is not available in your country or region.",
        2148916236 | 2148916237 => "This account needs adult verification on the Xbox website.",
        2148916238 => "This is a child account. Add it to a Microsoft family group, then try again.",
        _ => return None,
    })
}

struct PostErr { msg: String, code: Option<String> }

async fn post(url: &str, body: Value, form: bool) -> Result<Value, PostErr> {
    let req = client().post(url).header("Accept", "application/json").timeout(Duration::from_secs(20));
    let req = if form {
        let pairs: Vec<(String, String)> = body.as_object().unwrap().iter().map(|(k, v)| (k.clone(), v.as_str().unwrap_or("").to_string())).collect();
        req.form(&pairs)
    } else { req.json(&body) };
    let res = req.send().await.map_err(|e| PostErr { msg: e.to_string(), code: None })?;
    let ok = res.status().is_success();
    let status = res.status().as_u16();
    let data: Value = res.json().await.unwrap_or(Value::Null);
    let err = data["error"].as_str().map(String::from);
    if !ok && err.as_deref() != Some("authorization_pending") {
        if let Some(m) = data["XErr"].as_i64().and_then(xsts_error) { return Err(PostErr { msg: m.into(), code: None }); }
        return Err(PostErr { msg: data["error_description"].as_str().map(String::from).unwrap_or(format!("Sign-in request failed ({status}).")), code: err });
    }
    Ok(data)
}
fn pe(e: PostErr) -> String { e.msg }

struct MsTokens { access: String, refresh: String }
fn tokens(v: &Value) -> Result<MsTokens, String> {
    Ok(MsTokens { access: v["access_token"].as_str().ok_or("Microsoft did not return a token.")?.into(), refresh: v["refresh_token"].as_str().unwrap_or("").into() })
}

fn authorize_url() -> String {
    format!("{LIVE_AUTH}?client_id={LIVE_ID}&response_type=code&redirect_uri={}&scope={}&prompt=select_account",
        urlenc(LIVE_REDIRECT), urlenc(LIVE_SCOPE))
}
fn pdec(s: &str) -> String {
    let b = s.as_bytes(); let mut out = Vec::with_capacity(b.len()); let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() + 0 && i + 2 <= b.len() - 1 { if let Ok(v) = u8::from_str_radix(&s[i + 1..i + 3], 16) { out.push(v); i += 3; continue; } }
        out.push(if b[i] == b'+' { b' ' } else { b[i] }); i += 1;
    }
    String::from_utf8_lossy(&out).to_string()
}
fn urlenc(s: &str) -> String {
    s.bytes().map(|b| if b.is_ascii_alphanumeric() || b"-_.~".contains(&b) { (b as char).to_string() } else { format!("%{b:02X}") }).collect()
}

pub fn cancel_notify() -> &'static Notify { static N: OnceLock<Notify> = OnceLock::new(); N.get_or_init(Notify::new) }

/// Opens Microsoft's own sign-in page in a window and waits for the redirect that carries the login code.
pub async fn login_with_window(app: &AppHandle) -> Result<StoredAccount, String> {
    let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel::<Result<String, String>>();
    let tx_nav = tx.clone();
    let url: tauri::Url = authorize_url().parse().map_err(|_| "Bad sign-in URL".to_string())?;
    let mut b = WebviewWindowBuilder::new(app, "msa-login", WebviewUrl::External(url))
        .title("Sign in to Microsoft").inner_size(640.0, 840.0).center()
        .on_navigation(move |u| {
            if u.as_str().starts_with(LIVE_REDIRECT) {
                let code = u.query_pairs().find(|(k, _)| k == "code").map(|(_, v)| v.to_string());
                let err = u.query_pairs().find(|(k, _)| k == "error_description" || k == "error").map(|(_, v)| v.to_string());
                let _ = tx_nav.send(match code { Some(c) => Ok(c), None => Err(err.unwrap_or("Sign-in was not completed.".into())) });
                return false;
            }
            true
        });
    if let Some(main) = app.get_webview_window("main") { b = b.parent(&main).map_err(|e| e.to_string())?; }
    let win = b.build().map_err(|e| e.to_string())?;
    let tx_close = tx.clone();
    win.on_window_event(move |e| { if matches!(e, tauri::WindowEvent::Destroyed) { let _ = tx_close.send(Err("Sign-in cancelled.".into())); } });

    let result = tokio::select! {
        r = rx.recv() => r.unwrap_or(Err("Sign-in cancelled.".into())),
        _ = cancel_notify().notified() => Err("Sign-in cancelled.".into()),
    };
    let _ = win.destroy();
    let code = result?;
    let v = post(LIVE_TOKEN, json!({ "client_id": LIVE_ID, "code": code, "grant_type": "authorization_code", "redirect_uri": LIVE_REDIRECT, "scope": LIVE_SCOPE }), true).await.map_err(pe)?;
    build_account(tokens(&v)?, "live").await
}

/// Sign in through the player's own browser (where their Microsoft account is usually already signed in).
/// The launcher opens the page with the code filled in, then waits for the approval.
pub async fn login_with_browser(app: &AppHandle) -> Result<StoredAccount, String> {
    let dc = post(LIVE_DEVICE, json!({ "client_id": LIVE_DEVICE_ID, "scope": LIVE_SCOPE, "response_type": "device_code" }), true).await.map_err(pe)?;
    let code = dc["user_code"].as_str().ok_or("Microsoft did not return a sign-in code.")?.to_string();
    let base = dc["verification_uri"].as_str().unwrap_or("https://login.live.com/oauth20_remoteconnect.srf").to_string();
    let url = format!("{base}?otc={}", urlenc(&code));
    let _ = app.emit("auth:deviceCode", json!({ "userCode": code, "verificationUri": base }));
    let _ = app.opener().open_url(url, None::<&str>);
    let device = dc["device_code"].as_str().unwrap_or("").to_string();
    let deadline = std::time::Instant::now() + Duration::from_secs(dc["expires_in"].as_u64().unwrap_or(900));
    let mut interval = dc["interval"].as_u64().unwrap_or(5).max(3);
    while std::time::Instant::now() < deadline {
        tokio::select! {
            _ = tokio::time::sleep(Duration::from_secs(interval)) => {}
            _ = cancel_notify().notified() => return Err("Sign-in cancelled.".into()),
        }
        match post(LIVE_TOKEN, json!({ "grant_type": "urn:ietf:params:oauth:grant-type:device_code", "client_id": LIVE_DEVICE_ID, "device_code": device }), true).await {
            Ok(v) if v["access_token"].is_string() => return build_account(tokens(&v)?, "livedc").await,
            Ok(_) => continue,
            Err(e) => match e.code.as_deref() {
                Some("authorization_pending") => continue,
                Some("slow_down") => { interval += 5; continue; }
                _ => return Err(e.msg),
            },
        }
    }
    Err("The sign-in code expired. Try again.".into())
}

/// Standard browser sign-in (authorization code + PKCE). The browser opens Microsoft's account picker, then redirects back to a
/// short-lived local page. Needs an Azure app id approved for Minecraft (PVPRAC_MS_CLIENT_ID).
pub async fn login_with_browser_pkce(app: &AppHandle) -> Result<StoredAccount, String> {
    use base64::Engine as _;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    let b64 = base64::engine::general_purpose::URL_SAFE_NO_PAD;
    let rnd = |n: usize| -> Result<String, String> { let mut v = vec![0u8; n]; getrandom::getrandom(&mut v).map_err(|e| e.to_string())?; Ok(b64.encode(v)) };
    let (verifier, state) = (rnd(48)?, rnd(16)?);
    let challenge = b64.encode(<sha2::Sha256 as sha2::Digest>::digest(verifier.as_bytes()));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.map_err(|e| e.to_string())?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    let redirect = format!("http://localhost:{port}/auth/microsoft");
    let url = format!("{AAD_BASE}/authorize?client_id={}&response_type=code&redirect_uri={}&scope={}&response_mode=query&prompt=select_account&code_challenge={challenge}&code_challenge_method=S256&state={state}",
        MS_CLIENT_ID, urlenc(&redirect), urlenc(AAD_SCOPE));
    let _ = app.opener().open_url(url, None::<&str>);
    let wait = async {
        loop {
            let (mut sock, _) = listener.accept().await.map_err(|e| e.to_string())?;
            let mut buf = vec![0u8; 8192];
            let n = tokio::time::timeout(Duration::from_secs(5), sock.read(&mut buf)).await.ok().and_then(|r| r.ok()).unwrap_or(0);
            let req = String::from_utf8_lossy(&buf[..n]).to_string();
            let target = req.lines().next().and_then(|l| l.split_whitespace().nth(1)).unwrap_or("").to_string();
            if !target.starts_with("/auth/microsoft") { let _ = sock.write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n").await; continue; }
            let q = target.split_once('?').map(|x| x.1).unwrap_or("");
            let get = |k: &str| q.split('&').find_map(|p| p.split_once('=').filter(|(a, _)| *a == k).map(|(_, v)| pdec(v)));
            let body = "<html><body style='font-family:sans-serif;background:#0a0d12;color:#fff;text-align:center;padding-top:20vh'><h2>You are signed in</h2><p>You can close this tab and go back to PvpRac Launcher.</p></body></html>";
            let _ = sock.write_all(format!("HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}", body.len()).as_bytes()).await;
            if get("state").as_deref() != Some(state.as_str()) { return Err("The sign-in response did not match. Try again.".to_string()); }
            return match get("code") { Some(c) => Ok(c), None => Err(get("error_description").unwrap_or("Sign-in was not completed.".into())) };
        }
    };
    let code = tokio::select! {
        r = wait => r?,
        _ = cancel_notify().notified() => return Err("Sign-in cancelled.".into()),
        _ = tokio::time::sleep(Duration::from_secs(300)) => return Err("Sign-in timed out. Try again.".into()),
    };
    let v = post(&format!("{AAD_BASE}/token"), json!({ "client_id": MS_CLIENT_ID, "grant_type": "authorization_code", "code": code, "redirect_uri": redirect, "code_verifier": verifier, "scope": AAD_SCOPE }), true).await.map_err(pe)?;
    build_account(tokens(&v)?, "aad").await
}

pub async fn login_with_device_code(app: &AppHandle) -> Result<StoredAccount, String> {
    let dc = post(&format!("{AAD_BASE}/devicecode"), json!({ "client_id": MS_CLIENT_ID, "scope": AAD_SCOPE }), true).await.map_err(pe)?;
    let _ = app.emit("auth:deviceCode", json!({ "userCode": dc["user_code"], "verificationUri": dc["verification_uri"] }));
    let expires = dc["expires_in"].as_u64().unwrap_or(900);
    let mut interval = dc["interval"].as_u64().unwrap_or(5).max(3);
    let deadline = std::time::Instant::now() + Duration::from_secs(expires);
    while std::time::Instant::now() < deadline {
        tokio::select! {
            _ = tokio::time::sleep(Duration::from_secs(interval)) => {}
            _ = cancel_notify().notified() => return Err("Sign-in cancelled.".into()),
        }
        match post(&format!("{AAD_BASE}/token"), json!({ "grant_type": "urn:ietf:params:oauth:grant-type:device_code", "client_id": MS_CLIENT_ID, "device_code": dc["device_code"] }), true).await {
            Ok(v) if v["access_token"].is_string() => return build_account(tokens(&v)?, "aad").await,
            Ok(_) => continue,
            Err(e) => match e.code.as_deref() {
                Some("authorization_pending") => continue,
                Some("slow_down") => { interval += 5; continue; }
                _ => return Err(e.msg),
            },
        }
    }
    Err("The sign-in code expired. Try again.".into())
}

pub async fn refresh_account(acc: StoredAccount) -> Result<StoredAccount, String> {
    let now = chrono::Utc::now().timestamp_millis();
    if acc.mc_token.is_some() && acc.mc_expires_at.map(|e| e - now > 5 * 60_000).unwrap_or(false) { return Ok(acc); }
    let Some(rt) = acc.refresh_token.clone() else { return Err("Your Microsoft session expired. Open Accounts and sign in again.".into()) };
    let via = acc.via.clone().unwrap_or("aad".into());
    let r = if via == "livedc" {
        post(LIVE_TOKEN, json!({ "client_id": LIVE_DEVICE_ID, "refresh_token": rt, "grant_type": "refresh_token", "scope": LIVE_SCOPE }), true).await
    } else if via == "live" {
        post(LIVE_TOKEN, json!({ "client_id": LIVE_ID, "refresh_token": rt, "grant_type": "refresh_token", "redirect_uri": LIVE_REDIRECT, "scope": LIVE_SCOPE }), true).await
    } else {
        post(&format!("{AAD_BASE}/token"), json!({ "grant_type": "refresh_token", "client_id": MS_CLIENT_ID, "refresh_token": rt, "scope": AAD_SCOPE }), true).await
    };
    let t = r.map_err(pe).and_then(|v| tokens(&v));
    match t {
        Ok(t) => build_account(t, &via).await.map_err(|e| format!("Your Microsoft session expired ({e}). Open Accounts and sign in again.")),
        Err(e) => Err(format!("Your Microsoft session expired ({e}). Open Accounts and sign in again.")),
    }
}

async fn build_account(t: MsTokens, via: &str) -> Result<StoredAccount, String> {
    let xbl = post("https://user.auth.xboxlive.com/user/authenticate", json!({
        "Properties": { "AuthMethod": "RPS", "SiteName": "user.auth.xboxlive.com", "RpsTicket": format!("{}{}", if via == "live" || via == "livedc" { "t=" } else { "d=" }, t.access) },
        "RelyingParty": "http://auth.xboxlive.com", "TokenType": "JWT" }), false).await.map_err(pe)?;
    let xsts = post("https://xsts.auth.xboxlive.com/xsts/authorize", json!({
        "Properties": { "SandboxId": "RETAIL", "UserTokens": [xbl["Token"]] },
        "RelyingParty": "rp://api.minecraftservices.com/", "TokenType": "JWT" }), false).await.map_err(pe)?;
    let uhs = xsts["DisplayClaims"]["xui"][0]["uhs"].as_str().ok_or("Xbox sign-in returned no user hash.")?;
    let mc = post("https://api.minecraftservices.com/authentication/login_with_xbox", json!({
        "identityToken": format!("XBL3.0 x={uhs};{}", xsts["Token"].as_str().unwrap_or("")) }), false).await.map_err(pe)?;
    let mc_token = mc["access_token"].as_str().ok_or("Minecraft sign-in returned no token.")?.to_string();
    let res = client().get("https://api.minecraftservices.com/minecraft/profile").bearer_auth(&mc_token).timeout(Duration::from_secs(15)).send().await.map_err(|e| e.to_string())?;
    if res.status().as_u16() == 404 { return Err("This Microsoft account does not own Minecraft: Java Edition.".into()); }
    if !res.status().is_success() { return Err(format!("Could not load the Minecraft profile ({}).", res.status().as_u16())); }
    let p: Value = res.json().await.map_err(|e| e.to_string())?;
    let uuid = p["id"].as_str().unwrap_or("").to_string();
    if let Some(skin) = crate::meta::skin_from_mc_profile(&p).await { crate::meta::store_skin(&uuid, &skin); }   // skin is ready the moment sign-in finishes
    Ok(StoredAccount {
        id: format!("msa-{uuid}"), kind: "msa".into(), via: Some(via.into()), name: p["name"].as_str().unwrap_or("").into(), uuid,
        refresh_token: Some(t.refresh), mc_token: Some(mc_token),
        mc_expires_at: Some(chrono::Utc::now().timestamp_millis() + mc["expires_in"].as_i64().unwrap_or(86400) * 1000),
    })
}
