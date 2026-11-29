//! One shared HTTP client (built on first use, off the startup path) plus resumable-style downloads with hash checks.
use futures_util::StreamExt;
use serde::de::DeserializeOwned;
use sha1::{Digest as _, Sha1};
use sha2::{Sha256, Sha512};
use std::{
    path::{Path, PathBuf},
    sync::{atomic::{AtomicI64, AtomicUsize, Ordering}, Arc, OnceLock},
    time::Duration,
};
use tokio::io::AsyncWriteExt;

pub const USER_AGENT: &str = "PvpRac-Launcher/0.4";

pub fn client() -> &'static reqwest::Client {
    static C: OnceLock<reqwest::Client> = OnceLock::new();
    C.get_or_init(|| {
        reqwest::Client::builder()
            .user_agent(USER_AGENT)
            .connect_timeout(Duration::from_secs(10))
            .pool_idle_timeout(Duration::from_secs(60))
            .pool_max_idle_per_host(32)   // Mojang/CurseForge/Modrinth each serve files from many hostnames; keep more warm connections so new downloads don't pay a fresh TLS handshake
            .tcp_nodelay(true)
            .tcp_keepalive(Duration::from_secs(30))
            .build()
            .expect("http client")
    })
}

async fn retry<T, F, Fut>(label: &str, tries: u32, mut f: F) -> Result<T, String>
where F: FnMut() -> Fut, Fut: std::future::Future<Output = Result<T, String>> {
    let mut last = String::new();
    for i in 1..=tries {
        match f().await {
            Ok(v) => return Ok(v),
            Err(e) => {
                crate::log(&format!("{label} failed (attempt {i}/{tries}): {e}"));
                last = e;
                if i < tries { tokio::time::sleep(Duration::from_millis(400 * i as u64)).await; }
            }
        }
    }
    Err(last)
}

pub async fn get_json<T: DeserializeOwned>(url: &str, timeout_ms: u64) -> Result<T, String> {
    retry(&format!("GET {url}"), 2, || async {
        let r = client().get(url).header("Accept", "application/json").timeout(Duration::from_millis(timeout_ms)).send().await.map_err(|e| e.to_string())?;
        if !r.status().is_success() { return Err(format!("HTTP {} for {url}", r.status().as_u16())); }
        r.json::<T>().await.map_err(|e| e.to_string())
    }).await
}

pub async fn get_text(url: &str, timeout_ms: u64) -> Result<String, String> {
    retry(&format!("GET {url}"), 2, || async {
        let r = client().get(url).timeout(Duration::from_millis(timeout_ms)).send().await.map_err(|e| e.to_string())?;
        if !r.status().is_success() { return Err(format!("HTTP {} for {url}", r.status().as_u16())); }
        r.text().await.map_err(|e| e.to_string())
    }).await
}

