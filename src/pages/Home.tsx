import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, LayoutGrid, Plus, Square, Settings as Cog, User, Server as ServerIcon } from 'lucide-react'
import type { HostedServer, LaunchState, Profile, PublicAccount, ServerState, SkinInfo } from '@shared/types'
import bg from '../assets/bg.webp'
import { Player } from '../components/Player'
import { Face } from '../components/Face'
import { PlayButton } from '../components/PlayButton'
import { ProfileIcon, profileSubtitle } from '../components/ProfileIcon'
import { SetupChecklist } from '../components/SetupChecklist'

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
  onOpenProfile: (id: string) => void; onSettings: () => void; onNew: () => void; onSelect: (id: string) => void; onAll: () => void; onServers: () => void
}) {
  useTicker(1000)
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
  const recent = [...p.profiles].sort((a, b) => (b.lastPlayed ?? '').localeCompare(a.lastPlayed ?? '')).filter(x => !!x.lastPlayed).slice(0, 1)
  if (recent.length === 0 && p.profiles.length > 0) recent.push(p.profiles.find(x => x.id === p.selected) ?? p.profiles[0])

  return (
    <div className="h-full overflow-y-auto px-5 pb-6 pt-10">
      <div className="flex min-w-0 flex-col gap-3">
        <section className={`relative h-[min(50vh,464px)] min-h-[340px] shrink-0 overflow-visible rounded-xl border border-white/[0.12] bg-[#111] ${open ? 'z-30' : ''}`}>
          <div className="absolute inset-0 overflow-hidden rounded-xl">
            <img src={bg} alt="" className={`absolute inset-0 h-full w-full object-cover object-center ${p.animate ? 'hero-drift' : ''}`} />
            <div className="absolute inset-0 bg-gradient-to-b from-black/10 via-black/0 to-black/45" />
            <div className="absolute inset-0 bg-black/[0.04]" />
          </div>

          <aside className="absolute right-4 top-4 z-10 w-[min(286px,42%)] rounded-xl border border-white/[0.13] bg-[#090909]/75 p-4 shadow-2xl backdrop-blur-md">
            <div className="mb-4 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-white/90">
              <ServerIcon size={16} /> Your servers
            </div>
            {servers.servers.length === 0 && <p className="mb-3 text-xs leading-relaxed text-white/45">Host a Minecraft server from this PC in a couple of clicks.</p>}
            <ul className="mb-4 space-y-2">
              {servers.servers.slice(0, 4).map(s => {
                const st = servers.states[s.id] ?? 'stopped'
                return <li key={s.id} className="flex min-w-0 items-center gap-2 text-sm">
                  <span className={`h-2 w-2 shrink-0 rounded-full ${st === 'running' ? 'bg-white' : st === 'stopped' ? 'bg-white/30' : 'bg-white/60'}`} />
                  <span className="min-w-0 flex-1 truncate text-white/90">{s.name}</span>
                  <span className="shrink-0 text-xs text-white/45">{s.kind} {s.mcVersion}</span>
                </li>
              })}
            </ul>
            <button onClick={p.onServers} className="flex h-[52px] w-full items-center justify-center gap-2 rounded-lg border border-white/20 bg-white/[0.09] text-sm font-semibold text-white transition hover:bg-white/[0.15]">
              <Cog size={17} /> Manage servers
            </button>
          </aside>

          <div className="absolute inset-x-0 top-[5%] flex flex-col items-center">
            <div className="mb-2 rounded-xl border border-white/[0.14] bg-black/65 px-4 py-2 text-center shadow-lg backdrop-blur-sm">
              <div className="font-display text-lg font-bold leading-tight text-white">{p.account?.name ?? 'No account'}</div>
              {!p.account && <button onClick={p.onAddAccount} className="mt-0.5 text-xs text-white/70 hover:text-white hover:underline">Sign in to play</button>}
            </div>
            <Player skin={skin} scale={6} ready={skinReady} />
          </div>

          <div ref={menu} className="absolute bottom-4 left-1/2 z-20 w-[min(420px,70%)] -translate-x-1/2">
            {open && (
              <div className="absolute top-full left-0 right-0 z-50 mt-2 rounded-xl border border-white/15 bg-[#111]/95 p-2 shadow-2xl backdrop-blur-xl">
                {p.accounts.map(a => (
                  <button key={a.id} onClick={() => { p.onSelectAccount(a.id); setOpen(false) }} className={`mb-2 flex w-full items-center gap-3 rounded-lg border bg-[#1a1a1a] px-3 py-2.5 text-left text-sm font-semibold text-white ${a.id === p.account?.id ? 'border-white/40' : 'border-transparent hover:border-white/20'}`}>
                    <Face skin={skins[a.id] ?? null} size={28} />
                    <span className="flex-1 truncate">{a.name}<span className="ml-2 text-xs font-normal text-white/40">{a.type === 'msa' ? 'Microsoft' : 'Offline'}</span></span>
                    {a.id === p.account?.id && <Check size={16} className="text-white" />}
                  </button>))}
                <button onClick={() => { setOpen(false); p.onAddAccount() }} className="flex h-12 w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/[0.07] text-sm font-semibold text-white hover:bg-white/[0.12]"><User size={16} />Manage Accounts</button>
              </div>
            )}
            <button onClick={() => setOpen(o => !o)} aria-label="Switch account or version"
              className="flex h-[64px] w-full items-center gap-3 rounded-xl border border-white/[0.16] bg-[#090909]/85 px-4 text-left text-white shadow-2xl backdrop-blur-md transition hover:bg-[#1a1a1a]">
              <Face skin={skin} size={38} />
              <span className="min-w-0 flex-1 truncate text-center text-sm font-bold">{p.account?.name ?? 'No account'}<span className="mx-3 text-white/35">/</span>{sel?.name ?? 'No version'}</span>
              <ChevronDown size={17} className={`text-white/65 transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>
          </div>
        </section>

        <SetupChecklist profile={sel} account={p.account} state={sel ? p.states[sel.id] : undefined} onSignIn={p.onAddAccount} onSettings={p.onSettings} onOpenProfile={p.onOpenProfile} />
        <div className="flex items-center justify-between px-1 pt-1">
          <h2 className="font-display text-sm font-bold uppercase tracking-wider text-white/70">Last played</h2>
          <button onClick={p.onAll} className="text-xs font-semibold text-white/45 transition hover:text-white">View all</button>
        </div>
        {recent.length === 0 && <div className="rounded-xl border border-dashed border-white/20 bg-white/[0.025] p-6 text-center text-sm text-white/50">No versions yet. <button onClick={p.onNew} className="text-white underline underline-offset-4">Create your first one</button></div>}
        <div className="grid grid-cols-1 gap-4">
          {recent.map(pr => (
            <article key={pr.id} className={`last-played-card min-w-0 overflow-hidden rounded-xl border bg-[#101010]/80 shadow-sm backdrop-blur-md transition-colors ${p.states[pr.id]?.stage === 'running' ? 'border-emerald-400/55' : pr.id === p.selected ? 'border-white/35' : 'border-white/[0.13] hover:border-white/25'}`}>
              <div className="relative min-h-[188px] overflow-hidden">
                <img src={bg} alt="" className="absolute inset-0 h-full w-full object-cover object-center" />
                <div className="absolute inset-0 bg-black/55" /><div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/35 to-black/25" />
                <div className="relative flex min-h-[188px] flex-col justify-center gap-4 px-6 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-8">
                  <button onClick={() => p.onSelect(pr.id)} className="flex min-w-0 items-center gap-4 text-left" aria-label={`Select ${pr.name}`}>
                    <ProfileIcon profile={pr} size={64} />
                    <span className="min-w-0"><span className="block truncate font-display text-2xl font-bold text-white drop-shadow-lg">{pr.name}</span><span className="mt-1 block truncate text-base text-white/70">{profileSubtitle(pr)}</span><span className="mt-1 block text-sm text-white/50">{pr.lastPlayed ? timeAgo(pr.lastPlayed) : 'Not played yet'}</span></span>
                  </button>
                  <div className="flex w-full items-center gap-3 sm:w-[min(440px,42%)]">
                    {p.states[pr.id]?.stage === 'running' ? <>
                      <button onClick={() => void window.api.game.launchAnother(pr.id)} className="flex h-14 flex-1 items-center justify-center gap-2 rounded-lg border border-white/20 bg-white/[0.07] text-base font-semibold text-white/90 transition hover:bg-white/[0.14]"><Plus size={18} />Launch another instance</button>
                      <button onClick={() => void window.api.game.kill(pr.id)} className="flex h-14 w-32 shrink-0 items-center justify-center gap-2 rounded-lg border border-red-400/40 bg-red-600 text-base font-bold text-white transition hover:bg-red-500"><Square size={15} />Stop</button></> : <PlayButton state={p.states[pr.id]} onClick={() => p.onLaunch(pr.id)} className="h-14 flex-1 text-base" label={`Play ${pr.name}`} idleText="Play now" />}
                    <button onClick={() => p.onOpenProfile(pr.id)} aria-label={`${pr.name} settings`} title="Version settings" className="grid h-14 w-14 shrink-0 place-items-center rounded-lg border border-white/[0.16] bg-[#161616]/75 text-white/75 transition hover:bg-[#242424] hover:border-white/25"><Cog size={20} /></button>
                  </div>
                </div>
              </div>
            </article>))}
        </div>
        <div className="grid grid-cols-2 gap-3 pb-2 pt-1">
          <button onClick={p.onAll} className="flex h-14 items-center justify-center gap-2 rounded-lg border border-white/[0.16] bg-[#161616]/75 text-sm font-semibold text-white/90 transition hover:bg-[#252525] hover:border-white/25"><LayoutGrid size={16} />Manage all versions</button>
          <button onClick={p.onNew} className="flex h-14 items-center justify-center gap-2 rounded-lg border border-white/[0.16] bg-[#101010]/75 text-sm font-semibold text-white/85 transition hover:bg-[#252525] hover:border-white/25"><Plus size={16} />New version</button>
        </div>
      </div>
    </div>
  )
}
