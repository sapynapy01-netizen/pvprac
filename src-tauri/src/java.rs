//! Private Temurin JRE per Java major, downloaded on demand. Repeat launches only do a cached path lookup.
use crate::http::{self, DlOpts};
use std::{
    collections::HashMap,
    fs,
    path::{Path, PathBuf},
    sync::{atomic::{AtomicI64, AtomicU64, Ordering}, Arc, Mutex, OnceLock},
};

const EXE: &str = if cfg!(windows) { "java.exe" } else { "java" };

fn cache() -> &'static Mutex<HashMap<PathBuf, PathBuf>> {
    static C: OnceLock<Mutex<HashMap<PathBuf, PathBuf>>> = OnceLock::new();
    C.get_or_init(|| Mutex::new(HashMap::new()))
}

fn find_java(dir: &Path) -> Option<PathBuf> {
    let rd = fs::read_dir(dir).ok()?;
    for e in rd.flatten() {
        let p = e.path();
        if e.file_name() == "bin" && p.join(EXE).exists() { return Some(p.join(EXE)); }
        if p.is_dir() { if let Some(hit) = find_java(&p) { return Some(hit); } }
    }
    None
}

/// Is the launcher's own Java for this major already downloaded? (No download is started.)
pub fn installed(root: &Path, major: u32) -> bool {
    std::env::var("PVPRAC_JAVA").is_ok() || find_java(&root.join("runtime").join(format!("java{}", java_for(major)))).is_some()
}

/// Mojang asks for Java 8, 16, 17, 21...; Temurin has no 16 build, so 17 stands in (it runs 1.17 fine).
pub fn java_for(major: u32) -> u32 { if major == 16 { 17 } else if major < 8 { 8 } else { major } }

/// `on_progress(Some(ratio))` while downloading, `None` when the size is unknown.
pub async fn ensure_java(root: &Path, wanted: u32, on_progress: impl Fn(Option<f64>) + Send + Sync + 'static) -> Result<PathBuf, String> {
    let major = java_for(wanted);
    if let Ok(p) = std::env::var("PVPRAC_JAVA") { return Ok(PathBuf::from(p)); }   // developer/test override
    let dir = root.join("runtime").join(format!("java{major}"));
    static JLOCK: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());
    let _guard = JLOCK.lock().await;   // prewarm and a real launch must never download the same JRE at once
    if let Some(c) = cache().lock().unwrap().get(&dir) { if c.exists() { return Ok(c.clone()); } }
    if let Some(found) = find_java(&dir) { cache().lock().unwrap().insert(dir, found.clone()); return Ok(found); }

    let os = if cfg!(windows) { "windows" } else if cfg!(target_os = "macos") { "mac" } else { "linux" };
    let cpu = if cfg!(target_arch = "aarch64") { "aarch64" } else { "x64" };
    let url = format!("https://api.adoptium.net/v3/binary/latest/{major}/ga/{os}/{cpu}/jre/hotspot/normal/eclipse");
    let archive = root.join("runtime").join(if os == "windows" { "jre.zip" } else { "jre.tar.gz" });

    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    crate::log(&format!("downloading Java {major} from {url}"));
    let total = Arc::new(AtomicU64::new(0));
    let done = Arc::new(AtomicI64::new(0));
    let (t2, d2, t3) = (total.clone(), done.clone(), total.clone());
    let prog = Arc::new(on_progress);
    let p2 = prog.clone();
    http::download_file(&url, &archive, &DlOpts {
        stall_ms: Some(30_000),
        on_total: Some(Arc::new(move |t| t2.store(t, Ordering::Relaxed))),
        on_bytes: Some(Arc::new(move |d| {
            let n = d2.fetch_add(d, Ordering::Relaxed) + d;
            let t = t3.load(Ordering::Relaxed);
            p2(if t > 0 { Some((n.max(0) as f64) / t as f64) } else { None });
        })),
        ..Default::default()
    }).await?;
    prog(None);

    let (a, d) = (archive.clone(), dir.clone());
    tokio::task::spawn_blocking(move || -> Result<(), String> {
        if cfg!(windows) {
            let mut z = zip::ZipArchive::new(fs::File::open(&a).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
            z.extract(&d).map_err(|e| e.to_string())
        } else {
            let f = fs::File::open(&a).map_err(|e| e.to_string())?;
            tar::Archive::new(flate2::read::GzDecoder::new(f)).unpack(&d).map_err(|e| e.to_string())
        }
    }).await.map_err(|e| e.to_string())??;
    let _ = fs::remove_file(&archive);

    let java = find_java(&dir).ok_or("Java was downloaded but could not be located.")?;
    cache().lock().unwrap().insert(dir, java.clone());
    Ok(java)
}