#[derive(Clone)]
pub struct Hash { pub alg: &'static str, pub hex: String }
impl Hash {
    pub fn sha1(hex: &str) -> Self { Hash { alg: "sha1", hex: hex.into() } }
}

enum Hasher { S1(Sha1), S256(Sha256), S512(Sha512) }
impl Hasher {
    fn new(alg: &str) -> Self { match alg { "sha256" => Hasher::S256(Sha256::new()), "sha512" => Hasher::S512(Sha512::new()), _ => Hasher::S1(Sha1::new()) } }
    fn update(&mut self, b: &[u8]) { match self { Hasher::S1(h) => h.update(b), Hasher::S256(h) => h.update(b), Hasher::S512(h) => h.update(b) } }
    fn finish(self) -> String { match self { Hasher::S1(h) => hex::encode(h.finalize()), Hasher::S256(h) => hex::encode(h.finalize()), Hasher::S512(h) => hex::encode(h.finalize()) } }
}

#[derive(Default, Clone)]
pub struct DlOpts {
    pub hash: Option<Hash>,
    pub on_bytes: Option<Arc<dyn Fn(i64) + Send + Sync>>,   // negative when a failed attempt is rolled back
    pub on_total: Option<Arc<dyn Fn(u64) + Send + Sync>>,
    pub stall_ms: Option<u64>,
    pub tries: Option<u32>,
}

/// Streams to `<dest>.part`, aborts on stalls, verifies the hash, retries, then renames into place.
pub async fn download_file(url: &str, dest: &Path, o: &DlOpts) -> Result<(), String> {
    let stall = Duration::from_millis(o.stall_ms.unwrap_or(20_000));
    retry(&format!("download {url}"), o.tries.unwrap_or(3), || async {
        let part = PathBuf::from(format!("{}.part", dest.to_string_lossy()));
        let mut got: i64 = 0;
        let res: Result<(), String> = async {
            let r = tokio::time::timeout(stall, client().get(url).send()).await.map_err(|_| "No response".to_string())?.map_err(|e| e.to_string())?;
            if !r.status().is_success() { return Err(format!("HTTP {}", r.status().as_u16())); }
            if let (Some(len), Some(cb)) = (r.content_length(), &o.on_total) { cb(len); }
            if let Some(p) = dest.parent() { tokio::fs::create_dir_all(p).await.map_err(|e| e.to_string())?; }
            let mut file = tokio::fs::File::create(&part).await.map_err(|e| e.to_string())?;
            let mut hasher = Hasher::new(o.hash.as_ref().map(|h| h.alg).unwrap_or("sha1"));
            let mut stream = r.bytes_stream();
            loop {
                let next = tokio::time::timeout(stall, stream.next()).await.map_err(|_| format!("No data received for {}s", stall.as_secs()))?;
                let Some(chunk) = next else { break };
                let chunk = chunk.map_err(|e| e.to_string())?;
                hasher.update(&chunk);
                got += chunk.len() as i64;
                if let Some(cb) = &o.on_bytes { cb(chunk.len() as i64); }
                file.write_all(&chunk).await.map_err(|e| e.to_string())?;
            }
            file.flush().await.map_err(|e| e.to_string())?;
            drop(file);
            if let Some(h) = &o.hash {
                if !hasher.finish().eq_ignore_ascii_case(&h.hex) { return Err("Checksum mismatch".into()); }
            }
            tokio::fs::rename(&part, dest).await.map_err(|e| e.to_string())?;
            Ok(())
        }.await;
        if res.is_err() {
            let _ = tokio::fs::remove_file(&part).await;
            if let Some(cb) = &o.on_bytes { cb(-got); }
        }
        res
    }).await
}

#[derive(Clone, Debug)]
pub struct Task { pub url: String, pub dest: PathBuf, pub sha1: Option<String>, pub size: Option<u64> }

#[derive(Clone, Copy, Default)]
pub struct Progress { pub done_bytes: u64, pub total_bytes: u64, pub done_files: usize, pub total_files: usize }

pub fn needs_download(t: &Task) -> bool {
    match std::fs::metadata(&t.dest) {
        Err(_) => true,
        Ok(m) => t.size.map(|s| s != m.len()).unwrap_or(false),
    }
}

/// Downloads many files in parallel (16 at a time). Files that already exist with the right size are skipped.
pub async fn download_many(tasks: Vec<Task>, on_progress: impl Fn(Progress) + Send + Sync + 'static) -> Result<(), String> {
    let mut seen = std::collections::HashSet::new();
    let pending: Vec<Task> = tasks.into_iter().filter(|t| seen.insert(t.dest.clone()) && needs_download(t)).collect();
    let total_bytes: u64 = pending.iter().map(|t| t.size.unwrap_or(0)).sum();
    let total_files = pending.len();
    let done_bytes = Arc::new(AtomicI64::new(0));
    let done_files = Arc::new(AtomicUsize::new(0));
    let last = Arc::new(std::sync::Mutex::new(std::time::Instant::now().checked_sub(Duration::from_secs(1)).unwrap_or_else(std::time::Instant::now)));
    let cb = Arc::new(on_progress);
    let emit = {
        let (db, df, last, cb) = (done_bytes.clone(), done_files.clone(), last.clone(), cb.clone());
        Arc::new(move |force: bool| {
            let mut l = last.lock().unwrap();
            if !force && l.elapsed() < Duration::from_millis(100) { return; }
            *l = std::time::Instant::now();
            cb(Progress { done_bytes: db.load(Ordering::Relaxed).max(0) as u64, total_bytes, done_files: df.load(Ordering::Relaxed), total_files });
        })
    };
    emit(true);
    let results: Vec<Result<(), String>> = futures_util::stream::iter(pending.into_iter().map(|t| {
        let (db, df, emit) = (done_bytes.clone(), done_files.clone(), emit.clone());
        async move {
            let e2 = emit.clone();
            let opts = DlOpts {
                hash: t.sha1.as_deref().map(Hash::sha1),
                on_bytes: Some(Arc::new(move |d| { db.fetch_add(d, Ordering::Relaxed); e2(false); })),
                ..Default::default()
            };
            match download_file(&t.url, &t.dest, &opts).await {
                Ok(()) => { df.fetch_add(1, Ordering::Relaxed); emit(false); Ok(()) }
                Err(e) => Err(format!("Could not download {} ({e}). Check your internet connection and press Play to retry.", t.dest.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default())),
            }
        }
    })).buffer_unordered(48).collect().await;   // was 16: most asset/mod files are a few KB, so the limit was the handshake count, not bandwidth
    emit(true);
    results.into_iter().find(|r| r.is_err()).unwrap_or(Ok(()))
}
