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
