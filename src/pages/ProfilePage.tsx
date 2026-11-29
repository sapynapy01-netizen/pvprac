import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Box, Clock, Compass, Copy, FolderOpen, Globe, Layers, RefreshCw, ScrollText, Search, Settings2, Trash2, Wrench, X } from 'lucide-react'
import type { CrashAnalysis, InstalledItem, LaunchState, McVersionInfo, MigrateResult, Profile, SystemInfo, WorldEntry } from '@shared/types'
import bgImg from '../assets/bg.webp'
import { PlayButton } from '../components/PlayButton'
import { ModInstallDialog } from '../components/ModInstallDialog'
import { CrashHelper } from '../components/CrashHelper'
import { ProfileIcon, profileSubtitle } from '../components/ProfileIcon'
import { Row, Toggle, ghostBtn, inputCls } from '../components/ui'

const clean = (e: unknown) => (e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
export type ProfileTab = 'content' | 'worlds' | 'logs' | 'settings'
const TYPE_LABEL: Record<string, string> = { mod: 'Mod', modpack: 'Modpack', resourcepack: 'Resource pack', shader: 'Shader' }
const FILTERS = [{ id: 'all', label: 'All' }, { id: 'mod', label: 'Mods' }, { id: 'resourcepack', label: 'Resource packs' }, { id: 'shader', label: 'Shaders' }]
const tabCls = (on: boolean) => `flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold transition ${on ? 'border-accent/60 bg-white/[0.12] text-white' : 'border-transparent text-white/55 hover:bg-white/[0.06] hover:text-white'}`
const fmtTime = (s = 0) => s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m` : `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`
const ago = (iso?: string) => { if (!iso) return 'Never'; const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000); return d <= 0 ? 'Today' : d === 1 ? 'Yesterday' : `${d} days ago` }

export function ProfilePage({ profile, state, initialTab = 'content', onBack, onLaunch, onBrowse, onChanged }: {
  profile: Profile; state?: LaunchState; initialTab?: ProfileTab; onBack: () => void; onLaunch: () => void; onBrowse: () => void; onChanged: () => Promise<void>
}) {
  const [code, setCode] = useState('')
  const [tab, setTab] = useState<ProfileTab>(initialTab)
  const [sys, setSys] = useState<SystemInfo | null>(null)
  const [name, setName] = useState(profile.name)
  const [items, setItems] = useState<InstalledItem[]>([])
  const [filter, setFilter] = useState('all')
  const [q, setQ] = useState('')
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState('')
  const [log, setLog] = useState('')
  const [logQ, setLogQ] = useState('')
  const [shareUrl, setShareUrl] = useState('')
  const [worlds, setWorlds] = useState<{ path: string; worlds: WorldEntry[] } | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [verOpen, setVerOpen] = useState(false)
  const [versions, setVersions] = useState<McVersionInfo[]>([])
  const [pick, setPick] = useState('')
  const [snap, setSnap] = useState(false)
  const [result, setResult] = useState<MigrateResult | null>(null)
  const [verFor, setVerFor] = useState<InstalledItem | null>(null)
  const [crashView, setCrashView] = useState<CrashAnalysis | null>(null)

  const reload = useCallback(async () => { setItems(await window.api.browse.installed(profile.id)) }, [profile.id])
  useEffect(() => { void window.api.system().then(setSys); void reload() }, [reload, state?.stage])
  useEffect(() => { setName(profile.name) }, [profile.name])
  useEffect(() => { setTab(initialTab) }, [initialTab, profile.id])
  useEffect(() => { if (tab === 'logs') void window.api.logs.get(profile.id).then(setLog) }, [tab, profile.id, state?.stage])
  useEffect(() => { if (tab === 'worlds') void window.api.profiles.worlds(profile.id).then(setWorlds) }, [tab, profile.id])

  const save = async (patch: Partial<Profile>) => { try { await window.api.profiles.update(profile.id, patch); await onChanged() } catch (e) { setMsg(clean(e)) } }
  const maxRam = sys ? Math.max(2048, Math.min(16384, Math.floor((sys.totalMemMb * 0.75) / 512) * 512)) : 8192
  const shown = useMemo(() => items.filter(i => (filter === 'all' || i.type === filter) && i.title.toLowerCase().includes(q.toLowerCase())), [items, filter, q])
  const verList = useMemo(() => versions.filter(v => (snap || v.type === 'release') && (profile.loader !== 'fabric' || v.fabric)), [versions, snap, profile.loader])

  const openVersion = async () => {
    setResult(null); setVerOpen(true); setPick(profile.mcVersion)
    if (!versions.length) { try { setVersions((await window.api.versions()).versions) } catch (e) { setMsg(clean(e)) } }
  }
  const applyVersion = async () => {
    if (!pick || pick === profile.mcVersion) { setVerOpen(false); return }
    setBusy('version')
    try { const r = await window.api.profiles.changeVersion(profile.id, pick); setResult(r); await onChanged(); await reload() }
    catch (e) { setMsg(clean(e)); setVerOpen(false) }
    setBusy('')
  }
  const updateAll = async () => {
    setBusy('update'); setMsg('Checking for updates…')
    try { const r = await window.api.browse.updateAll(profile.id); setMsg(`Checked ${r.updated.length + r.failed.length} item(s).${r.failed.length ? ` ${r.failed.length} could not be updated.` : ' Everything is up to date.'}`); await reload() }
    catch (e) { setMsg(clean(e)) }
    setBusy('')
  }

  return (
    <div className="h-full overflow-y-auto px-7 pb-8 pt-10">
      <div className="mb-4 flex items-center gap-4">
        <button onClick={onBack} className="flex h-10 items-center gap-2 rounded-lg border border-white/15 bg-white/[0.07] px-4 text-sm font-bold text-white transition hover:bg-white/[0.14]"><ArrowLeft size={16} />Back</button>
        <input aria-label="Profile name" className="min-w-0 flex-1 bg-transparent font-display text-2xl font-bold outline-none focus:border-b focus:border-accent" value={name} maxLength={32}
          onChange={e => setName(e.target.value)} onBlur={() => name.trim() && name !== profile.name && void save({ name: name.trim() })} />
      </div>

      <div className="grid grid-cols-[290px_minmax(0,1fr)] gap-5 max-[900px]:grid-cols-1">
        {/* ---------- left: profile card ---------- */}
        <aside className="space-y-3">
          <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#111]/80 shadow-xl">
            <div className="relative flex h-36 items-center justify-center" style={{ backgroundImage: `linear-gradient(rgba(0,0,0,.55), rgba(0,0,0,.65)), url(${bgImg})`, backgroundSize: 'cover', backgroundPosition: 'center' }}>
              <ProfileIcon profile={profile} size={72} />
            </div>
            <div className="space-y-3 p-4">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-md border border-emerald-400/30 bg-emerald-500/15 px-2 py-1 font-semibold text-emerald-300">{profile.loader === 'fabric' ? 'Fabric' : 'Vanilla'}</span>
                <span className="text-white/55">{profileSubtitle(profile)}{profile.loaderVersion ? `, loader ${profile.loaderVersion}` : ''}</span>
              </div>
              <PlayButton state={state} onClick={onLaunch} label={`Play ${profile.name}`} />
              {state?.error && <p role="alert" className="text-xs text-red-400">{state.error}</p>}
              <button className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-white/12 bg-white/[0.06] text-sm font-semibold hover:bg-white/[0.12]" onClick={() => window.api.profiles.openFolder(profile.id)}><FolderOpen size={15} />Open folder</button>
              <button className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-white/12 bg-white/[0.06] text-sm font-semibold hover:bg-white/[0.12]"
                onClick={async () => { try { await window.api.profiles.duplicate(profile.id); await onChanged(); setMsg('Profile duplicated.') } catch (e) { setMsg(clean(e)) } }}><Copy size={15} />Duplicate profile</button>
            </div>
          </div>
          <div className="space-y-3 rounded-2xl border border-white/10 bg-[#111]/80 p-4 text-sm">
            <Stat icon={<Layers size={16} />} k="Content" v={`${items.length} installed`} />
            <Stat icon={<Clock size={16} />} k="Playtime" v={fmtTime(profile.playSeconds)} />
            <Stat icon={<Clock size={16} />} k="Last played" v={ago(profile.lastPlayed)} />
          </div>
        </aside>

        {/* ---------- right: tabs ---------- */}
        <section className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <div className="flex gap-1 rounded-xl border border-white/10 bg-[#111]/80 p-1">
              <button className={tabCls(tab === 'content')} onClick={() => setTab('content')}><Box size={15} />Content</button>
              <button className={tabCls(tab === 'worlds')} onClick={() => setTab('worlds')}><Globe size={15} />Worlds</button>
              <button className={tabCls(tab === 'logs')} onClick={() => setTab('logs')}><ScrollText size={15} />Logs</button>
              <button className={tabCls(tab === 'settings')} onClick={() => setTab('settings')}><Settings2 size={15} />Settings</button>
            </div>
            <div className="flex-1" />
            <button disabled={!!busy} onClick={() => void updateAll()} className="flex h-10 items-center gap-2 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 text-sm font-bold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"><RefreshCw size={15} className={busy === 'update' ? 'animate-spin' : ''} />Update all</button>
            <button onClick={() => void openVersion()} className="flex h-10 items-center gap-2 rounded-lg border border-white/15 bg-white/[0.07] px-3 text-sm font-bold hover:bg-white/[0.14]"><Wrench size={15} />Change version</button>
            <button onClick={onBrowse} className="btn-green flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-bold"><Compass size={15} />Add content</button>
          </div>
          {verFor && <ModInstallDialog profile={profile} projectId={verFor.id} title={verFor.title} icon={verFor.icon ?? null} pickVersion onClose={() => setVerFor(null)} onDone={m => { setVerFor(null); setMsg(m); void reload() }} />}
          {crashView && <CrashHelper analysis={crashView} onClose={() => setCrashView(null)} onPlayAgain={() => onLaunch()} />}
          {msg && <p role="status" className="mb-3 rounded-lg border border-white/10 bg-white/[0.05] px-3 py-2 text-sm text-white/75">{msg}</p>}

          {tab === 'content' && (
            <div>
              <div className="relative"><Search size={16} className="absolute left-3.5 top-3 text-white/40" /><input className="h-11 w-full rounded-xl border border-white/12 bg-[#111]/80 pl-10 pr-3 text-sm outline-none placeholder:text-white/35 focus:border-accent" placeholder="Search installed content" value={q} onChange={e => setQ(e.target.value)} /></div>
              <div className="mt-3 flex gap-1 rounded-xl border border-white/10 bg-[#111]/80 p-1">
                {FILTERS.map(f => <button key={f.id} onClick={() => setFilter(f.id)} className={`flex-1 ${tabCls(filter === f.id)} justify-center`}>{f.label}</button>)}
              </div>
              <div className="mt-3 overflow-hidden rounded-xl border border-white/10 bg-[#111]/80">
                <div className="grid grid-cols-[minmax(0,1fr)_110px_130px_70px_44px] gap-3 border-b border-white/10 bg-white/[0.04] px-4 py-2.5 text-xs font-bold text-white/55"><span>Name</span><span>Type</span><span>Version</span><span>On</span><span /></div>
                {shown.length === 0 && <p className="p-8 text-center text-sm text-white/40">{items.length === 0 ? 'Nothing installed yet. Press Add content to browse Modrinth.' : 'No matches.'}</p>}
                {shown.map(i => (
                  <div key={i.id} className={`grid grid-cols-[minmax(0,1fr)_110px_130px_70px_44px] items-center gap-3 border-b border-white/[0.06] px-4 py-2.5 text-sm last:border-0 ${i.enabled === false ? 'opacity-50' : ''}`}>
                    <div className="flex min-w-0 items-center gap-3">
                      {i.icon ? <img src={i.icon} alt="" loading="lazy" className="h-9 w-9 shrink-0 rounded-lg bg-white/5 object-cover" onError={e => { (e.currentTarget as HTMLImageElement).style.visibility = 'hidden' }} />
                        : <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/10 text-sm font-bold text-white/60">{i.title.slice(0, 1).toUpperCase()}</div>}
                      <div className="min-w-0"><div className="truncate font-bold">{i.title}</div><div className="truncate text-xs text-white/40">{i.manual ? 'Added by you' : i.dep ? 'Dependency' : 'Modrinth'}</div></div>
                    </div>
                    <span className="w-fit rounded-md border border-emerald-400/25 bg-emerald-500/10 px-2 py-0.5 text-xs text-emerald-300">{TYPE_LABEL[i.type] ?? i.type}</span>
                    {i.type === 'mod' && !i.manual
                      ? <button onClick={() => setVerFor(i)} title="Upgrade or downgrade this mod" className="truncate text-left text-xs text-white/70 underline-offset-2 hover:text-white hover:underline">{i.version || 'Versions'} ▾</button>
                      : <span className="truncate text-xs text-white/55">{i.version || '-'}</span>}
                    <Toggle on={i.enabled !== false} label={`Enable ${i.title}`} onChange={v => { void window.api.browse.toggle(profile.id, i.id, v).then(reload).catch(e => setMsg(clean(e))) }} />
                    <button aria-label={`Remove ${i.title}`} onClick={async () => { if (confirmId !== i.id) { setConfirmId(i.id); return } setConfirmId(null); await window.api.browse.remove(profile.id, i.id); await reload() }} onBlur={() => setConfirmId(null)}
                      className={`flex h-9 w-9 items-center justify-center rounded-lg border transition ${confirmId === i.id ? 'border-red-400 bg-red-500 text-white' : 'border-white/12 bg-white/[0.06] text-white/60 hover:border-red-400 hover:text-red-300'}`}>{confirmId === i.id ? <X size={16} /> : <Trash2 size={15} />}</button>
                  </div>))}
              </div>
              <p className="mt-2 text-xs text-white/35">Tip: click a mod's version to upgrade or downgrade it. The red button asks once more before removing. Switch a mod off to keep it without loading it.</p>
            </div>)}

          {tab === 'worlds' && (
            <div className="rounded-xl border border-white/10 bg-[#111]/80 p-4">
              <div className="mb-3 flex items-center"><h3 className="flex-1 font-display text-lg font-bold">Worlds</h3>{worlds && <button className={ghostBtn + ' flex items-center gap-2'} onClick={() => window.api.openPath(worlds.path)}><FolderOpen size={15} />Open saves folder</button>}</div>
              {worlds && worlds.worlds.length === 0 && <p className="py-8 text-center text-sm text-white/40">No worlds yet. Worlds you create in this profile appear here.</p>}
              <ul className="space-y-2">{worlds?.worlds.map(w => <li key={w.name} className="flex items-center gap-3 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2.5 text-sm"><Globe size={16} className="text-white/45" /><span className="flex-1 truncate font-semibold">{w.name}</span><span className="text-xs text-white/40">{new Date(w.modified).toLocaleDateString()}</span></li>)}</ul>
            </div>)}

          {tab === 'logs' && (
            <div className="rounded-xl border border-white/10 bg-[#111]/80 p-4">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <div className="relative min-w-[180px] flex-1"><Search size={15} className="absolute left-3 top-3 text-white/40" /><input className="h-10 w-full rounded-lg border border-white/12 bg-black/30 pl-9 pr-3 text-sm outline-none focus:border-accent" placeholder="Filter log lines" value={logQ} onChange={e => setLogQ(e.target.value)} /></div>
                <button className={ghostBtn} onClick={() => window.api.logs.get(profile.id).then(setLog)}>Refresh</button>
                <button className={ghostBtn} onClick={async () => { setMsg('Reading the log…'); try { setCrashView(await window.api.crash.analyze(profile.id, false)); setMsg('') } catch (e) { setMsg(clean(e)) } }}>Crash helper</button>
                <button className={ghostBtn} onClick={() => void navigator.clipboard.writeText(log)}>Copy</button>
                <button className="btn-green" onClick={async () => { setMsg('Uploading…'); try { const u = await window.api.logs.upload(profile.id); setShareUrl(u); await navigator.clipboard.writeText(u).catch(() => {}); setMsg('') } catch (e) { setMsg(clean(e)) } }}>Upload and copy link</button>
              </div>
              {shareUrl && <p className="mb-3 text-sm">Link copied: <button className="text-accent underline" onClick={() => window.api.openExternal(shareUrl)}>{shareUrl}</button> <span className="text-white/45">(usernames, paths, tokens and IPs were removed)</span></p>}
              <pre className="h-[420px] select-text overflow-auto whitespace-pre-wrap rounded-lg border border-white/10 bg-black/40 p-3 text-xs leading-relaxed text-white/80">{(log ? log.split('\n').filter(l => !logQ || l.toLowerCase().includes(logQ.toLowerCase())).map(l => l.includes('ERROR') || l.includes('Exception') ? `! ${l}` : l).join('\n') : 'No game log yet. Start this profile once and it will appear here.')}</pre>
            </div>)}

          {tab === 'settings' && (
            <div className="rounded-xl border border-white/10 bg-[#111]/80 p-5">
              <Row title="Minecraft version" help={`Currently ${profile.mcVersion}. Changing it moves all your mods to the new version.`}>
                <button className={ghostBtn} onClick={() => void openVersion()}>Change version</button>
              </Row>
              <Row title="Memory" help={profile.ramMb ? `${(profile.ramMb / 1024).toFixed(1)} GB for this profile.` : 'Using the global setting from Settings.'}>
                <div className="flex items-center gap-3">
                  {profile.ramMb ? <input type="range" aria-label="Memory" className="w-44" min={1024} max={maxRam} step={512} value={Math.min(profile.ramMb, maxRam)} onChange={e => void save({ ramMb: +e.target.value })} /> : null}
                  <Toggle on={!!profile.ramMb} label="Custom memory" onChange={v => void save({ ramMb: v ? 4096 : undefined })} />
                </div>
              </Row>
              <Row title="Java arguments" help="Leave empty to use the global arguments.">
                <textarea className={inputCls + ' h-16 w-72 resize-none'} spellCheck={false} defaultValue={profile.jvmArgs ?? ''} key={profile.id} onBlur={e => e.target.value !== (profile.jvmArgs ?? '') && void save({ jvmArgs: e.target.value })} />
              </Row>
              <Row title="Auto-join server" help="Joins this server as soon as the game loads (Minecraft 1.20.3 and newer). Example: play.example.net">
                <input className={inputCls + ' w-64'} spellCheck={false} placeholder="server address" defaultValue={profile.quickServer ?? ''} key={profile.id + 'qs'} onBlur={e => e.target.value !== (profile.quickServer ?? '') && void save({ quickServer: e.target.value.trim() })} />
              </Row>
              <Row title="Share profile" help="Copies a code with this profile's version, loader and mods. A friend pastes it on their launcher to get the same setup.">
                <button className={ghostBtn} onClick={async () => { try { await navigator.clipboard.writeText(await window.api.profiles.shareCode(profile.id)); setMsg('Share code copied.') } catch (e) { setMsg(clean(e)) } }}>Copy share code</button>
              </Row>
              <Row title="Import profile" help="Paste a share code to create a new profile with its mods.">
                <div className="flex gap-2"><input className={inputCls + ' w-44'} spellCheck={false} placeholder="pvprac:..." value={code} onChange={e => setCode(e.target.value)} />
                  <button className={ghostBtn} disabled={!code.trim()} onClick={async () => { try { setMsg('Importing...'); const r = await window.api.profiles.importCode(code); await onChanged(); setCode(''); setMsg(`Imported "${r.profile.name}": ${r.installed} mods installed${r.failed.length ? `, ${r.failed.length} unavailable` : ''}.`) } catch (e) { setMsg(clean(e)) } }}>Import</button></div>
              </Row>
              <Row title="Repair" help="Re-checks every game file the next time you press Play. Use this if the game will not start.">
                <button className={ghostBtn} onClick={async () => { await window.api.profiles.repair(profile.id); setMsg('Files will be re-checked on the next launch.') }}>Repair files</button>
              </Row>
              <Row title="Delete profile" help="Removes the profile. You can also delete its worlds and mods from disk.">
                {confirmDelete
                  ? <div className="flex gap-2"><button className={ghostBtn} onClick={async () => { await window.api.profiles.remove(profile.id, false); await onChanged(); onBack() }}>Keep files</button>
                      <button className="rounded-md bg-red-600 px-3 py-2 text-sm text-white hover:bg-red-500" onClick={async () => { await window.api.profiles.remove(profile.id, true); await onChanged(); onBack() }}>Delete everything</button></div>
                  : <button className={ghostBtn + ' flex items-center gap-2 hover:!border-red-400'} onClick={() => setConfirmDelete(true)}><Trash2 size={15} />Delete</button>}
              </Row>
            </div>)}
        </section>
      </div>

      {verOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-6 backdrop-blur-sm" onClick={() => !busy && setVerOpen(false)}>
          <div className="flex max-h-[80vh] w-[480px] max-w-full flex-col rounded-2xl border border-white/15 bg-[#111] p-5 shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center"><h2 className="flex-1 font-display text-2xl font-bold">Change version</h2><button disabled={!!busy} onClick={() => setVerOpen(false)} aria-label="Close" className="btn-dark flex h-9 w-9 items-center justify-center rounded-lg"><X size={16} /></button></div>
            {result ? (
              <div className="mt-4 space-y-3 overflow-y-auto text-sm">
                <p className="text-emerald-300">Now on Minecraft {profile.mcVersion}. {result.updated.length} item(s) moved to the new version.</p>
                {result.failed.length > 0 && <div><p className="mb-1 font-semibold text-amber-300">{result.failed.length} item(s) have no build for this version and were switched off:</p><ul className="space-y-1 text-xs text-white/60">{result.failed.map(f => <li key={f.title}>{f.title}</li>)}</ul></div>}
                <button className="btn-green h-10 w-full rounded-lg font-bold" onClick={() => setVerOpen(false)}>Done</button>
              </div>
            ) : (
              <>
                <p className="mt-1 text-xs text-white/45">Worlds and settings are kept. Every installed mod is re-installed for the new version automatically.</p>
                <label className="mt-3 flex items-center gap-2 text-xs text-white/55"><input type="checkbox" checked={snap} onChange={e => setSnap(e.target.checked)} />Show snapshots</label>
                <ul className="mt-3 min-h-[160px] flex-1 space-y-1 overflow-y-auto pr-1">
                  {versions.length === 0 && <li className="p-4 text-center text-sm text-white/40">Loading versions…</li>}
                  {verList.map(v => <li key={v.id}><button onClick={() => setPick(v.id)} className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-sm ${pick === v.id ? 'border-accent bg-white/[0.12]' : 'border-white/10 bg-white/[0.04] hover:bg-white/[0.08]'}`}><span className="font-semibold">{v.id}</span><span className="text-xs text-white/40">{v.id === profile.mcVersion ? 'current' : v.type}</span></button></li>)}
                </ul>
                <button disabled={!!busy || !pick || pick === profile.mcVersion} onClick={() => void applyVersion()} className="btn-green mt-4 h-11 w-full rounded-lg font-bold disabled:opacity-50">{busy === 'version' ? 'Updating mods…' : `Switch to ${pick || '...'}`}</button>
              </>)}
          </div>
        </div>)}
    </div>
  )
}

function Stat({ icon, k, v }: { icon: React.ReactNode; k: string; v: string }) {
  return <div className="flex items-center gap-3"><span className="text-white/45">{icon}</span><div><div className="text-xs font-bold text-white/85">{k}</div><div className="text-xs text-white/45">{v}</div></div></div>
}
