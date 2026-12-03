//! Minimal Discord Rich Presence client (local IPC, no extra crates). Runs on its own thread, started a few seconds
//! after launch so it never competes with startup.
use std::{
    io::{Read, Write},
    sync::{mpsc, Mutex, OnceLock},
    time::Duration,
};

const CLIENT_ID: &str = match option_env!("PVPRAC_DISCORD_CLIENT_ID") { Some(v) => v, None => "1576141760617517218" };

enum Msg { Game(Option<String>), Enable(bool) }
fn tx() -> &'static Mutex<Option<mpsc::Sender<Msg>>> { static T: OnceLock<Mutex<Option<mpsc::Sender<Msg>>>> = OnceLock::new(); T.get_or_init(Default::default) }
static GAME: Mutex<Option<String>> = Mutex::new(None);

pub fn set_game(name: Option<&str>) {
    *GAME.lock().unwrap() = name.map(String::from);
    if let Some(t) = tx().lock().unwrap().as_ref() { let _ = t.send(Msg::Game(name.map(String::from))); }
}

pub fn configure(on: bool) {
    let mut g = tx().lock().unwrap();
    if let Some(t) = g.as_ref() { let _ = t.send(Msg::Enable(on)); if !on { *g = None; } return; }
    if !on { return; }
    let (s, r) = mpsc::channel();
    *g = Some(s);
    std::thread::Builder::new().name("discord-rpc".into()).spawn(move || worker(r)).ok();
}

trait Pipe: Read + Write {}
impl<T: Read + Write> Pipe for T {}

fn connect() -> Option<Box<dyn Pipe>> {
    for i in 0..10 {
        #[cfg(windows)]
        { if let Ok(f) = std::fs::OpenOptions::new().read(true).write(true).open(format!(r"\\?\pipe\discord-ipc-{i}")) { return Some(Box::new(f)); } }
        #[cfg(unix)]
        {
            let bases: Vec<String> = ["XDG_RUNTIME_DIR", "TMPDIR", "TMP", "TEMP"].iter().filter_map(|k| std::env::var(k).ok()).chain(["/tmp".to_string()]).collect();
            for b in bases {
                for sub in ["", "snap.discord/", "app/com.discordapp.Discord/"] {
                    if let Ok(s) = std::os::unix::net::UnixStream::connect(format!("{b}/{sub}discord-ipc-{i}")) { return Some(Box::new(s)); }
                }
            }
        }
    }
    None
}

fn send(p: &mut dyn Pipe, op: u32, body: &str) -> std::io::Result<()> {
    let mut buf = Vec::with_capacity(8 + body.len());
    buf.extend_from_slice(&op.to_le_bytes());
    buf.extend_from_slice(&(body.len() as u32).to_le_bytes());
    buf.extend_from_slice(body.as_bytes());
    p.write_all(&buf)?;
    p.flush()
}
fn recv(p: &mut dyn Pipe) -> std::io::Result<String> {
    let mut h = [0u8; 8];
    p.read_exact(&mut h)?;
    let len = u32::from_le_bytes([h[4], h[5], h[6], h[7]]) as usize;
    let mut b = vec![0u8; len.min(1 << 20)];
    p.read_exact(&mut b)?;
    Ok(String::from_utf8_lossy(&b).to_string())
}

/// Asks the Discord desktop app who is signed in. Discord answers its own handshake with the account on this PC, so no
/// login window or token is needed. Returns `None` when Discord is not running or does not answer within 3 seconds.
pub fn local_user() -> Option<serde_json::Value> {
    let (done, rx) = mpsc::channel();
    std::thread::Builder::new().name("discord-probe".into()).spawn(move || {
        let r = (|| {
            let mut p = connect()?;
            send(&mut *p, 0, &format!(r#"{{"v":1,"client_id":"{CLIENT_ID}"}}"#)).ok()?;
            let reply: serde_json::Value = serde_json::from_str(&recv(&mut *p).ok()?).ok()?;
            let u = reply.get("data")?.get("user")?;
            let text = |k: &str| u.get(k).and_then(|x| x.as_str()).map(String::from);
            Some(serde_json::json!({ "id": text("id")?, "username": text("username")?, "globalName": text("global_name"), "avatar": text("avatar") }))
        })();
        let _ = done.send(r);
    }).ok()?;
    rx.recv_timeout(Duration::from_secs(3)).ok().flatten()
}

fn activity(game: &Option<String>, started: u64, nonce: u64) -> String {
    let (details, state) = match game { Some(g) => ("Playing Minecraft".to_string(), format!("Profile: {g}")), None => ("Using PvpRac Client".to_string(), "In the launcher".to_string()) };
    serde_json::json!({ "cmd": "SET_ACTIVITY", "nonce": nonce.to_string(), "args": { "pid": std::process::id(), "activity": {
        "details": details, "state": state, "timestamps": { "start": started }, "instance": false } } }).to_string()
}

fn worker(rx: mpsc::Receiver<Msg>) {
    std::thread::sleep(Duration::from_secs(3));   // stay out of the startup path
    let started = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    let (mut enabled, mut delay, mut nonce) = (true, 3u64, 0u64);
    let mut game: Option<String> = GAME.lock().unwrap().clone();
    'outer: loop {
        // wait until we can connect
        let mut pipe = loop {
            while let Ok(m) = rx.try_recv() { match m { Msg::Enable(e) => enabled = e, Msg::Game(g) => game = g } }
            if !enabled { return; }
            if let Some(mut p) = connect() {
                if send(&mut *p, 0, &format!(r#"{{"v":1,"client_id":"{CLIENT_ID}"}}"#)).is_ok() && recv(&mut *p).is_ok() { break p; }
            }
            match rx.recv_timeout(Duration::from_secs(delay)) { Ok(Msg::Enable(e)) => enabled = e, Ok(Msg::Game(g)) => game = g, Err(mpsc::RecvTimeoutError::Disconnected) => return, Err(_) => {} }
            delay = (delay * 2).min(30);
        };
        delay = 3;
        nonce += 1;
        if send(&mut *pipe, 1, &activity(&game, started, nonce)).is_err() { continue 'outer; }
        loop {
            match rx.recv_timeout(Duration::from_secs(60)) {
                Ok(Msg::Enable(false)) => { nonce += 1; let _ = send(&mut *pipe, 1, &serde_json::json!({ "cmd": "SET_ACTIVITY", "nonce": nonce.to_string(), "args": { "pid": std::process::id() } }).to_string()); return; }
                Ok(Msg::Enable(true)) => {}
                Ok(Msg::Game(g)) => { game = g; nonce += 1; if send(&mut *pipe, 1, &activity(&game, started, nonce)).is_err() { continue 'outer; } }
                Err(mpsc::RecvTimeoutError::Timeout) => {}
                Err(mpsc::RecvTimeoutError::Disconnected) => return,
            }
        }
    }
}
