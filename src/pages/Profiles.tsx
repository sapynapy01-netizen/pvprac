import { useMemo, useState } from 'react'
import type { LaunchState, Profile } from '@shared/types'
import { Banner } from '../components/Banner'
import { Btn, PageHead } from '../components/N'
import { NSelect } from '../components/NSelect'
import { Icon } from '../components/Icon'
import { PlayButton } from '../components/PlayButton'
import { ProfileIcon, profileSubtitle } from '../components/ProfileIcon'
import { timeAgo, useTicker } from './Home'

type Filter = 'All' | 'Pinned' | 'Vanilla' | 'Fabric'
const FILTERS: Filter[] = ['All', 'Pinned', 'Vanilla', 'Fabric']
const fmtHours = (s: number) => s < 3600 ? `${Math.floor(s / 60)}m` : `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`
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
      <PageHead title="Versions"><Btn v="primary" onClick={onNew}><Icon name="plus" /> New version</Btn></PageHead>
      <div className="toolbar">
        <div className="tabs">{FILTERS.map(f => <button key={f} type="button" className={`nb tab ${f === filter ? 'on' : ''}`} onClick={() => setFilter(f)}>{f} <span className="count">{profiles.filter(p => match(p, f)).length}</span></button>)}</div>
        <NSelect aria-label="Sort versions" className="sortsel" value={sort} onChange={e => setSort(e.target.value as typeof sort)}><option value="recent">Recently played</option><option value="name">Name</option><option value="playtime">Most played</option><option value="version">Newest version</option></NSelect>
        <div className="searchbox"><Icon name="search" /><input placeholder="Search versions" aria-label="Search versions" value={q} onChange={e => setQ(e.target.value)} /></div>
      </div>
      <div className="vcards">
        {shown.map(p => {
          const running = states[p.id]?.stage === 'running'
          return (
            <div key={p.id} className={`vcard ${running ? 'live' : ''}`}>
              <div className="vbanner" onClick={() => onOpen(p.id)}>
                <Banner mc={p.mcVersion} />
                <button type="button" className="vpin" aria-label={p.pinned ? 'Unpin' : 'Pin'} onClick={e => { e.stopPropagation(); void pin(p) }}>{p.pinned ? '★' : '☆'}</button>
                <div className="vtitle"><ProfileIcon profile={p} size={52} /><div><h2>{p.name}</h2><small>{profileSubtitle(p)}</small></div></div>
              </div>
              <div className="vbody">
                <div className="nflex">
                  <PlayButton state={states[p.id]} onClick={() => onLaunch(p.id)} className="h-[42px] flex-1" label={`Play ${p.name}`} idleText="Play now" />
                  <Btn className="big sq" aria-label={`${p.name} settings`} title="Version settings" onClick={() => onOpen(p.id)}><Icon name="settings" /></Btn>
                </div>
                <small className="vfoot"><Icon name="clock" size={13} /> {running ? 'Running now' : p.lastPlayed ? timeAgo(p.lastPlayed) : 'Not played yet'}{(p.playSeconds ?? 0) >= 60 && <span> · {fmtHours(p.playSeconds ?? 0)} played</span>}</small>
              </div>
            </div>)
        })}
        {shown.length > 0 && <button type="button" className="vcard vnew" onClick={onNew}><span className="plus"><Icon name="plus" size={26} /></span><b>New version</b></button>}
        {shown.length === 0 && <div className="empty" style={{ gridColumn: '1 / -1' }}>No matching versions.</div>}
      </div>
    </div>
  )
}
