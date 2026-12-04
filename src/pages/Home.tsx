import { useEffect, useRef, useState } from 'react'
import { Head } from '../components/Head'
import type { LaunchState, Profile, PublicAccount, SkinInfo } from '@shared/types'
import { Btn } from '../components/N'
import { Clock, Newspaper, Users } from 'lucide-react'
import { SocialPanel } from '../components/SocialPanel'
import { PlayButton } from '../components/PlayButton'
import { ProfileIcon, profileSubtitle } from '../components/ProfileIcon'
import { Banner } from '../components/Banner'
import { useStore } from '../lib/loadout'
import { useNews, SHOW_NEWS } from '../lib/news'
import { Icon } from '../components/Icon'
import { HomeBg } from '../components/HomeBg'
import { useStoredBg } from '../lib/homebg'
import { NModel } from '../components/NModel'
import { useNocturne } from '../lib/prefs'
import { CustomizeHome } from '../components/CustomizeHome'
import { poseAnimation } from '../lib/poses'
import scene1 from '../assets/nocturne/scene1.svg'
import scene2 from '../assets/nocturne/scene2.svg'
import scene3 from '../assets/nocturne/scene3.svg'

export const SCENES = [{ name: 'Ashen Citadel', src: scene1 }, { name: 'Silent Expanse', src: scene2 }, { name: 'Crimson Woods', src: scene3 }]

/** Forces a re-render every second so "X seconds ago" labels stay live instead of freezing until something else updates. */
export function useTicker(ms = 1000) {
  const [, setN] = useState(0)
  useEffect(() => { const t = setInterval(() => setN(n => n + 1), ms); return () => clearInterval(t) }, [ms])
}

const playedFor = (sec: number) => sec < 60 ? '' : sec < 3600 ? `${Math.floor(sec / 60)}m played` : `${Math.floor(sec / 3600)}h ${Math.floor((sec % 3600) / 60)}m played`

export function timeAgo(iso?: string): string {
  if (!iso) return ''
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  const [n, unit] = s < 60 ? [Math.floor(s), 'second'] : s < 3600 ? [Math.floor(s / 60), 'minute'] : s < 86400 ? [Math.floor(s / 3600), 'hour'] : [Math.floor(s / 86400), 'day']
  return n < 1 && unit === 'second' ? 'just now' : `${n} ${unit}${n === 1 ? '' : 's'} ago`
}

