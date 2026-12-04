// Replaces the Electron preload. Every call goes through ONE Rust command (`call`) that mirrors the old ipcMain channels,
// so the React UI is unchanged. Events come back through Tauri's event system.
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import type {
  BrowseHit, CrashAnalysis, DeviceCodeInfo, ModPlan, ModVersion, SetupStatus, InstalledItem, LaunchState, LoaderKind, McVersionInfo, Profile, ProjectType, PublicAccount,
  BackupEntry, FileEntry, MigrateResult, WorldEntry, AnyWorld, NewsEntry, HostedServer, ServerKind, ServerState, ServerStatusMsg, ServerMetrics, SkinInfo, Settings, SystemInfo, DiscordUser, AccountStats, ClipList, BlockedMods, ScanInfo, OptionAudit } from '@shared/types'

const INIT = (window as unknown as { __PVPRAC_INIT__?: Record<string, unknown> }).__PVPRAC_INIT__
const INIT_KEYS: Record<string, string> = { 'settings:get': 'settings', 'accounts:list': 'accounts', 'profiles:list': 'profiles' }
const call = async <T>(channel: string, ...args: unknown[]): Promise<T> => {
  const k = INIT_KEYS[channel]
  if (INIT && k && INIT[k] !== undefined) { const v = INIT[k]; delete INIT[k]; return v as T }   // first read comes from the page itself
  try { return (await invoke('call', { channel, args })) as T } catch (e) { throw new Error(typeof e === 'string' ? e : (e as Error)?.message ?? String(e)) }
}
const on = <P>(event: string, cb: (p: P) => void) => {
  const un = listen<P>(event, e => cb(e.payload))
  return () => { void un.then(f => f()) }
}

