import { useEffect, useRef, useState } from 'react'
import { Check, ChevronUp, Clock, LayoutGrid, Newspaper, Package, Plus, Square, Settings as Cog, User, Server as ServerIcon } from 'lucide-react'
import type { HostedServer, LaunchState, Profile, PublicAccount, ServerState, SkinInfo } from '@shared/types'
import { bannerFor } from '../lib/banners'
import { Player } from '../components/Player'
import { Face } from '../components/Face'
import { PlayButton } from '../components/PlayButton'
import { ProfileIcon, profileSubtitle } from '../components/ProfileIcon'
import { useNews } from '../lib/news'

const skinCache: Record<string, SkinInfo | null> = {}

/** Forces a re-render every second so "X seconds ago" labels stay live instead of freezing until something else updates. */
export function useTicker(ms = 1000) {
  const [, setN] = useState(0)
  useEffect(() => { const t = setInterval(() => setN(n => n + 1), ms); return () => clearInterval(t) }, [ms])
}

export function timeAgo(iso?: string): string {
  if (!iso) return ''
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  const [n, unit] = s < 60 ? [Math.floor(s), 'second'] : s < 3600 ? [Math.floor(s / 60), 'minute'] : s < 86400 ? [Math.floor(s / 3600), 'hour'] : [Math.floor(s / 86400), 'day']
  return n < 1 && unit === 'second' ? 'just now' : `${n} ${unit}${n === 1 ? '' : 's'} ago`
}