/** The player's skin for an account, kept fresh when the launcher refreshes it. */
export function useSkin(account: PublicAccount | null) {
  const [skin, setSkin] = useState<SkinInfo | null>(null)
  useEffect(() => {
    if (!account) { setSkin(null); return }
    let live = true
    void window.api.skin({ type: account.type, uuid: account.uuid, name: account.name }).then(s => { if (live) setSkin(s) })
    return () => { live = false }
  }, [account?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => window.api.onSkinUpdated(m => { if (account && m.uuid === account.uuid) setSkin(m.skin) }), [account?.uuid]) // eslint-disable-line react-hooks/exhaustive-deps
  return skin
}


export function Home(p: {
  states: Record<string, LaunchState>; profiles: Profile[]; selected: string; account: PublicAccount | null; animate: boolean; gameRunning?: boolean
  onLaunch: (id: string) => void; onAddAccount: () => void; onOpenProfile: (id: string) => void; onNew: () => void; onSelect: (id: string) => void
  onAll: () => void; onServers: () => void; onMods: () => void; onProfile: () => void; onRewards: () => void; onIngame: () => void
  onNews: () => void; onCreateVersion: (v: string) => void
  ramMb?: number; onRam?: (mb: number) => void; onChanged?: () => Promise<void> | void
}) {
  // "x seconds ago" only needs a one-second clock while something was played in the last two minutes; otherwise it ticks slowly.
  useTicker(p.profiles.some(x => x.lastPlayed && Date.now() - Date.parse(x.lastPlayed) < 120_000) ? 1000 : 20_000)
  const [n] = useNocturne()
  const imageUrl = useStoredBg('image', n.hasImage, n.bgRev)
  const animatedUrl = useStoredBg('animated', n.hasAnimated, n.bgRev)
  const skin = useSkin(p.account)
  const store = useStore()
  const { news } = useNews()
  const equipped = store.equipped
  const [yaw, setYaw] = useState(0)
  const [editing, setEditing] = useState(false)
  const [social, setSocial] = useState(false)
  // The character scales with the hero's real height, so a tall window gets a big character instead of a small one in empty space.
  const heroRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = heroRef.current; if (!el) return
    const set = () => el.style.setProperty('--s', String(Math.max(0.62, Math.min(1.5, (el.clientHeight - 70) / 255))))
    set(); const ro = new ResizeObserver(set); ro.observe(el); return () => ro.disconnect()
  }, [])

  const sel = p.profiles.find(x => x.id === p.selected) ?? p.profiles[0] ?? null
  // The card under the scene is the version played last (or, before anything was played, the selected one). Its Play button launches it.
  const last = [...p.profiles].filter(x => x.lastPlayed).sort((a, b) => (b.lastPlayed ?? '').localeCompare(a.lastPlayed ?? ''))[0] ?? null
  const feat = last ?? sel
  const items = !SHOW_NEWS ? [] : news.filter(x => x.type === 'release').slice(0, 2).concat(news.filter(x => x.type !== 'release').slice(0, 2))
  return (
    <div className="page home">
      <div className="homegrid fill">
        <div className="homemain">
          <div className="hero" ref={heroRef}>
            <HomeBg mode={n.bgMode} imageUrl={imageUrl} animatedUrl={animatedUrl} play={p.animate && !p.gameRunning} animate={n.bgAnimate} />
            <div className="fog" />
            <NModel loadout={equipped} flat noAuto className="stand" skinUrl={skin?.dataUrl} animation={poseAnimation(n.pose)} slim={n.slim === 'auto' ? !!skin?.slim : n.slim === 'slim'} yaw={yaw} onYaw={setYaw} />
            {p.account && <button type="button" className="nametag" title="Open your profile" aria-label={`${p.account.name}, open your profile`} onClick={p.onProfile}><b>{p.account.name}</b></button>}
            <Btn v="ghost" className="sq heroedit" aria-label="Customize Home" title="Customize Home" onClick={() => setEditing(true)}><Icon name="pencil" /></Btn>
          </div>

          <div className="spread sectionhead vhead"><h2><Clock size={16} aria-hidden="true" /> Last played</h2></div>
          {feat
            ? <div className="minis one">{[feat].map(pr => {
              const st = p.states[pr.id]; const run = st?.stage === 'running'
              return (
                <div key={pr.id} className={`mini${run ? ' live' : ''}`}>
                  <span className="mini-art" aria-hidden="true"><Banner mc={pr.mcVersion} /></span>
                  <button type="button" className="mini-open" aria-label={`Open ${pr.name}`} onClick={() => p.onOpenProfile(pr.id)}>
                    <ProfileIcon profile={pr} size={72} tilt={-8} />
                    <span className="mini-txt"><b>{pr.name}</b><small>{run ? 'Running now' : [profileSubtitle(pr), pr.lastPlayed ? timeAgo(pr.lastPlayed) : 'not played yet'].join(' · ')}</small></span>
                  </button>
                  <span className="mini-act">
                    <PlayButton state={st} onClick={() => p.onLaunch(pr.id)} className="mini-play" label={`Play ${pr.name}`} idleText="Play" />
                    {run && <Btn className="mini-stop" aria-label={`Stop ${pr.name}`} onClick={() => void window.api.game.kill(pr.id)}>■ Stop</Btn>}
                    <Btn className="sq mini-set" aria-label={`${pr.name} settings`} title="Version settings" onClick={() => p.onOpenProfile(pr.id)}><Icon name="settings" /></Btn>
                  </span>
                </div>)
            })}</div>
            : <div className="minis-empty">{p.account ? 'Create your first version and it will show up here.' : 'Add an account to begin.'}</div>}
          <div className="actions homebtns">
            <Btn onClick={p.onAll}><Icon name="versions" /> Manage all versions</Btn>
            <Btn v="primary" onClick={p.onNew}><Icon name="plus" /> New version</Btn>
            <Btn onClick={p.onMods}><Icon name="mods" /> Add mods</Btn>
            <Btn className="friendsbtn" aria-expanded={social} onClick={() => setSocial(s => !s)}><Users size={18} strokeWidth={1.65} className="icon" aria-hidden="true" /> Friends</Btn>
          </div>
        </div>
        <aside className="homenews" aria-label="Latest news">
          <header><h2><span className="hn-dot" aria-hidden="true" /> Latest news</h2><Btn v="ghost" onClick={p.onNews}>View all <Icon name="arrow" /></Btn></header>
          {items.length === 0
            ? <div className="hn-empty"><span aria-hidden="true"><Newspaper size={22} /></span><b>No news yet</b><small>Announcements from PvpRac will show up here.</small></div>
            : items.slice(0, 3).map(x => (
              <button key={x.version} type="button" className="hn-card" onClick={() => x.type === 'release' ? p.onCreateVersion(x.version) : p.onNews()}>
                {x.image && <span className="hn-bg" style={{ backgroundImage: `url(${x.image})` }} />}
                <span className={`tag ${x.type === 'release' ? 'red' : ''}`}>{x.type === 'release' ? 'Release' : 'Snapshot'}</span>
                <b>{x.title.replace(/^Minecraft:? (Java Edition )?/, '')}</b>
                <small>{timeAgo(x.date)}{x.type === 'release' ? ' · Create this version' : ''}</small>
              </button>))}
        </aside>
      </div>
      {social && <SocialPanel onClose={() => setSocial(false)} />}
      {editing && <CustomizeHome skinUrl={skin?.dataUrl} slim={n.slim === 'auto' ? !!skin?.slim : n.slim === 'slim'} loadout={equipped} onClose={() => setEditing(false)} />}
    </div>
  )
}
