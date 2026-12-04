import { useMemo, useState } from 'react'
import type { LaunchState, Profile } from '@shared/types'
import { Btn } from '../components/N'
import { NSelect } from '../components/NSelect'
import { Icon } from '../components/Icon'
import { Banner } from '../components/Banner'
import { PlayButton } from '../components/PlayButton'
import { ProfileIcon, profileSubtitle } from '../components/ProfileIcon'
import { timeAgo, useTicker } from './Home'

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
  const totalSec = profiles.reduce((a, x) => a + (x.playSeconds ?? 0), 0)
  const pin = async (p: Profile) => { try { await window.api.profiles.update(p.id, { pinned: !p.pinned }); await onChanged() } catch { /* ignore */ } }
  return (
    <div className="page">
      <header className="vhero">
        <div className="vhero-txt">
          <h1>Versions</h1>
          <small>{profiles.length} version{profiles.length === 1 ? '' : 's'}{totalSec >= 60 ? ` · ${totalSec < 3600 ? `${Math.floor(totalSec / 60)}m` : `${Math.floor(totalSec / 3600)}h ${Math.floor((totalSec % 3600) / 60)}m`} played in total` : ''}</small>
        </div>
        <Btn v="primary" className="big" onClick={onNew}><Icon name="plus" /> New version</Btn>
      </header>
      <div className="toolbar">
        <div className="tabs">{FILTERS.map(f => <button key={f} type="button" className={`nb tab ${f === filter ? 'on' : ''}`} onClick={() => setFilter(f)}>{f} <span className="count">{profiles.filter(p => match(p, f)).length}</span></button>)}</div>
        <NSelect aria-label="Sort versions" className="sortsel" value={sort} onChange={e => setSort(e.target.value as typeof sort)}><option value="recent">Recently played</option><option value="name">Name</option><option value="playtime">Most played</option><option value="version">Newest version</option></NSelect>
        <div className="searchbox"><Icon name="search" /><input placeholder="Search versions" aria-label="Search versions" value={q} onChange={e => setQ(e.target.value)} /></div>
      </div>
      <div className="vcards">
        {shown.map(p => {
          const st = states[p.id]; const running = st?.stage === 'running'; const sec = p.playSeconds ?? 0
          return (
            <div key={p.id} className={`vcard ${running ? 'live' : ''}`}>
              <div className="vbanner" onClick={() => onOpen(p.id)}>
                <Banner mc={p.mcVersion} />
                <span className="vlogo"><ProfileIcon size={62} tilt={-14} /></span>
                {running && <span className="tag red vlive">● Running</span>}
              </div>
              <div className="vbody">
                <div className="vname"><ProfileIcon size={22} /><h3>{p.name}</h3>
                  <button type="button" className="starbtn" aria-label={p.pinned ? 'Unpin' : 'Pin'} title={p.pinned ? 'Unpin' : 'Pin to the top'} onClick={() => void pin(p)}>{p.pinned ? '★' : '☆'}</button></div>
                <div className="vsub">{profileSubtitle(p)}</div>
                <div className="nflex vbtns">
                  <PlayButton state={st} onClick={() => onLaunch(p.id)} className="h-[46px] flex-1" label={`Play ${p.name}`} idleText="Play now" />
                  {running && <Btn v="primary" className="big" aria-label={`Stop ${p.name}`} onClick={() => void window.api.game.kill(p.id)}>■ Stop</Btn>}
                  <Btn className="big sq" aria-label={`${p.name} settings`} title="Version settings" onClick={() => onOpen(p.id)}><Icon name="settings" /></Btn>
                </div>
                <small className="vfoot">{p.lastPlayed ? timeAgo(p.lastPlayed) : 'Not played yet'}{sec >= 60 ? ` · ${sec < 3600 ? `${Math.floor(sec / 60)}m` : `${Math.floor(sec / 3600)}h ${Math.floor((sec % 3600) / 60)}m`} played` : ''}</small>
              </div>
            </div>)
        })}
        {shown.length === 0 && <div className="empty" style={{ gridColumn: '1 / -1' }}>{profiles.length === 0 ? 'No versions yet. Press New version to add one.' : 'No matching versions.'}</div>}
      </div>
    </div>
  )
}
