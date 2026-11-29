# PvpRac Launcher (Rust / Tauri)

The Electron + Node launcher rewritten with a **Rust backend** (Tauri 2). The React UI, animated world, Servers tab,
Modrinth browse, game log, Discord presence and skins are all kept; only the engine underneath changed.

## Build (Windows)
1. Install Rust (https://rustup.rs) and Node.js 20+. WebView2 ships with Windows 10/11.
2. In this folder:
   ```
   npm install
   npm run build        # -> src-tauri/target/release/pvprac-launcher.exe  (+ installer in target/release/bundle)
   ```
   Dev mode with hot reload: `npm run dev`.
   Add `PVPRAC_MS_CLIENT_ID=<your azure app id>` as an env var at build time only if you use your own Azure app.

## Why it starts fast
- Native Rust binary + system WebView2: no bundled Chromium/Node to boot (Electron's biggest cost).
- Window is shown immediately on a pre-painted background; settings are one tiny JSON read.
- Everything non-essential runs after the window exists: Mojang/Fabric version refresh (cached list is served instantly),
  Discord Rich Presence (own thread, 3 s delay), log file opening, HTTP/TLS client creation.
- Warm game launch touches the network only to refresh an expiring Microsoft login: version json, Java path and
  Fabric profile come from disk, and asset checking is skipped when the profile state says it is already installed.
- Release profile uses LTO, one codegen unit, panic=abort and stripping.

## Demo mode
Removed. The `is_demo_user` launch flag no longer exists, and any `--demo` argument is stripped as a last guard,
so Minecraft can never be started in demo mode by the launcher. Premium (Microsoft) accounts launch with the real
Minecraft access token and `userType msa`.

## Notes
- Settings, profiles, servers and instances carry over (same folders as the Electron build).
- Saved accounts do **not** carry over (Electron encrypted them with its own keystore). Sign in once again.
- Accounts are stored in plain `accounts.json` in the launcher data folder (no OS-keychain encryption yet).
- Server "disk free" in the Servers dashboard is not reported yet (shows 0).

## Speed + FPS (v0.4.1)
- Pages other than Home load on demand (smaller first bundle); background image is WebP (2 MB -> 125 KB).
- WebView2 background services are disabled at startup; duplicate startup network calls removed.
- Game JVM: tuned G1 flags, Xms = Xmx (no heap resizing), above-normal CPU priority on Windows.
- Fabric profiles auto-install Sodium, Lithium, FerriteCore, ImmediatelyFast, EntityCulling, ModernFix once
  (Settings > "FPS boost mods" to turn off). Vanilla profiles can't take mods: use Fabric for the big FPS gains.
