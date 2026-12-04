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
  try { if (!localStorage.getItem('__seeded')) { localStorage.setItem('__seeded', '1'); localStorage.setItem('pvprac-session-v1', JSON.stringify({ access_token: 'tok', refresh_token: 'ref', expires_at: Date.now() + 3600e3, user: { id: 'pv-1', email: 'tester@example.com', name: 'Tester One', provider: 'google' } })) } } catch { /* storage unavailable */ }
  // In-memory stand-in for the Supabase tables behind Social (profiles, friend_requests, messages), kept in localStorage so reloads keep it.
  const DB0 = () => ({ n: 100, profiles: [
    { user_id: 'pv-1', ign_uuid: '8667ba71b85a4004af54457a9734eed7', ign_name: 'Steve_Test', premium: true, last_seen: new Date().toISOString() },
    { user_id: 'pv-sapy', ign_uuid: '646017d01b074dcebdc46fcc406e1d99', ign_name: 'SapyNapy', premium: true, last_seen: new Date().toISOString() },
    { user_id: 'pv-crack', ign_uuid: 'aabbccddeeff3011a233445566778899', ign_name: 'Cracked_One', premium: false, last_seen: new Date(Date.now() - 3600e3).toISOString() },
    { user_id: 'pv-tech', ign_uuid: 'b876ec32e396476ba1158438d83c67d4', ign_name: 'Technoblade', premium: true, last_seen: new Date().toISOString() }
  ], friend_requests: [], messages: [] })
  const db = () => { try { return JSON.parse(localStorage.getItem('__socdb')) || DB0() } catch { return DB0() } }
  const save = d => localStorage.setItem('__socdb', JSON.stringify(d))
  const meId = () => { try { return JSON.parse(localStorage.getItem('pvprac-session-v1')).user.id } catch { return null } }
  const filt = (rows, qs) => { for (const [k, v] of qs) { if (['select', 'order', 'limit', 'on_conflict'].includes(k)) continue
    if (v.startsWith('eq.')) rows = rows.filter(r => String(r[k]) === v.slice(3)); else if (v.startsWith('gt.')) rows = rows.filter(r => Number(r[k]) > Number(v.slice(3)))
    else if (v.startsWith('in.(')) { const set = v.slice(4, -1).split(','); rows = rows.filter(r => set.includes(String(r[k]))) } else if (v.startsWith('ilike.')) { const n = v.slice(6).replace(/\\_/g, '_').toLowerCase(); rows = rows.filter(r => String(r[k]).toLowerCase() === n) } }
    return rows }
  function social(method, path, body) {
    if (window.__socdown) throw new Error('Could not reach the server: offline')
    if (window.__socnosetup || localStorage.getItem('__socnosetup')) return { status: 404, body: { code: 'PGRST205', message: "Could not find the table 'public.profiles' in the schema cache" } }
    const me = meId(); const [pth, query = ''] = path.split('?'); const table = pth.replace('/rest/v1/', '')
    const qs = query ? query.split('&').map(x => { const i = x.indexOf('='); return [x.slice(0, i), decodeURIComponent(x.slice(i + 1))] }) : []
    const d = db(); const ok = (b, st = 200) => { save(d); return { status: st, body: b } }
    if (!me) return { status: 401, body: { message: 'JWT expired' } }
    if (table === 'profiles') {
      if (method === 'GET') return ok(filt(d.profiles, qs))
      if (method === 'POST') { if (d.profiles.some(p => p.ign_uuid === body.ign_uuid && p.user_id !== body.user_id)) return { status: 409, body: { code: '23505', message: 'duplicate key value violates unique constraint' } }
        const i = d.profiles.findIndex(p => p.user_id === body.user_id); if (i >= 0) d.profiles[i] = { ...d.profiles[i], ...body }; else d.profiles.push(body); return ok(null, 201) }
    }
    if (table === 'friend_requests') {
      if (method === 'GET') return ok(filt(d.friend_requests.filter(r => r.from_user === me || r.to_user === me), qs))
      if (method === 'POST') { if (d.friend_requests.some(r => (r.from_user === body.from_user && r.to_user === body.to_user) || (r.from_user === body.to_user && r.to_user === body.from_user))) return { status: 409, body: { code: '23505', message: 'duplicate' } }
        d.friend_requests.push({ id: ++d.n, from_user: body.from_user, to_user: body.to_user, status: 'pending', created_at: new Date().toISOString() }); return ok(null, 201) }
      if (method === 'PATCH') { for (const r of filt(d.friend_requests, qs)) if (r.to_user === me) r.status = body.status; return ok(null, 204) }
      if (method === 'DELETE') { const gone = filt(d.friend_requests.filter(r => r.from_user === me || r.to_user === me), qs); d.friend_requests = d.friend_requests.filter(r => !gone.includes(r)); return ok(null, 204) }
    }
    if (table === 'messages') {
      const mine = d.messages.filter(m => m.from_user === me || m.to_user === me)
      if (method === 'GET') { let rows = filt(mine, qs); const o = qs.find(([k]) => k === 'order'); rows = rows.slice().sort((x, y) => o && o[1].endsWith('.desc') ? y.id - x.id : x.id - y.id); const l = qs.find(([k]) => k === 'limit'); return ok(l ? rows.slice(0, Number(l[1])) : rows) }
      if (method === 'POST') { if (window.__socfail) { window.__socfail--; return { status: 500, body: { message: 'boom' } } }
        if (!d.friend_requests.some(r => r.status === 'accepted' && ((r.from_user === me && r.to_user === body.to_user) || (r.to_user === me && r.from_user === body.to_user)))) return { status: 403, body: { code: '42501', message: 'new row violates row-level security policy' } }
        const row = { id: ++d.n, from_user: body.from_user, to_user: body.to_user, body: body.body, created_at: new Date().toISOString() }; d.messages.push(row); return ok([row], 201) }
    }
    return { status: 404, body: { message: 'unknown' } }
  }
  // test helpers: another player acts on the shared fake database
  window.__soc = {
    reset: () => localStorage.removeItem('__socdb'),
    request: (from, to = 'pv-1') => { const d = db(); d.friend_requests.push({ id: ++d.n, from_user: from, to_user: to, status: 'pending', created_at: new Date().toISOString() }); save(d) },
    say: (from, text, to = 'pv-1') => { const d = db(); d.messages.push({ id: ++d.n, from_user: from, to_user: to, body: text, created_at: new Date().toISOString() }); save(d) },
    accept: from => { const d = db(); for (const r of d.friend_requests) if (r.from_user === 'pv-1' && r.to_user === from) r.status = 'accepted'; save(d) },
    dump: () => db()
  }
  const f = (c, a) => {
    switch (c) {
      case 'settings:set': if (a && a[0]) Object.assign(settings, a[0]); return settings
      case 'settings:get': return settings
      case 'accounts:select': { if (a && a[0]) settings.selectedAccount = a[0]; return settings }
      case 'pvauth:start': return { port: 53682, verifier: 'v'.repeat(64), challenge: 'c'.repeat(43) }
      case 'pvapi:refresh': return { status: 200, body: { access_token: 'tok', refresh_token: 'ref', expires_in: 3600 } }
      case 'pvapi:rest': return social(a[3], a[4], a[5])
      case 'pvauth:wait': if (window.__pvhold) return new Promise(r => { window.__pvrelease = () => r('code=abc123') }); if (window.__pvfail) return 'error=access_denied&error_description=The+user+denied+access'; return 'code=abc123'
      case 'pvauth:cancel': return null
      case 'pvauth:exchange': return { access_token: 'tok', refresh_token: 'ref', expires_in: 3600, user: { id: 'pv-1', email: 'tester@example.com', user_metadata: { full_name: 'Tester One' }, app_metadata: { provider: 'google' } } }
      case 'shell:openExternal': window.__opened = a[0]; return null
      case 'discord:user': { const id = localStorage.getItem('__dc') || '1'; return { id, username: 'tester' + id, globalName: 'Tester' + (id === '1' ? '' : ' ' + id), avatar: null } }
      case 'accounts:list': return [{ id: 'a1', type: 'msa', name: 'Steve_Test', uuid: '8667ba71b85a4004af54457a9734eed7' }, { id: 'a2', type: 'offline', name: 'Alt', uuid: 'x' }, ...(localStorage.getItem('__a3') ? [{ id: 'a3', type: 'offline', name: 'Alt2', uuid: 'y' }] : [])]
      case 'profiles:list': return profiles
      case 'versions:list': return { versions: vers, latestLoader: '0.16.9' }
      case 'news:list': return { entries: [] }
      case 'skin:get': (window.__skinCalls = window.__skinCalls || []).push(JSON.stringify(a[0])); if (window.__noskin) return null; return { dataUrl: 'data:image/png;base64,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', slim: false }
      case 'system:info': return { customMsApp: false, totalMemMb: 16384, platform: 'win32', defaultGameDir: 'C:/PvpRac', appVersion: '0.6.0' }
      case 'stats:get': return JSON.parse(localStorage.getItem('__stats:' + a[0]) || 'null')
      case 'stats:import': return null
      case 'clips:list': return { dir: 'C:/PvpRac/clips', clips: window.__clips }
      case 'clips:delete': window.__clips = window.__clips.filter(c => c.id !== a[0]); return null
      case 'srv:list': return { servers: [server], states: { s1: 'stopped' } }
      case 'srv:versions': return ['1.21.1', '1.20.4']
      case 'srv:log': case 'gamelog:get': return ['[12:00:00] [Server thread/INFO]: Done (3.2s)!']
      case 'srv:metrics': return { cpuPercent: 3, ramBytes: 1e9, ramLimitBytes: 2e9, storageBytes: 5e8, diskFreeBytes: 5e10, uptimeSeconds: 100 }
      case 'srv:address': return { lan: '192.168.1.5' }
      case 'srv:props:get': return { 'server-port': '25565', motd: 'A Minecraft Server' }
      case 'browse:search': return { hits, total: hits.length }
      case 'options:audit': return window.__tune || (window.__tune = { items: [{ key: 'enableVsync', label: 'VSync', current: 'true', suggested: 'false', why: 'VSync holds each frame back until the screen is ready, which adds input delay.' }, { key: 'maxFps', label: 'Frame cap', current: '60', suggested: '260', why: 'A low cap limits how often the game can react to you. 260 means unlimited.' }], canUndo: false })
      case 'options:apply': { const k = a[1]; window.__tune = { items: window.__tune.items.filter(i => i.key !== k), canUndo: true }; return window.__tune }
      case 'options:undo': return window.__tune = { items: [], canUndo: false }
      case 'mods:scanAll': case 'mods:lastScan': return { at: Math.floor(Date.now() / 1000) - 30, jars: 14, flagged: 0 }
      case 'browse:installed': return [{ id: 'i1', title: 'Fabric API', type: 'mod', file: 'fabric-api.jar', version: '0.100', enabled: true }, { id: 'i2', title: 'Sodium', type: 'mod', file: 'sodium.jar', version: '0.6', enabled: true }]
      case 'logs:get': return '[INFO] Launcher log line one\n[WARN] A warning\n[ERROR] An error'
      case 'worlds:list': return [{ name: 'New World', modified: now }]
      case 'worlds:all': return [{ profileId: 'p2', profileName: 'Vanilla 1.8.9', mcVersion: '1.8.9', name: 'Survival', size: 5e7, modified: now, icon: null }]
      case 'app:checkUpdate': return { available: false, current: '0.6.0' }
      case 'setup:status': return { javaMajor: 21, javaReady: true, gameReady: true }
      default: return /list|all$/.test(c) ? [] : null
    }
  }
  window.__clips = [{ id: 'clutch.mp4', title: 'clutch', path: 'C:/PvpRac/clips/clutch.mp4', size: 48e6, modified: now - 3600e3, trimStart: null, trimEnd: null }, { id: 'bedwars-win.mp4', title: 'bedwars-win', path: 'C:/PvpRac/clips/bedwars-win.mp4', size: 120e6, modified: now - 86400e3, trimStart: 2, trimEnd: 14 }]
  window.__listen = {}
  window.__fire = (event, payload) => { for (const h of window.__listen[event] || []) { const fn = window['_' + h]; if (fn) fn({ event, id: h, payload }) } }
  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} }
  let cb = 1
  window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main', windowLabel: 'main' } },
    transformCallback(fn) { const id = cb++; window['_' + id] = fn; return id },
    unregisterCallback() {},
    convertFileSrc: p => p,
    invoke: async (cmd, args) => { if (cmd === 'call') { window.__calls = (window.__calls || []).concat(args.channel); return f(args.channel, args.args) } if (cmd.startsWith('plugin:event|listen')) { const e = args && args.event; if (e) (window.__listen[e] = window.__listen[e] || []).push(args.handler); return 1 } return null }
  }
})()