const api = {
  settings: {
    get: () => call<Settings>('settings:get'),
    set: (patch: Partial<Settings>) => call<Settings>('settings:set', patch),
    reset: () => call<Settings>('settings:reset')
  },
  accounts: {
    list: () => call<PublicAccount[]>('accounts:list'),
    select: (id: string) => call<Settings>('accounts:select', id),
    remove: (id: string) => call<PublicAccount[]>('accounts:remove', id),
    addOffline: (name: string) => call<PublicAccount>('accounts:addOffline', name),
    loginMicrosoft: () => call<PublicAccount>('accounts:loginMicrosoft'),
    cancelLogin: () => call<void>('accounts:cancelLogin')
  },
  profiles: {
    list: () => call<Profile[]>('profiles:list'),
    select: (id: string) => call<Settings>('profiles:select', id),
    create: (input: { name: string; mcVersion: string; loader: LoaderKind; color?: string }) => call<Profile>('profiles:create', input),
    update: (id: string, patch: Partial<Profile>) => call<Profile>('profiles:update', id, patch),
    remove: (id: string, deleteFiles: boolean) => call<void>('profiles:remove', id, deleteFiles),
    repair: (id: string) => call<void>('profiles:repair', id),
    duplicate: (id: string) => call<Profile>('profiles:duplicate', id),
    shareCode: (id: string) => call<string>('profiles:shareCode', id),
    importCode: (code: string) => call<{ profile: Profile; installed: number; failed: string[] }>('profiles:importCode', code),
    changeVersion: (id: string, mc: string, loaderVersion?: string) => call<MigrateResult>('profiles:changeVersion', id, mc, loaderVersion ?? null),
    worlds: (id: string) => call<{ path: string; worlds: WorldEntry[] }>('worlds:list', id),
    allWorlds: () => call<AnyWorld[]>('worlds:all'),
    copyWorlds: (id: string, picks: { profileId: string; name: string }[]) => call<number>('worlds:copy', id, picks),
    openFolder: (id: string) => call<string>('profiles:openFolder', id),
    openModsFolder: (id: string) => call<string>('profiles:openModsFolder', id)
  },
  versions: () => call<{ versions: McVersionInfo[]; latestLoader: string | null }>('versions:list'),
  news: () => call<{ entries: NewsEntry[] }>('news:list'),
  options: { audit: (id: string) => call<OptionAudit>('options:audit', id), apply: (id: string, key: string) => call<OptionAudit>('options:apply', id, key), undo: (id: string) => call<OptionAudit>('options:undo', id) },
  mods: { scanAll: () => call<ScanInfo>('mods:scanAll'), lastScan: () => call<ScanInfo>('mods:lastScan') },
  browse: {
    search: (o: { query: string; type: ProjectType; profileId: string; category?: string; offset?: number }) => call<{ hits: BrowseHit[]; total: number }>('browse:search', o),
    install: (o: { ref: string; type: ProjectType; profileId: string; versionId?: string; deps?: string[]; enable?: string[] }) => call<InstalledItem[]>('browse:install', o),
    plan: (o: { ref: string; profileId: string; versionId?: string }) => call<ModPlan>('browse:plan', o),
    versions: (o: { ref: string; profileId: string }) => call<ModVersion[]>('browse:versions', o),
    toggle: (id: string, itemId: string, enabled: boolean) => call<void>('browse:toggle', id, itemId, enabled),
    updateAll: (id: string) => call<MigrateResult>('browse:updateAll', id),
    installed: (id: string) => call<InstalledItem[]>('browse:installed', id),
    remove: (id: string, itemId: string) => call<void>('browse:remove', id, itemId)
  },
  logs: {
    get: (id: string) => call<string>('logs:get', id),
    upload: (id: string) => call<string>('logs:upload', id)
  },
  game: {
    launch: (profileId: string) => call<void>('game:launch', profileId),
    kill: (profileId: string) => call<void>('game:kill', profileId),
    launchAnother: (profileId: string) => call<void>('game:launchAnother', profileId),
    exportLog: (profileId: string) => call<void>('gamelog:export', profileId),
    log: (profileId: string) => call<string[]>('gamelog:get', profileId),
    openLog: (profileId: string) => call<void>('gamelog:open', profileId)
  },
  crash: {
    analyze: (profileId: string, crashed = false) => call<CrashAnalysis>('crash:analyze', profileId, crashed),
    apply: (profileId: string, fix: unknown) => call<{ ok: boolean; message: string }>('crash:apply', profileId, fix)
  },
  setup: {
    status: (profileId: string) => call<SetupStatus>('setup:status', profileId),
    prepare: () => call<void>('setup:prepare')
  },
  skin: (a: { type: 'msa' | 'offline'; uuid: string; name: string }) => call<SkinInfo | null>('skin:get', a),
  skinForget: (a: { type: 'msa' | 'offline'; uuid: string; name: string }, wipe: boolean) => call<void>('skin:forget', a, wipe),
  servers: {
    list: () => call<{ servers: HostedServer[]; states: Record<string, ServerState> }>('srv:list'),
    versions: (kind: ServerKind, snapshots = false) => call<string[]>('srv:versions', kind, snapshots),
    create: (input: { name: string; kind: ServerKind; mcVersion: string; ramMb: number }) => call<HostedServer>('srv:create', input),
    update: (id: string, patch: Partial<HostedServer>) => call<HostedServer>('srv:update', id, patch),
    remove: (id: string) => call<void>('srv:remove', id),
    retrySetup: (id: string) => call<void>('srv:retrySetup', id),
    changeVersion: (id: string, kind: ServerKind, v: string) => call<void>('srv:changeVersion', id, kind, v),
    start: (id: string) => call<void>('srv:start', id),
    stop: (id: string) => call<void>('srv:stop', id),
    restart: (id: string) => call<void>('srv:restart', id),
    kill: (id: string) => call<void>('srv:kill', id),
    command: (id: string, cmd: string) => call<void>('srv:command', id, cmd),
    log: (id: string) => call<string[]>('srv:log', id),
    metrics: (id: string) => call<ServerMetrics>('srv:metrics', id),
    files: (id: string, rel: string) => call<FileEntry[]>('srv:files:list', id, rel),
    readFile: (id: string, rel: string) => call<string>('srv:files:read', id, rel),
    writeFile: (id: string, rel: string, text: string) => call<void>('srv:files:write', id, rel, text),
    deleteFile: (id: string, rel: string) => call<void>('srv:files:delete', id, rel),
    renameFile: (id: string, rel: string, name: string) => call<void>('srv:files:rename', id, rel, name),
    addFiles: (id: string, rel: string, filters?: string[]) => call<number>('srv:files:add', id, rel, filters ?? null),
    downloadJar: (id: string, rel: string, url: string) => call<string>('srv:files:download', id, rel, url),
    openFolder: (id: string, rel = '') => call<string>('srv:openFolder', id, rel),
    props: (id: string) => call<Record<string, string>>('srv:props:get', id),
    setProp: (id: string, key: string, value: string) => call<Record<string, string>>('srv:props:set', id, key, value),
    backups: (id: string) => call<BackupEntry[]>('srv:backups:list', id),
    backup: (id: string) => call<string>('srv:backups:create', id),
    restore: (id: string, name: string) => call<void>('srv:backups:restore', id, name),
    deleteBackup: (id: string, name: string) => call<void>('srv:backups:delete', id, name),
    address: () => call<{ lan: string | null }>('srv:address')
  },
  discord: { user: () => call<DiscordUser | null>('discord:user') },
  clips: {
    list: () => call<ClipList>('clips:list'),
    remove: (id: string) => call<void>('clips:delete', id),
    setTrim: (id: string, start: number | null, end: number | null) => call<void>('clips:setTrim', id, start, end),
    openFolder: () => call<string>('clips:openFolder')
  },
  stats: {
    get: (account: string) => call<AccountStats | null>('stats:get', account),
    import: (account: string, old: unknown) => call<AccountStats | null>('stats:import', account, old)
  },
  system: () => call<SystemInfo>('system:info'),
  pickDirectory: () => call<string | null>('dialog:pickDirectory'),
  openPath: (p: string) => call<string>('shell:openPath', p),
  openLogs: () => call<string>('shell:openLogs'),
  installUpdate: () => call<void>('app:installUpdate'),
  appReady: () => call<void>('app:ready'),
  checkUpdate: () => call<{ available: boolean; current: string; version?: string; url?: string; notes?: string }>('app:checkUpdate'),
  openExternal: (url: string) => call<void>('shell:openExternal', url),
  relay: {
    post: (topic: string, body: string) => call<{ status: number }>('relay:post', topic, body),
    upload: (topic: string, dataB64: string) => call<{ status: number; url?: string }>('relay:upload', topic, dataB64),
    download: (url: string) => call<{ status: number; data: string }>('relay:download', url),
    poll: (topics: string[], since: string) => call<{ status: number; events: Array<{ id: string; time: number; topic: string; message: string }> }>('relay:poll', topics, since)
  },
  pvauth: {
    start: () => call<{ port: number; verifier: string; challenge: string }>('pvauth:start'),
    wait: () => call<string>('pvauth:wait'),
    cancel: () => call<void>('pvauth:cancel'),
    exchange: (url: string, key: string, code: string, verifier: string) => call<Record<string, unknown>>('pvauth:exchange', url, key, code, verifier)
  },
  win: {
    minimize: () => call<void>('win:minimize'),
    toggleMaximize: () => call<void>('win:toggleMaximize'),
    close: () => call<void>('win:close')
  },
  onVersionsUpdated: (cb: (v: { versions: McVersionInfo[]; latestLoader: string | null }) => void) => on('versions:updated', cb),
  onSkinUpdated: (cb: (m: { uuid: string; skin: SkinInfo }) => void) => on('skin:updated', cb),
  onGameState: (cb: (s: LaunchState) => void) => on('game:state', cb),
  onGameStats: (cb: (m: { profileId: string; osPid: number; elapsed: number; cpu: number; memMb: number; startSecs: number | null; ended: boolean }) => void) => on('game:stats', cb),
  onStatsChanged: (cb: (m: { account: string; stats: AccountStats }) => void) => on('stats:changed', cb),
  onModsScanned: (cb: (m: ScanInfo) => void) => on('mods:scanned', cb),
  onModsBlocked: (cb: (m: BlockedMods) => void) => on('mods:blocked', cb),
  onGameCrash: (cb: (a: CrashAnalysis) => void) => on('game:crash', cb),
  onGameLog: (cb: (m: { id: string; line: string }) => void) => on('game:log', cb),
  onServerLog: (cb: (m: { id: string; line: string }) => void) => on('srv:log', cb),
  onServerStatus: (cb: (m: ServerStatusMsg) => void) => on('srv:status', cb),
  onDeviceCode: (cb: (c: DeviceCodeInfo) => void) => on('auth:deviceCode', cb)
}

export type Api = typeof api
;(window as unknown as { api: Api }).api = api
