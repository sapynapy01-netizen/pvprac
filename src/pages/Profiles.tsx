import { useMemo, useState } from 'react'
import type { LaunchState, Profile } from '@shared/types'
import { Btn, PageHead } from '../components/N'
import { NSelect } from '../components/NSelect'
import { Icon } from '../components/Icon'
import { ProfileRow } from '../components/ProfileRow'
import { useTicker } from './Home'

type Filter = 'All' | 'Pinned' | 'Vanilla' | 'Fabric'
const FILTERS: Filter[] = ['All', 'Pinned', 'Vanilla', 'Fabric']
const match = (p: Profile, f: Filter) => f === 'All' || (f === 'Pinned' ? !!p.pinned : p.loader === f.toLowerCase())

export function Profiles({ profiles, states, onLaunch, onOpen, onNew, onChanged }: {
  profiles: Profile[]; states: Record<string, LaunchState>; onLaunch: (id: string) => void; onOpen: (id: string) => void; onNew: () => void; onChanged: () => Promise<void>
}) {
  useTicker(1000)
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('All')
  const [sort, setSort] = useState<'recent' | 'name' | 'playtime' | 'version'>('recent')
  const shown = useMemo(() => profiles.filter(p => match(p, filter) && p.name.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) =>
    sort === 'name' ? a.name.localeCompare(b.name) : sort === 'playtime' ? (b.playSeconds ?? 0) - (a.playSeconds ?? 0)
    : sort === 'version' ? b.mcVersion.localeCompare(a.mcVersion, undefined, { numeric: true }) : (b.lastPlayed ?? '').localeCompare(a.lastPlayed ?? '')), [profiles, filter, q, sort])
  const pin = async (p: Profile) => { try { await window.api.profiles.update(p.id, { pinned: !p.pinned }); await onChanged() } catch { /* ignore */ } }
  return (
    <div className="page">
      <PageHead title="Versions"><Btn v="primary" className="big" onClick={onNew}><Icon name="plus" /> New version</Btn></PageHead>
      <div className="toolbar">
        <div className="tabs">{FILTERS.map(f => <button key={f} type="button" className={`nb tab ${f === filter ? 'on' : ''}`} onClick={() => setFilter(f)}>{f} <span className="count">{profiles.filter(p => match(p, f)).length}</span></button>)}</div>
        <NSelect aria-label="Sort versions" className="sortsel" value={sort} onChange={e => setSort(e.target.value as typeof sort)}><option value="recent">Recently played</option><option value="name">Name</option><option value="playtime">Most played</option><option value="version">Newest version</option></NSelect>
        <div className="searchbox"><Icon name="search" /><input placeholder="Search versions" aria-label="Search versions" value={q} onChange={e => setQ(e.target.value)} /></div>
      </div>
      <div className="vrows">
        {shown.map(p => <ProfileRow key={p.id} p={p} big state={states[p.id]} onLaunch={() => onLaunch(p.id)} onOpen={() => onOpen(p.id)} onPin={() => void pin(p)} />)}
        {shown.length === 0 && <div className="empty" style={{ gridColumn: '1 / -1' }}>{profiles.length === 0 ? 'No versions yet. Press New version to add one.' : 'No matching versions.'}</div>}
      </div>
    </div>
  )
}
