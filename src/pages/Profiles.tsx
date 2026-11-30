import { useMemo, useState } from 'react'
import type { LaunchState, Profile } from '@shared/types'
import { bannerArt } from '../lib/banners'
import { Btn, PageHead, Tabs } from '../components/N'
import { Icon } from '../components/Icon'
import { PlayButton } from '../components/PlayButton'
import { timeAgo, useTicker } from './Home'

const FILTERS = ['All', 'Vanilla', 'Fabric', 'Pinned'] as const
type Filter = typeof FILTERS[number]

export function Profiles({ profiles, states, onLaunch, onOpen, onNew, onChanged }: {
  profiles: Profile[]; states: Record<string, LaunchState>; onLaunch: (id: string) => void; onOpen: (id: string) => void; onNew: () => void; onChanged: () => Promise<void>
}) {
  useTicker(1000)
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('All')
  const shown = useMemo(() => profiles.filter(p => (filter === 'All' || (filter === 'Pinned' ? p.pinned : p.loader === filter.toLowerCase())) && p.name.toLowerCase().includes(q.trim().toLowerCase())), [profiles, filter, q])
  const pin = async (p: Profile) => { try { await window.api.profiles.update(p.id, { pinned: !p.pinned }); await onChanged() } catch { /* ignore */ } }
  return (
    <div className="page">
      <PageHead title="Versions" desc="Manage your Minecraft installations."><Btn v="primary" onClick={onNew}><Icon name="plus" /> New version</Btn></PageHead>
      <div className="toolbar">
        <Tabs items={FILTERS} active={filter} onChange={setFilter} />
        <input placeholder="Search versions" value={q} onChange={e => setQ(e.target.value)} />
      </div>
      <div className="cards">
        {shown.map(p => {
          const running = states[p.id]?.stage === 'running'
          return (
            <div key={p.id} className="profile" style={running ? { borderColor: '#e43b51' } : undefined}>
              <div className="cover" onClick={() => onOpen(p.id)} style={{ cursor: 'pointer' }}>
                <img src={bannerArt(p.mcVersion).src} style={bannerArt(p.mcVersion).style} alt="" draggable={false} />
                <span className="tag">{p.mcVersion}</span>
              </div>
              <div className="inner">
                <div className="spread"><h2>{p.name}</h2><Btn v="ghost" aria-label={p.pinned ? 'Unpin' : 'Pin'} onClick={() => void pin(p)}>{p.pinned ? '★' : '☆'}</Btn></div>
                <small>{p.loader === 'fabric' ? 'Fabric' : 'Vanilla'} · {running ? 'Running' : p.lastPlayed ? timeAgo(p.lastPlayed) : 'Not played yet'}</small>
                <div className="nflex">
                  <PlayButton state={states[p.id]} onClick={() => onLaunch(p.id)} className="h-[35px] flex-1" label={`Play ${p.name}`} idleText="Play now" />
                  <Btn onClick={() => onOpen(p.id)}>Manage</Btn>
                </div>
              </div>
            </div>)
        })}
        {shown.length === 0 && <div className="empty" style={{ gridColumn: '1 / -1' }}>No matching versions.</div>}
      </div>
    </div>
  )
}
