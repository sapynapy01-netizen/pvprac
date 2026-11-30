import { useMemo, useState } from 'react'
import { Plus, Search, Settings as Cog } from 'lucide-react'
import type { LaunchState, Profile } from '@shared/types'
import { bannerFor } from '../lib/banners'
import { ProfileIcon } from '../components/ProfileIcon'
import { PlayButton } from '../components/PlayButton'
import { profileSubtitle } from '../components/ProfileIcon'
import { timeAgo, useTicker } from './Home'

type Filter = 'all' | 'vanilla' | 'fabric'

export function Profiles({ profiles, states, onLaunch, onOpen, onNew }: {
  profiles: Profile[]; states: Record<string, LaunchState>; onLaunch: (id: string) => void; onOpen: (id: string) => void; onNew: () => void
}) {
  useTicker(1000)
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const count = (f: Filter) => f === 'all' ? profiles.length : profiles.filter(p => p.loader === f).length
  const shown = useMemo(() => profiles.filter(p => (filter === 'all' || p.loader === filter) && p.name.toLowerCase().includes(q.trim().toLowerCase())), [profiles, filter, q])
  const tabs: [Filter, string][] = [['all', 'All'], ['vanilla', 'Vanilla'], ['fabric', 'Fabric']]
  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="flex flex-wrap items-center gap-4">
        <div className="mr-2"><h1 className="font-pixel text-4xl font-bold leading-none">Versions</h1><p className="mt-1.5 text-sm text-mist/45">{profiles.length} installed</p></div>
        <div className="flex gap-2">
          {tabs.map(([id, label]) => <button key={id} data-on={filter === id} onClick={() => setFilter(id)} className="tab-px">{label}<span className="text-xs opacity-70">{count(id)}</span></button>)}
        </div>
        <div className="flex-1" />
        <div className="relative w-72"><Search size={16} className="absolute left-3.5 top-3 text-mist/45" /><input className="h-10 w-full rounded-xl border border-line bg-black/30 pl-10 pr-3 text-sm placeholder:text-mist/35 focus:border-accent focus:outline-none" placeholder="Search versions" value={q} onChange={e => setQ(e.target.value)} /></div>
        <button onClick={onNew} className="btn-green h-11 px-5 text-sm"><Plus size={17} />New version</button>
      </div>
      <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 2xl:grid-cols-3">
        {shown.map(p => {
          const running = states[p.id]?.stage === 'running'
          return (
            <article key={p.id} className={`px-card px-card-hover group overflow-hidden ${running ? '!border-accent' : ''}`}>
              <button onClick={() => onOpen(p.id)} aria-label={`Open ${p.name}`} className="relative block h-36 w-full overflow-hidden">
                <img src={bannerFor(p.mcVersion)} alt="" draggable={false} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                <span className="absolute inset-0 bg-gradient-to-t from-[#151813] via-black/10 to-transparent" />
                <span className="absolute left-3 top-3"><ProfileIcon profile={p} size={52} /></span>
                <span className="absolute right-3 top-3 rounded-lg border border-white/20 bg-black/60 px-2.5 py-0.5 font-display text-sm font-bold text-white backdrop-blur-sm">{p.mcVersion}</span>
                {running && <span className="absolute bottom-3 right-3 flex items-center gap-1.5 rounded-lg border border-accent bg-black/75 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-accent"><span className="h-1.5 w-1.5 bg-accent" />Running</span>}
              </button>
              <div className="p-4 pt-3">
                <div className="truncate font-display text-2xl font-bold leading-tight">{p.name}</div>
                <div className="mt-0.5 text-sm text-mist/55">{profileSubtitle(p)} · {p.lastPlayed ? timeAgo(p.lastPlayed) : 'Not played yet'}</div>
                <div className="mt-3 flex gap-2">
                  <PlayButton state={states[p.id]} onClick={() => onLaunch(p.id)} className="h-11 flex-1 text-base" label={`Play ${p.name}`} idleText="Play now" />
                  <button onClick={() => onOpen(p.id)} aria-label={`${p.name} settings`} title="Version settings" className="btn-gray h-11 w-11 !px-0"><Cog size={18} /></button>
                </div>
              </div>
            </article>)
        })}
        {shown.length === 0 && <p className="text-mist/50">No versions found.</p>}
      </div>
    </div>
  )
}
