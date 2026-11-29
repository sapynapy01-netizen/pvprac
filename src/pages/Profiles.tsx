import { useState } from 'react'
import { Plus, Search, Settings as Cog } from 'lucide-react'
import type { LaunchState, Profile } from '@shared/types'
import bg from '../assets/bg.webp'
import logo from '../assets/logo.png'
import { PlayButton } from '../components/PlayButton'
import { profileSubtitle } from '../components/ProfileIcon'
import { timeAgo } from './Home'

export function Profiles({ profiles, states, onLaunch, onOpen, onNew }: {
  profiles: Profile[]; states: Record<string, LaunchState>; onLaunch: (id: string) => void; onOpen: (id: string) => void; onNew: () => void
}) {
  const [q, setQ] = useState('')
  const shown = profiles.filter(p => p.name.toLowerCase().includes(q.trim().toLowerCase()))
  return (
    <div className="h-full overflow-y-auto p-7">
      <div className="flex items-center gap-4">
        <h1 className="font-display text-4xl font-bold">Versions</h1>
        <div className="flex-1" />
        <div className="relative w-80"><Search size={16} className="absolute left-3.5 top-3.5 text-mist/45" /><input className="btn-dark h-11 w-full rounded-lg pl-10 pr-3 text-sm placeholder:text-mist/40 focus:border-accent" placeholder="Search versions" value={q} onChange={e => setQ(e.target.value)} /></div>
        <button onClick={onNew} className="btn-green flex h-[52px] items-center gap-2 rounded-lg px-5 text-sm"><Plus size={17} />New version</button>
      </div>
      <div className="mt-7 grid grid-cols-1 gap-5 md:grid-cols-2 2xl:grid-cols-3">
        {shown.map(p => (
          <article key={p.id} className="overflow-hidden rounded-xl border border-line bg-night">
            <button onClick={() => onOpen(p.id)} aria-label={`Open ${p.name}`} className="relative block h-36 w-full overflow-hidden xl:h-40">
              <img src={bg} alt="" className="h-full w-full object-cover" />
              <img src={logo} alt="" className="absolute left-3 top-3 h-12 w-12 -rotate-12 drop-shadow-[0_4px_6px_rgba(0,0,0,.6)]" style={{ imageRendering: 'pixelated' }} />
            </button>
            <div className="p-4">
              <div className="truncate font-display text-2xl font-bold">{p.name}</div>
              <div className="mt-1 text-sm text-mist/60">{profileSubtitle(p)}</div>
              <div className="mt-3 flex gap-2">
                <PlayButton state={states[p.id]} onClick={() => onLaunch(p.id)} className="h-12 flex-1 text-base" label={`Play ${p.name}`} idleText="Play now" />
                <button onClick={() => onOpen(p.id)} aria-label={`${p.name} settings`} className="btn-dark grid h-12 w-12 place-items-center rounded-lg text-mist/80"><Cog size={18} /></button>
              </div>
              <div className="mt-2 text-xs text-mist/45">{p.lastPlayed ? timeAgo(p.lastPlayed) : 'Not played yet'}</div>
            </div>
          </article>))}
        {shown.length === 0 && <p className="text-mist/50">No versions found.</p>}
      </div>
    </div>
  )
}