export function Home(p: {
  states: Record<string, LaunchState>; profiles: Profile[]; selected: string; account: PublicAccount | null; accounts: PublicAccount[]; animate: boolean
  onLaunch: (id: string) => void; onAddAccount: () => void; onSelectAccount: (id: string) => void
  onOpenProfile: (id: string) => void; onSettings: () => void; onNew: () => void; onSelect: (id: string) => void; onAll: () => void; onServers: () => void; onMods: () => void; onNewWith: (version: string) => void
}) {
  useTicker(1000)
  const { news } = useNews()
  const [skins, setSkins] = useState<Record<string, SkinInfo | null>>(() => ({ ...skinCache }))
  const [steve, setSteve] = useState<SkinInfo | null>(skinCache['__steve'] ?? null)
  useEffect(() => { if (!steve) void window.api.skin({ type: 'offline', uuid: '', name: 'Steve' }).then(s => { skinCache['__steve'] = s; setSteve(s) }) }, [steve])
  const [open, setOpen] = useState(false)
  const [servers, setServers] = useState<{ servers: HostedServer[]; states: Record<string, ServerState> }>({ servers: [], states: {} })
  const menu = useRef<HTMLDivElement>(null)
  useEffect(() => { void window.api.servers.list().then(setServers) }, [])
  useEffect(() => {
    let live = true
    for (const a of p.accounts) {
      if (a.id in skinCache) continue
      void window.api.skin({ type: a.type, uuid: a.uuid, name: a.name }).then(s => {
        skinCache[a.id] = s
        if (live) setSkins(m => ({ ...m, [a.id]: s }))
      })
    }
    const t = setTimeout(() => {
      for (const a of p.accounts) void window.api.skin({ type: a.type, uuid: a.uuid, name: a.name }).then(s => { if (live && s) { skinCache[a.id] = s; setSkins(m => ({ ...m, [a.id]: s })) } })
    }, 4000)
    return () => { live = false; clearTimeout(t) }
  }, [p.accounts])
  useEffect(() => window.api.onSkinUpdated(m => {
    const acc = p.accounts.find(a => a.uuid === m.uuid)
    if (acc) { skinCache[acc.id] = m.skin; setSkins(s => ({ ...s, [acc.id]: m.skin })) }
  }), [p.accounts])
  const skin = (p.account ? skins[p.account.id] : null) ?? steve
  const skinReady = true // show the built-in Steve skin immediately while the account skin loads
  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent) => { if (!menu.current?.contains(e.target as Node)) setOpen(false) }
    addEventListener('mousedown', h); return () => removeEventListener('mousedown', h)
  }, [open])

  const sel = p.profiles.find(x => x.id === p.selected) ?? p.profiles[0] ?? null
  const recent = [...p.profiles].sort((a, b) => (b.lastPlayed ?? '').localeCompare(a.lastPlayed ?? '')).filter(x => !!x.lastPlayed).slice(0, 3)
  if (recent.length === 0 && p.profiles.length > 0) recent.push(p.profiles.find(x => x.id === p.selected) ?? p.profiles[0])
  const totalSec = p.profiles.reduce((n, x) => n + (x.playSeconds ?? 0), 0)
  const mostPlayed = [...p.profiles].sort((a, b) => (b.playSeconds ?? 0) - (a.playSeconds ?? 0))[0]

  return (
    <div className="h-full overflow-y-auto px-6 pb-6 pt-11">
      <div className="mx-auto grid max-w-[1500px] grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-4">
          {/* ---------- hero: the selected version's banner with your skin on top ---------- */}
          <section className={`relative h-[clamp(320px,48vh,540px)] shrink-0 rounded-2xl border border-white/10 shadow-[0_14px_40px_rgba(0,0,0,.45)] ${open ? 'z-30' : ''}`}>
            <div className="absolute inset-0 overflow-hidden rounded-2xl">
              <img src={bannerFor(sel?.mcVersion ?? '1.21')} alt="" draggable={false} className={`absolute inset-0 h-full w-full object-cover object-center ${p.animate ? 'hero-drift' : ''}`} />
              <div className="absolute inset-0 bg-gradient-to-b from-black/10 via-transparent to-black/65" />
            </div>
            <div className="absolute inset-x-0 top-4 flex flex-col items-center">
              <div className="mb-2 rounded-xl border border-white/15 bg-black/55 px-4 py-1.5 text-center shadow-lg backdrop-blur-md">
                <div className="font-display text-lg font-bold leading-tight text-white">{p.account?.name ?? 'No account'}</div>
                {!p.account && <button onClick={p.onAddAccount} className="text-xs font-bold text-accent hover:underline">Sign in to play</button>}
              </div>
              <Player skin={skin} scale={5} ready={skinReady} />
            </div>
            <div ref={menu} className="absolute bottom-4 left-1/2 z-20 w-[min(460px,86%)] -translate-x-1/2">
              {open && (
                <div className="absolute bottom-full left-0 right-0 z-50 mb-3 overflow-hidden rounded-2xl border border-white/10 bg-[#0e110c] shadow-[0_24px_60px_rgba(0,0,0,.7)]">
                  <div className="flex items-center justify-between px-4 pb-1.5 pt-3">
                    <span className="text-[11px] font-bold uppercase tracking-[.18em] text-white/45">Accounts</span>
                    <button onClick={() => { setOpen(false); p.onAddAccount() }} className="flex items-center gap-1 text-xs font-bold text-accent hover:underline"><User size={13} />Add or manage</button>
                  </div>
                  <div className="max-h-[176px] overflow-y-auto px-2 pb-2">
                    {p.accounts.length === 0 && <p className="px-3 py-3 text-sm text-white/45">No accounts yet.</p>}
                    {p.accounts.map(a => {
                      const on = a.id === p.account?.id
                      return (
                        <button key={a.id} onClick={() => { p.onSelectAccount(a.id); setOpen(false) }} className={`mb-1 flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition ${on ? 'bg-accent/15 ring-1 ring-accent/60' : 'hover:bg-white/[.06]'}`}>
                          <Face skin={skins[a.id] ?? null} size={36} />
                          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold text-white">{a.name}</span><span className="block text-xs text-white/45">{a.type === 'msa' ? 'Microsoft account' : 'Offline account'}</span></span>
                          <span className={`grid h-5 w-5 place-items-center rounded-full border ${on ? 'border-accent bg-accent text-accent-ink' : 'border-white/25'}`}>{on && <Check size={12} strokeWidth={3} />}</span>
                        </button>)
                    })}
                  </div>
                  <div className="border-t border-white/[.07] px-4 pb-1.5 pt-3 text-[11px] font-bold uppercase tracking-[.18em] text-white/45">Version</div>
                  <div className="grid max-h-[172px] grid-cols-2 gap-2 overflow-y-auto px-3 pb-3">
                    {p.profiles.map(pr => {
                      const on = pr.id === sel?.id
                      return (
                        <button key={pr.id} onClick={() => { p.onSelect(pr.id); setOpen(false) }} className={`rounded-xl border px-3 py-2 text-left transition ${on ? 'border-accent/70 bg-accent/15' : 'border-white/10 hover:border-white/25 hover:bg-white/[.05]'}`}>
                          <span className="block truncate text-sm font-bold text-white">{pr.name}</span>
                          <span className="block truncate text-xs text-white/45">{profileSubtitle(pr)}</span>
                        </button>)
                    })}
                  </div>
                </div>
              )}
              <button onClick={() => setOpen(o => !o)} aria-label="Switch account or version" aria-expanded={open}
                className="flex h-[60px] w-full items-center gap-3 rounded-2xl border border-white/15 bg-black/55 px-3 text-left text-white shadow-2xl backdrop-blur-xl transition hover:border-accent/60 hover:bg-black/65">
                <Face skin={skin} size={38} />
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold">{p.account?.name ?? 'No account'}</span><span className="block truncate text-xs text-white/55">{sel ? `${sel.name} · ${profileSubtitle(sel)}` : 'No version'}</span></span>
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-white/10"><ChevronUp size={17} className={`transition-transform ${open ? '' : 'rotate-180'}`} /></span>
              </button>
            </div>
          </section>

          {/* ---------- last played ---------- */}
          <div className="flex items-center justify-between px-0.5 pt-1">
            <h2 className="font-pixel text-[15px] font-bold uppercase tracking-[.14em] text-white/70">Last played</h2>
            <button onClick={p.onAll} className="text-xs font-bold uppercase tracking-wider text-white/45 transition hover:text-accent">View all</button>
          </div>
          {recent.length === 0 && <div className="border-2 border-dashed border-line p-6 text-center text-sm text-white/50">No versions yet. <button onClick={p.onNew} className="text-accent underline underline-offset-4">Create your first one</button></div>}
          <div className="flex flex-col gap-3">
            {recent.map(pr => {
              const st = p.states[pr.id]
              const running = st?.stage === 'running'
              return (
                <article key={pr.id} className={`px-card relative overflow-hidden transition-colors ${running ? 'border-accent' : pr.id === p.selected ? 'border-[#47513c]' : 'hover:border-[#47513c]'}`}>
                  <img src={bannerFor(pr.mcVersion)} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover object-center" />
                  <div className="bn-fade absolute inset-0" />
                  <div className="relative flex min-h-[92px] flex-wrap items-center gap-4 px-4 py-3">
                    <button onClick={() => p.onSelect(pr.id)} className="flex min-w-0 flex-1 items-center gap-4 text-left" aria-label={`Select ${pr.name}`}>
                      <ProfileIcon profile={pr} size={52} />
                      <span className="min-w-0">
                        <span className="block truncate font-display text-[22px] font-bold leading-tight text-white drop-shadow-lg">{pr.name}</span>
                        <span className="mt-0.5 block truncate text-sm text-white/70">{profileSubtitle(pr)} · {pr.lastPlayed ? timeAgo(pr.lastPlayed) : 'Not played yet'}</span>
                      </span>
                    </button>
                    <div className="flex items-center gap-2">
                      {running ? <>
                        <button onClick={() => void window.api.game.launchAnother(pr.id)} className="btn-gray h-11 px-4 text-sm"><Plus size={16} />Another instance</button>
                        <button onClick={() => void window.api.game.kill(pr.id)} className="btn-gray h-11 !bg-red-700 px-5 text-sm"><Square size={14} />Stop</button></>
                        : <PlayButton state={st} onClick={() => p.onLaunch(pr.id)} className="h-11 w-[150px] text-base" label={`Play ${pr.name}`} idleText="Play" />}
                      <button onClick={() => p.onOpenProfile(pr.id)} aria-label={`${pr.name} settings`} title="Version settings" className="btn-gray h-11 w-11 !px-0"><Cog size={18} /></button>
                    </div>
                  </div>
                </article>)
            })}
          </div>
          <div className="grid grid-cols-2 gap-3 pt-1">
            <button onClick={p.onAll} className="btn-green h-12 text-sm"><LayoutGrid size={16} />Manage all versions</button>
            <button onClick={p.onNew} className="btn-gray h-12 text-sm"><Plus size={16} />New version</button>
          </div>
        </div>

        {/* ---------- side column ---------- */}
        <aside className="flex min-w-0 flex-col gap-4">
          <section className="px-card p-4">
            <div className="mb-3 flex items-center gap-2 font-pixel text-[15px] font-bold uppercase tracking-wider text-white/85"><ServerIcon size={16} className="text-accent" /> Your servers</div>
            {servers.servers.length === 0 && <p className="mb-3 text-sm leading-relaxed text-white/50">Host a Minecraft server from this PC in a couple of clicks.</p>}
            <ul className="mb-3 space-y-2">
              {servers.servers.slice(0, 4).map(sv => {
                const st = servers.states[sv.id] ?? 'stopped'
                return <li key={sv.id} className="flex min-w-0 items-center gap-2 text-sm">
                  <span className={`h-2.5 w-2.5 shrink-0 ${st === 'running' ? 'bg-accent' : st === 'stopped' ? 'bg-white/25' : 'bg-amber-400'}`} />
                  <span className="min-w-0 flex-1 truncate text-white/90">{sv.name}</span>
                  <span className="shrink-0 text-xs text-white/40">{sv.kind} {sv.mcVersion}</span>
                </li>
              })}
            </ul>
            <button onClick={p.onServers} className="btn-gray h-11 w-full text-sm"><Cog size={16} />Manage servers</button>
          </section>
          <section className="px-card p-4">
            <div className="mb-2 flex items-center gap-2 font-pixel text-[15px] font-bold uppercase tracking-wider text-white/85"><Clock size={16} className="text-accent" /> Playtime</div>
            <div className="font-display text-4xl font-bold text-accent">{totalSec < 60 ? '0m' : totalSec < 3600 ? `${Math.floor(totalSec / 60)}m` : `${Math.floor(totalSec / 3600)}h ${Math.floor((totalSec % 3600) / 60)}m`}</div>
            <p className="mt-1 text-sm text-white/45">{mostPlayed && (mostPlayed.playSeconds ?? 0) > 0 ? `Most played: ${mostPlayed.name}` : 'Your playtime shows up here.'}</p>
          </section>
          <section className="px-card p-4">
            <div className="mb-3 flex items-center gap-2 font-pixel text-[15px] font-bold uppercase tracking-wider text-white/85"><Newspaper size={16} className="text-accent" /> Latest from Minecraft</div>
            {news.length === 0 && <p className="text-sm text-white/45">Loading the latest updates…</p>}
            <ul className="space-y-3">
              {news.filter(n => n.type === 'release').slice(0, 1).concat(news.filter(n => n.type !== 'release').slice(0, 2)).map(n => (
                <li key={n.version} className="flex gap-3">
                  <img src={n.image} alt="" draggable={false} className="h-14 w-14 shrink-0 rounded-xl border border-white/15 object-cover" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-bold text-white">{n.title.replace(/^Minecraft:? (Java Edition )?/, '')}</div>
                    <div className="line-clamp-2 text-xs leading-snug text-white/50">{n.text.replace(/\s*\[\.\.\.\]\s*$/, '')}</div>
                    {n.type === 'release' && <button onClick={() => p.onNewWith(n.version)} className="mt-1 text-xs font-bold text-accent hover:underline">Create this version</button>}
                  </div>
                </li>))}
            </ul>
          </section>
          <section className="px-card relative overflow-hidden p-4">
            <img src={bannerFor('1.14')} alt="" className="absolute inset-0 h-full w-full object-cover opacity-30" />
            <div className="relative">
              <div className="mb-2 flex items-center gap-2 font-pixel text-[15px] font-bold uppercase tracking-wider text-white/85"><Package size={16} className="text-accent" /> Mods and packs</div>
              <p className="mb-3 text-sm leading-relaxed text-white/60">Find mods, resource packs and shaders for any version.</p>
              <button onClick={p.onMods} className="btn-green h-11 w-full text-sm">Browse mods</button>
            </div>
          </section>
        </aside>
      </div>
    </div>
  )
}
