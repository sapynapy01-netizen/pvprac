# Make an installer and ship updates

## 1. Build the installer on your PC (one time test)
    npm install
    npm run build
Installer: `src-tauri\target\release\bundle\nsis\PvpRac Launcher_0.4.0_x64-setup.exe`
Send that one file to players. They double-click it. No Node or Rust needed.
(Time the launcher from this build, not from `npm run dev`. Dev builds are much slower.)

## 2. Put the project on GitHub
1. Create a repo, for example `pvprac-launcher`, and push this folder (node_modules and target are ignored).
2. Open `src-tauri/src/update.rs` and change REPO to `"yourname/pvprac-launcher"`.

## 3. Publish a release (this is how updates work)
1. Raise the version in THREE files: `package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json` (e.g. 0.5.0).
2. Commit, then:
       git tag v0.5.0
       git push --tags
3. GitHub Actions (`.github/workflows/release.yml`) builds the installer and attaches it to a Release.
4. Every launcher older than that shows an "Update available - Download" pill 4 seconds after opening.
   Players download the new installer and run it over the old one (settings and worlds are kept).

If the repo is private the update check cannot see it. Keep the repo public, or the releases only.
