import { NSelect } from '../components/NSelect'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Archive, ArrowUp, Copy, Cpu, Download, File as FileIcon, Folder, FolderOpen, HardDrive, MemoryStick, Play, Plus, RotateCw, Skull, Square, Trash2, Upload, Users, X } from 'lucide-react'
import type { BackupEntry, FileEntry, HostedServer, ServerKind, ServerState, ServerStatusMsg, ServerMetrics, ShareStatus } from '@shared/types'
import { SharePanel } from '../components/SharePanel'
import { toast } from '../lib/toast'
import { Row, Toggle, ghostBtn, inputCls } from '../components/ui'

const clean = (e: unknown) => (e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
const KINDS: { id: ServerKind; label: string; help: string }[] = [
  { id: 'paper', label: 'Paper', help: 'Fast, supports plugins. Best for most people.' },
  { id: 'vanilla', label: 'Vanilla', help: 'Plain Minecraft, no add-ons.' },
  { id: 'fabric', label: 'Fabric', help: 'Supports Fabric mods.' }
]
const STATE_STYLE: Record<ServerState, string> = { stopped: 'bg-white/10 text-mist/70', starting: 'bg-amber-400/20 text-amber-300', running: 'bg-accent/25 text-accent', stopping: 'bg-amber-400/20 text-amber-300' }
const fmt = (n: number) => n >= 1073741824 ? `${(n / 1073741824).toFixed(1)} GB` : n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n} B`
const uptime = (n: number) => `${Math.floor(n / 3600)}h ${Math.floor((n % 3600) / 60)}m ${n % 60}s`
const logCls = (l: string) => /\b(ERROR|FATAL)\b|Exception/.test(l) ? 'text-red-300' : /\bWARN/.test(l) ? 'text-amber-300' : /^\[PvpRac\]|^>/.test(l) ? 'text-accent' : 'text-mist/80'

function Create({ onClose, onCreated }: { onClose: () => void; onCreated: (s: HostedServer) => void }) {
  const [name, setName] = useState('My Server')
  const [kind, setKind] = useState<ServerKind>('paper')
  const [versions, setVersions] = useState<string[] | null>(null)
  const [version, setVersion] = useState('')
  const [ram, setRam] = useState(3072)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    setVersions(null); setError('')
    window.api.servers.versions(kind).then(v => { setVersions(v); setVersion(v[0] ?? '') }).catch(e => setError(clean(e)))
  }, [kind])
  const go = async () => { setBusy(true); try { onCreated(await window.api.servers.create({ name, kind, mcVersion: version, ramMb: ram })) } catch (e) { setError(clean(e)); setBusy(false) } }
  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div role="dialog" aria-label="New server" className="glass w-[520px] rounded-lg p-6" onClick={e => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between"><h2 className="font-display text-xl font-semibold">Create a server</h2><button aria-label="Close" onClick={onClose} className="text-mist/60 hover:text-mist"><X size={18} /></button></div>
        <input className={inputCls + ' mb-4 w-full'} maxLength={32} value={name} onChange={e => setName(e.target.value)} placeholder="Server name" />
        <div className="mb-4 grid grid-cols-3 gap-2">
          {KINDS.map(k => <button key={k.id} onClick={() => setKind(k.id)} className={`rounded-lg border p-3 text-left transition-colors ${kind === k.id ? 'border-accent bg-accent/10' : 'border-reed hover:border-white/25'}`}><div className="font-medium">{k.label}</div><div className="mt-1 text-xs text-mist/55">{k.help}</div></button>)}
        </div>
        <label className="mb-1 block text-sm text-mist/65">Minecraft version</label>
        <NSelect className={inputCls + ' mb-4 w-full'} value={version} onChange={e => setVersion(e.target.value)} disabled={!versions}>
          {!versions && <option>Loading…</option>}{versions?.map(v => <option key={v} value={v}>{v}</option>)}
        </NSelect>
        <label className="mb-1 block text-sm text-mist/65">Memory: {(ram / 1024).toFixed(1)} GB</label>
        <input type="range" className="mb-5" min={1024} max={12288} step={512} value={ram} onChange={e => setRam(+e.target.value)} />
        {error && <p role="alert" className="mb-3 text-sm text-red-400">{error}</p>}
        <div className="flex justify-end gap-2"><button className={ghostBtn} onClick={onClose}>Cancel</button>
          <button disabled={!version || busy} onClick={go} className="btn-green">{busy ? 'Creating…' : 'Create and download'}</button></div>
      </div>
    </div>
  )
}

function Console({ s, state, remote = false, canSend = true }: { s: HostedServer; state: ServerState; remote?: boolean; canSend?: boolean }) {
  const [lines, setLines] = useState<string[]>([])
  const [cmd, setCmd] = useState('')
  const hist = useRef<string[]>([]), hi = useRef(-1)
  const box = useRef<HTMLDivElement>(null), stick = useRef(true)
  useEffect(() => {
    let live = true
    void window.api.servers.log(s.id).then(l => live && setLines(l))
    const off = window.api.onServerLog(m => { if (m.id === s.id) setLines(l => (l.length > 5000 ? [...l.slice(-3500), m.line] : [...l, m.line])) })
    return () => { live = false; off() }
  }, [s.id])
  // A server that runs on another PC writes its last lines into the shared folder: read them again every few seconds.
  useEffect(() => { if (!remote) return; const t = setInterval(() => { void window.api.servers.log(s.id).then(setLines).catch(() => undefined) }, 4000); return () => clearInterval(t) }, [remote, s.id])
  useEffect(() => { if (stick.current && box.current) box.current.scrollTop = box.current.scrollHeight }, [lines])
  const send = () => { const value = cmd.trim(); if (!value) return; hist.current.unshift(value); hi.current = -1; if (value.toLowerCase() === 'mspt' && s.kind !== 'paper') setLines(l => [...l, '[PvpRac] The mspt command is available on Paper servers only.']); else void window.api.servers.command(s.id, value); setCmd('') }
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div ref={box} onScroll={e => { const t = e.currentTarget; stick.current = t.scrollHeight - t.scrollTop - t.clientHeight < 40 }} className="min-h-0 flex-1 select-text overflow-y-auto rounded-lg border border-reed bg-black/40 p-3 font-mono text-[12px] leading-relaxed">
        {lines.length === 0 && <div className="text-mist/40">Start the server to see its output here.</div>}
        {lines.map((l, i) => <div key={i} className={`whitespace-pre-wrap break-all ${logCls(l)}`}>{l}</div>)}
      </div>
      <input className={inputCls + ' mt-2 font-mono'} disabled={(state === 'stopped' && !remote) || !canSend} placeholder={!canSend ? 'You are not allowed to send commands' : state === 'stopped' && !remote ? 'Server is stopped' : 'Type a command, like op Steve, and press Enter'} value={cmd}
        onChange={e => setCmd(e.target.value)} onKeyDown={e => {
          if (e.key === 'Enter') send()
          if (e.key === 'ArrowUp') { hi.current = Math.min(hist.current.length - 1, hi.current + 1); setCmd(hist.current[hi.current] ?? '') }
          if (e.key === 'ArrowDown') { hi.current = Math.max(-1, hi.current - 1); setCmd(hist.current[hi.current] ?? '') }
        }} />
    </div>
  )
}

function Files({ s, state }: { s: HostedServer; state: ServerState }) {
  const [path, setPath] = useState('')
  const [list, setList] = useState<FileEntry[]>([])
  const [edit, setEdit] = useState<{ rel: string; text: string } | null>(null)
  const [url, setUrl] = useState('')
  const [msg, setMsg] = useState('')
  const join = (n: string) => (path ? `${path}/${n}` : n)
  const load = useCallback(() => { window.api.servers.files(s.id, path).then(setList).catch(e => setMsg(clean(e))) }, [s.id, path])
  useEffect(load, [load])
  const addon = s.kind === 'paper' ? 'plugins' : s.kind === 'fabric' ? 'mods' : null
  const isText = (n: string) => /\.(txt|json|yml|yaml|properties|toml|cfg|conf|log|md|mcmeta)$/i.test(n)

  if (edit) return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center justify-between text-sm"><span className="font-mono text-mist/70">{edit.rel}</span>
        <div className="flex gap-2"><button className={ghostBtn} onClick={() => setEdit(null)}>Close</button>
          <button className="btn-green" onClick={async () => { await window.api.servers.writeFile(s.id, edit.rel, edit.text); setMsg('Saved.'); setEdit(null) }}>Save</button></div></div>
      <textarea spellCheck={false} className={inputCls + ' min-h-0 flex-1 resize-none select-text font-mono text-xs'} value={edit.text} onChange={e => setEdit({ ...edit, text: e.target.value })} />
    </div>)

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      {state !== 'stopped' && <p className="text-xs text-amber-300/80">Stop the server to rename files or plugins safely.</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button className={ghostBtn + ' flex items-center gap-1.5'} disabled={!path} onClick={() => setPath(path.split('/').slice(0, -1).join('/'))}><ArrowUp size={14} />Up</button>
        <span className="font-mono text-sm text-mist/60">/{path}</span>
        <div className="ml-auto flex gap-2">
          <button className={ghostBtn + ' flex items-center gap-1.5'} onClick={async () => { if (await window.api.servers.addFiles(s.id, path)) load() }}><Upload size={14} />Add files</button>
          {addon && <button className={ghostBtn} onClick={() => setPath(addon)}>{addon === 'plugins' ? 'Plugins' : 'Mods'} folder</button>}
          <button className={ghostBtn + ' flex items-center gap-1.5'} onClick={() => window.api.servers.openFolder(s.id, path)}><FolderOpen size={14} />Open</button>
        </div>
      </div>
      {addon && <div className="flex gap-2"><input className={inputCls + ' flex-1'} placeholder={`Paste a direct https link to a ${addon === 'plugins' ? 'plugin' : 'mod'} .jar to download it into this folder`} value={url} onChange={e => setUrl(e.target.value)} />
        <button className={ghostBtn + ' flex items-center gap-1.5'} disabled={!url} onClick={async () => { try { setMsg(`Downloaded ${await window.api.servers.downloadJar(s.id, path || addon, url)}.`); setUrl(''); load() } catch (e) { setMsg(clean(e)) } }}><Download size={14} />Download</button></div>}
      {msg && <p role="status" className="text-sm text-mist/65">{msg}</p>}
      <ul className="min-h-0 flex-1 divide-y divide-reed/60 overflow-y-auto rounded-lg border border-reed">
        {list.length === 0 && <li className="p-4 text-sm text-mist/40">Empty. The server creates its files the first time it starts.</li>}
        {list.map(f => (
          <li key={f.name} className="flex items-center gap-3 px-3 py-2 text-sm hover:bg-white/5">
            {f.dir ? <Folder size={16} className="text-accent" /> : <FileIcon size={16} className="text-mist/50" />}
            <button className="min-w-0 flex-1 truncate text-left" onClick={async () => { if (f.dir) setPath(join(f.name)); else if (isText(f.name)) setEdit({ rel: join(f.name), text: await window.api.servers.readFile(s.id, join(f.name)) }) }}>{f.name}</button>
            <span className="text-xs text-mist/40">{f.dir ? '' : fmt(f.size)}</span>
            {!f.dir && <button title="Rename file or plugin" aria-label={`Rename ${f.name}`} disabled={state !== 'stopped'} className="text-mist/40 hover:text-white disabled:opacity-25" onClick={async () => { const name = prompt('New file name', f.name); if (name && name.trim() && name.trim() !== f.name) { try { await window.api.servers.renameFile(s.id, join(f.name), name.trim()); setMsg(`Renamed to ${name.trim()}.`); load() } catch (e) { setMsg(clean(e)) } } }}><span className="text-xs font-semibold">Rename</span></button>}
            <button aria-label={`Delete ${f.name}`} className="text-mist/40 hover:text-red-400" onClick={async () => { if (confirm(`Delete ${f.name}?`)) { await window.api.servers.deleteFile(s.id, join(f.name)); load() } }}><Trash2 size={14} /></button>
          </li>))}
      </ul>
    </div>)
}

function Backups({ s, state }: { s: HostedServer; state: ServerState }) {
  const [list, setList] = useState<BackupEntry[]>([])
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const load = useCallback(() => { void window.api.servers.backups(s.id).then(setList) }, [s.id])
  useEffect(load, [load])
  const run = async (f: () => Promise<unknown>, ok: string) => { setBusy(true); setMsg(''); try { await f(); setMsg(ok) } catch (e) { setMsg(clean(e)) } setBusy(false); load() }
  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex items-center justify-between"><p className="text-sm text-mist/60">Backups hold your worlds, plugins and settings. Restoring needs the server stopped.</p>
        <button disabled={busy} className="btn-green flex items-center gap-2" onClick={() => run(() => window.api.servers.backup(s.id), 'Backup created.')}><Archive size={15} />{busy ? 'Working…' : 'Back up now'}</button></div>
      {msg && <p role="status" className="text-sm text-mist/70">{msg}</p>}
      <ul className="min-h-0 flex-1 divide-y divide-reed/60 overflow-y-auto rounded-lg border border-reed">
        {list.length === 0 && <li className="p-4 text-sm text-mist/40">No backups yet.</li>}
        {list.map(b => (
          <li key={b.name} className="flex items-center gap-3 px-3 py-2.5 text-sm">
            <Archive size={16} className="text-mist/50" /><span className="flex-1 truncate">{new Date(b.time).toLocaleString()} <span className="text-mist/40">{fmt(b.size)}</span></span>
            <button disabled={busy || state !== 'stopped'} title={state !== 'stopped' ? 'Stop the server first' : ''} className={ghostBtn + ' py-1 disabled:opacity-40'} onClick={() => confirm('Restore this backup? Current worlds and plugins will be replaced.') && run(() => window.api.servers.restore(s.id, b.name), 'Backup restored.')}>Restore</button>
            <button aria-label="Delete backup" className="text-mist/40 hover:text-red-400" onClick={() => run(() => window.api.servers.deleteBackup(s.id, b.name), 'Backup deleted.')}><Trash2 size={14} /></button>
          </li>))}
      </ul>
    </div>)
}

function ServerSettings({ s, state, onChanged, onRemoved }: { s: HostedServer; state: ServerState; onChanged: () => void; onRemoved: () => void }) {
  const [props, setProps] = useState<Record<string, string>>({})
  const [kind, setKind] = useState<ServerKind>(s.kind)
  const [versions, setVersions] = useState<string[]>([])
  const [version, setVersion] = useState(s.mcVersion)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const stopped = state === 'stopped'
  useEffect(() => { void window.api.servers.props(s.id).then(setProps) }, [s.id])
  useEffect(() => { window.api.servers.versions(kind).then(v => { setVersions(v); if (!v.includes(version)) setVersion(v[0] ?? '') }).catch(() => setVersions([])) }, [kind]) // eslint-disable-line
  const setP = async (k: string, v: string) => setProps(await window.api.servers.setProp(s.id, k, v))
  const txt = (k: string, ph = '') => <input className={inputCls + ' w-56'} placeholder={ph} defaultValue={props[k] ?? ''} key={k + (props[k] ?? '')} onBlur={e => e.target.value !== (props[k] ?? '') && void setP(k, e.target.value)} />
  const bool = (k: string, d = false) => <Toggle label={k} on={(props[k] ?? String(d)) === 'true'} onChange={v => void setP(k, String(v))} />
  return (
    <div className="h-full overflow-y-auto pr-2">
      <Row title="Version" help={stopped ? 'Switching makes a backup first, then downloads the new server files. Your worlds are kept.' : 'Stop the server to change its version.'}>
        <div className="flex items-center gap-2">
          <NSelect className={inputCls} value={kind} disabled={!stopped} onChange={e => setKind(e.target.value as ServerKind)}>{KINDS.map(k => <option key={k.id} value={k.id}>{k.label}</option>)}</NSelect>
          <NSelect className={inputCls} value={version} disabled={!stopped} onChange={e => setVersion(e.target.value)}>{[...new Set([version, ...versions])].map(v => <option key={v}>{v}</option>)}</NSelect>
          <button className={ghostBtn} disabled={!stopped || busy || (kind === s.kind && version === s.mcVersion)} onClick={async () => { setBusy(true); setMsg('Changing version…'); try { await window.api.servers.changeVersion(s.id, kind, version); setMsg('Version changed.'); onChanged() } catch (e) { setMsg(clean(e)) } setBusy(false) }}>Apply</button>
        </div>
      </Row>
      {msg && <p role="status" className="py-2 text-sm text-mist/70">{msg}</p>}
      <Row title="Memory" help={`${(s.ramMb / 1024).toFixed(1)} GB`}><input type="range" className="w-48" min={1024} max={16384} step={512} value={s.ramMb} onChange={e => { void window.api.servers.update(s.id, { ramMb: +e.target.value }).then(onChanged) }} /></Row>
      <Row title="Port" help="Friends connect to your address with this port. Forward it on your router to play over the internet."><input className={inputCls + ' w-24'} defaultValue={s.port} disabled={!stopped} onBlur={e => { const n = parseInt(e.target.value, 10); if (n >= 1024 && n < 65536 && n !== s.port) void window.api.servers.setProp(s.id, 'server-port', String(n)).then(onChanged) }} /></Row>
      <Row title="Message of the day">{txt('motd', 'A PvpRac server')}</Row>
      <Row title="Max players">{txt('max-players', '20')}</Row>
      <Row title="Difficulty"><NSelect className={inputCls} value={props.difficulty ?? 'easy'} onChange={e => void setP('difficulty', e.target.value)}>{['peaceful', 'easy', 'normal', 'hard'].map(d => <option key={d}>{d}</option>)}</NSelect></Row>
      <Row title="Game mode"><NSelect className={inputCls} value={props.gamemode ?? 'survival'} onChange={e => void setP('gamemode', e.target.value)}>{['survival', 'creative', 'adventure', 'spectator'].map(d => <option key={d}>{d}</option>)}</NSelect></Row>
      <Row title="Online mode" help="Turn off to let offline (cracked) accounts join.">{bool('online-mode', true)}</Row>
      <Row title="Whitelist" help="Only listed players can join. Use the console: whitelist add Name.">{bool('white-list')}</Row>
      <Row title="PvP">{bool('pvp', true)}</Row>
      <Row title="Delete server" help="Removes the server and all of its files, including worlds and backups.">
        <button className={ghostBtn + ' flex items-center gap-2'} disabled={!stopped} onClick={async () => { if (confirm(`Delete ${s.name} and every file in it?`)) { await window.api.servers.remove(s.id); onRemoved() } }}><Trash2 size={15} />Delete</button>
      </Row>
    </div>)
}

function MetricCard({ icon: Icon, label, value, detail, percent }: { icon: typeof Cpu; label: string; value: string; detail: string; percent?: number | null }) {
  const pct = typeof percent === 'number' ? Math.max(0, Math.min(100, percent)) : null
  return <div className="min-w-0 rounded-lg border border-reed bg-black/25 px-3 py-3">
    <div className="flex items-center gap-2 text-xs text-mist/50"><Icon size={14} className="text-accent" />{label}</div>
    <div className="mt-1 truncate font-display text-lg font-semibold tabular-nums">{value}</div>
    <div className="mt-0.5 truncate text-[11px] text-mist/45">{detail}</div>
    {pct !== null && <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-accent transition-all" style={{ width: `${pct}%` }} /></div>}
  </div>
}

export function Servers() {
  const [servers, setServers] = useState<HostedServer[]>([])
  const [states, setStates] = useState<Record<string, ServerState>>({})
  const [setup, setSetup] = useState<Record<string, ServerStatusMsg>>({})
  const [sel, setSel] = useState<string | null>(null)
  const [tab, setTab] = useState<'console' | 'files' | 'backups' | 'sharing' | 'settings'>('console')
  const [creating, setCreating] = useState(false)
  const [lan, setLan] = useState<string | null>(null)
  const [metrics, setMetrics] = useState<ServerMetrics | null>(null)
  const [copiedAddress, setCopiedAddress] = useState('')
  const [err, setErr] = useState('')
  const [share, setShare] = useState<ShareStatus | null>(null)

  const cur = servers.find(s => s.id === sel) ?? null
  const load = useCallback(async () => { const r = await window.api.servers.list(); setServers(r.servers); setStates(r.states); setSel(c => (c && r.servers.some(x => x.id === c) ? c : r.servers[0]?.id ?? null)) }, [])
  useEffect(() => { void load(); void window.api.servers.address().then(a => setLan(a.lan)) }, [load])
  useEffect(() => window.api.onServerStatus(m => { setStates(s => ({ ...s, [m.id]: m.state })); setSetup(s => ({ ...s, [m.id]: m })) }), [])
  useEffect(() => { if (!cur) { setMetrics(null); return } let live = true; const refreshMetrics = () => void window.api.servers.metrics(cur.id).then(v => { if (live) setMetrics(v) }).catch(() => {}); refreshMetrics(); const t = window.setInterval(refreshMetrics, 5000); return () => { live = false; window.clearInterval(t) } }, [cur?.id])
  const state: ServerState = cur ? states[cur.id] ?? 'stopped' : 'stopped'
  // A shared server: who runs it, and what this player may do. Re-read every few seconds because other PCs change it.
  const loadShare = useCallback(() => { if (!cur) { setShare(null); return } void window.api.share.status(cur.id).then(setShare).catch(() => setShare(null)) }, [cur?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setShare(null); loadShare(); if (!cur?.dir) return; const t = setInterval(loadShare, 4000); return () => clearInterval(t) }, [cur?.id, cur?.dir, state, loadShare])
  const shared = !!share?.shared
  const allowed = (k: keyof NonNullable<ShareStatus['perms']>) => !shared || !!share?.perms?.[k]
  const remote = shared && !!share?.lock?.live && !share.lock.mine && state === 'stopped'
  const moving = shared && !!share?.waiting
  const prep = cur ? setup[cur.id] : undefined
  const joinShared = async () => {
    setErr('')
    try {
      const folder = await window.api.share.pickFolder(); if (!folder) return
      await window.api.share.join(folder)
      await load(); toast('Request sent. The owner has to accept you.')
    } catch (e) { setErr(clean(e)) }
  }
  const act = (f: () => Promise<unknown>) => { setErr(''); void f().catch(e => setErr(clean(e))) }
  const tabBtn = (id: typeof tab, label: string) => <button key={id} type="button" onClick={() => setTab(id)} className={`nb tab ${tab === id ? 'on' : ''}`}>{label}</button>
  const b = 'flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium disabled:opacity-35'

  return (
    <div className="flex h-full gap-4">
      <aside className="glass flex w-60 shrink-0 flex-col rounded-lg p-3">
        <button onClick={() => setCreating(true)} className="btn-green mb-2 flex items-center justify-center gap-2"><Plus size={16} />New server</button>
        <button onClick={() => void joinShared()} className={`${ghostBtn} mb-3 rounded-lg flex items-center justify-center gap-2`}><Users size={15} />Join shared server</button>
        <div className="min-h-0 flex-1 space-y-1 overflow-y-auto">
          {servers.length === 0 && <p className="px-2 py-4 text-sm text-mist/45">No servers yet. Create one in two clicks.</p>}
          {servers.map(s => (
            <div key={s.id} className={`group flex items-center gap-1 rounded-lg ${s.id === sel ? 'bg-white/10' : 'hover:bg-white/5'}`}>
              <button onClick={() => setSel(s.id)} className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-left">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${(states[s.id] ?? 'stopped') === 'running' ? 'bg-accent' : (states[s.id] ?? 'stopped') === 'stopped' ? 'bg-mist/30' : 'bg-amber-400'}`} />
                <span className="min-w-0"><span className="block truncate text-sm font-medium">{s.name}</span><span className="block text-xs text-mist/50">{s.kind} {s.mcVersion}</span></span>
              </button>
              <button title="Delete server" aria-label={`Delete ${s.name}`} disabled={(states[s.id] ?? 'stopped') !== 'stopped'} className="mr-1 rounded-md p-1.5 text-mist/30 opacity-0 transition hover:bg-red-500/10 hover:text-red-300 disabled:pointer-events-none group-hover:opacity-100 focus:opacity-100" onClick={async () => { if (confirm(`Delete ${s.name} and all files, worlds, and backups?`)) { await window.api.servers.remove(s.id); if (sel === s.id) setSel(null); await load() } }}><Trash2 size={14} /></button>
            </div>))}
        </div>
      </aside>

      <section className="glass flex min-w-0 flex-1 flex-col rounded-lg p-5">
        {!cur ? <div className="grid flex-1 place-items-center text-mist/50">Pick or create a server</div> : (<>
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-0"><h1 className="truncate text-[22px] font-semibold">{cur.name}</h1>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-mist/55"><span>{cur.kind} {cur.mcVersion}</span><button title="Copy localhost address" onClick={() => { void navigator.clipboard.writeText(`localhost:${cur.port}`); setCopiedAddress('localhost'); window.setTimeout(() => setCopiedAddress(''), 1400) }} className="inline-flex items-center gap-1 rounded-md border border-reed px-2 py-1 hover:border-white/25 hover:text-white">localhost:{cur.port}<Copy size={11}/>{copiedAddress === 'localhost' ? 'Copied' : ''}</button>{lan && <button title="Copy LAN address" onClick={() => { void navigator.clipboard.writeText(`${lan}:${cur.port}`); setCopiedAddress('lan'); window.setTimeout(() => setCopiedAddress(''), 1400) }} className="inline-flex items-center gap-1 rounded-md border border-reed px-2 py-1 hover:border-white/25 hover:text-white">LAN {lan}:{cur.port}<Copy size={11}/>{copiedAddress === 'lan' ? 'Copied' : ''}</button>}</p></div>
            <span className={`rounded-full px-3 py-1 text-xs font-medium ${remote ? STATE_STYLE.running : STATE_STYLE[state]} ${remote || moving ? '' : 'capitalize'}`}>{moving ? 'Moving to this PC…' : remote ? `Running on ${share?.lock?.holder}'s PC` : state}</span>
            <div className="ml-auto flex gap-2">
              <button className={`${b} btn-green`} disabled={state !== 'stopped' || !!prep?.label || remote || moving || !(allowed('start') || allowed('restart'))} title={remote ? 'It is running on another PC. Press Restart to move it here.' : undefined} onClick={() => act(() => window.api.servers.start(cur.id).then(loadShare))}><Play size={14} fill="currentColor" />Start</button>
              <button className={`${b} border border-reed hover:border-white/25`} disabled={(state !== 'running' && state !== 'starting' && !remote) || !allowed('stop')} onClick={() => act(() => window.api.servers.stop(cur.id).then(loadShare))}><Square size={13} />Stop</button>
              <button className={`${b} border border-reed hover:border-white/25`} disabled={state === 'stopping' || moving || !allowed('restart')} title={remote ? 'Stops it on the other PC and starts it on this one' : undefined} onClick={() => act(() => window.api.servers.restart(cur.id).then(loadShare))}><RotateCw size={14} />{remote ? 'Move here' : 'Restart'}</button>
              <button className={`${b} border border-reed text-red-300 hover:bg-white/10`} disabled={state === 'stopped' || !allowed('stop')} onClick={() => act(() => window.api.servers.kill(cur.id))}><Skull size={14} />Kill</button>
            </div>
          </div>
          {prep?.label && <div className="mt-3 rounded-lg bg-white/5 px-3 py-2 text-sm text-mist/80">{prep.label}…</div>}
          {prep?.error && <div className="mt-3 flex items-center justify-between rounded-lg bg-red-500/15 px-3 py-2 text-sm text-red-300">{prep.error}<button className="underline" onClick={() => act(() => window.api.servers.retrySetup(cur.id))}>Try again</button></div>}
          {err && <p role="alert" className="mt-3 text-sm text-red-300">{err}</p>}
          <div className="mt-4 grid grid-cols-2 gap-2 xl:grid-cols-4">
            <MetricCard icon={Cpu} label="CPU usage" value={metrics?.cpuPercent == null ? '—' : `${metrics.cpuPercent.toFixed(1)}%`} detail={state === 'running' ? 'Server process' : 'Server is not running'} percent={metrics?.cpuPercent} />
            <MetricCard icon={MemoryStick} label="RAM usage" value={metrics?.ramBytes == null ? '—' : fmt(metrics.ramBytes)} detail={`Limit ${fmt(metrics?.ramLimitBytes ?? cur.ramMb * 1048576)}`} percent={metrics?.ramBytes == null ? null : (metrics.ramBytes / (metrics.ramLimitBytes || 1)) * 100} />
            <MetricCard icon={HardDrive} label="Server storage" value={metrics ? fmt(metrics.storageBytes) : '—'} detail={metrics ? `${fmt(metrics.diskFreeBytes)} free on drive` : 'Measuring server folder'} />
            <MetricCard icon={RotateCw} label="Uptime" value={metrics ? uptime(metrics.uptimeSeconds) : '—'} detail={state === 'running' ? 'Current session' : 'Starts when server is online'} />
          </div>
          <div className="tabs mt-4">{tabBtn('console', 'Console')}{tabBtn('files', 'Files')}{tabBtn('backups', 'Backups')}{tabBtn('sharing', shared ? 'Sharing' : 'Share')}{tabBtn('settings', 'Settings')}</div>
          <div className="min-h-0 flex-1 pt-3" key={cur.id + tab}>
            {tab === 'console' && (allowed('console') ? <Console s={cur} state={state} remote={remote} canSend={allowed('commands')} /> : <p className="text-sm text-mist/50">The owner has not allowed you to see the console.</p>)}
            {tab === 'files' && (allowed('files') ? <Files s={cur} state={state} /> : <p className="text-sm text-mist/50">The owner has not allowed you to use the files.</p>)}
            {tab === 'backups' && (allowed('backups') ? <Backups s={cur} state={state} /> : <p className="text-sm text-mist/50">The owner has not allowed you to use backups.</p>)}
            {tab === 'sharing' && <SharePanel s={cur} state={state} share={share} onChanged={() => { loadShare(); void load() }} />}
            {tab === 'settings' && <ServerSettings s={cur} state={state} onChanged={load} onRemoved={() => { setSel(null); void load() }} />}
          </div>
        </>)}
      </section>
      {creating && <Create onClose={() => setCreating(false)} onCreated={async s => { setCreating(false); await load(); setSel(s.id); setTab('console') }} />}
    </div>
  )
}
