// Browser-side stand-in for the Tauri backend, so the real React UI can be rendered and clicked in headless Chromium.
(() => {
  const now = Date.now()
  const settings = { accent: '#E43B51', ramMb: 4096, jvmArgs: '-XX:+UseG1GC', width: 854, height: 480, fullscreen: false, gameDir: 'C:/PvpRac', performanceFlags: true, autoUpdate: true, highPerfGpu: false, closeOnLaunch: false, selectedAccount: 'a1', profile: 'p1', showGameLog: false, bgMode: 'smooth', timeOfDay: 'cycle', selectedServer: null, openOnStartup: false, startupMode: 'window', instantLaunch: false, fpsMods: true, discordRpc: false, language: 'en', sendErrorReports: false, uiScale: 100, animations: true, graphicsRenderer: 'auto', backgroundFps: 24, java8: '', java17: '', java21: '', java25: '', javaOverride: { j8: false, j17: false, j21: false, j25: false }, prelaunchHook: '', postExitHook: '', wrapperHook: '', envVars: '', consoleOnLaunch: 'off', onGameStart: 'keep' }
  const profiles = [
    { id: 'p1', name: 'Fabric 1.21.1', mcVersion: '1.21.1', loader: 'fabric', loaderVersion: '0.16.9', color: '#E43B51', lastPlayed: new Date(now - 3600e3).toISOString(), playSeconds: 5400, pinned: true },
    { id: 'p2', name: 'Vanilla 1.8.9', mcVersion: '1.8.9', loader: 'vanilla', color: '#888', playSeconds: 120 },
    { id: 'p3', name: 'Fabric 1.20.4', mcVersion: '1.20.4', loader: 'fabric', color: '#888' }
  ]
  const vers = ['1.21.4', '1.21.1', '1.20.6', '1.20.4', '1.19.4', '1.18.2', '1.16.5', '1.12.2', '1.8.9'].map(id => ({ id, type: 'release', releaseTime: '2024-01-01T00:00:00Z', fabric: true }))
  const hits = ['Sodium', 'Iris Shaders', 'Lithium', 'Fabric API', 'Mod Menu'].map((t, i) => ({ id: 'm' + i, slug: t.toLowerCase(), title: t, description: 'A sample description for ' + t, icon: null, downloads: 1000000 - i * 1000, author: 'someone' }))
  const server = { id: 's1', name: 'My server', kind: 'paper', mcVersion: '1.21.1', ramMb: 2048, port: 25565, jvmArgs: '' }
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
  const f = (c, a) => {
    switch (c) {
      case 'settings:get': case 'settings:set': return settings
      case 'accounts:list': return [{ id: 'a1', type: 'msa', name: 'Steve_Test', uuid: '8667ba71b85a4004af54457a9734eed7' }, { id: 'a2', type: 'offline', name: 'Alt', uuid: 'x' }]
      case 'profiles:list': return profiles
      case 'versions:list': return { versions: vers, latestLoader: '0.16.9' }
      case 'news:list': return { entries: [] }
      case 'skin:get': return { dataUrl: png, slim: true }
      case 'system:info': return { customMsApp: false, totalMemMb: 16384, platform: 'win32', defaultGameDir: 'C:/PvpRac', appVersion: '0.6.0' }
      case 'srv:list': return { servers: [server], states: { s1: 'stopped' } }
      case 'srv:versions': return ['1.21.1', '1.20.4']
      case 'srv:log': case 'gamelog:get': return ['[12:00:00] [Server thread/INFO]: Done (3.2s)!']
      case 'srv:metrics': return { cpuPercent: 3, ramBytes: 1e9, ramLimitBytes: 2e9, storageBytes: 5e8, diskFreeBytes: 5e10, uptimeSeconds: 100 }
      case 'srv:address': return { lan: '192.168.1.5' }
      case 'srv:props:get': return { 'server-port': '25565', motd: 'A Minecraft Server' }
      case 'browse:search': return { hits, total: hits.length }
      case 'browse:installed': return [{ id: 'i1', title: 'Fabric API', type: 'mod', file: 'fabric-api.jar', version: '0.100', enabled: true }, { id: 'i2', title: 'Sodium', type: 'mod', file: 'sodium.jar', version: '0.6', enabled: true }]
      case 'logs:get': return '[INFO] Launcher log line one\n[WARN] A warning\n[ERROR] An error'
      case 'worlds:list': return [{ name: 'New World', modified: now }]
      case 'worlds:all': return [{ profileId: 'p2', profileName: 'Vanilla 1.8.9', mcVersion: '1.8.9', name: 'Survival', size: 5e7, modified: now, icon: null }]
      case 'app:checkUpdate': return { available: false, current: '0.6.0' }
      case 'setup:status': return { javaMajor: 21, javaReady: true, gameReady: true }
      default: return /list|all$/.test(c) ? [] : null
    }
  }
  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} }
  let cb = 1
  window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main', windowLabel: 'main' } },
    transformCallback(fn) { const id = cb++; window['_' + id] = fn; return id },
    unregisterCallback() {},
    convertFileSrc: p => p,
    invoke: async (cmd, args) => { if (cmd === 'call') { window.__calls = (window.__calls || []).concat(args.channel); return f(args.channel, args.args) } return cmd.startsWith('plugin:event|listen') ? 1 : null }
  }
})()
