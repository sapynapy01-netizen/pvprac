import { useEffect, useRef, useState } from 'react'
import { Head } from '../components/Head'
import type { LaunchState, Profile, PublicAccount, SkinInfo } from '@shared/types'
import { Btn } from '../components/N'
import { ProfileRow } from '../components/ProfileRow'
import { useNews, SHOW_NEWS } from '../lib/news'
import { Clock, Lock } from 'lucide-react'
import { LinkButton } from '../components/LinkGate'
import { COOLDOWN_MS, MAX_DAY, claimDaily, fmtWait, rewardStatus, useNow, useRewards } from '../lib/rewards'
import { toast } from '../lib/toast'
import { useStore } from '../lib/loadout'
import { useIdentity } from '../lib/identity'
import { Icon } from '../components/Icon'
import { Coin } from '../components/Coin'
import { HomeBg } from '../components/HomeBg'
import { useStoredBg } from '../lib/homebg'
import { NModel } from '../components/NModel'
import { useNocturne } from '../lib/prefs'
import { CustomizeHome } from '../components/CustomizeHome'
import { poseAnimation } from '../lib/poses'
import scene1 from '../assets/nocturne/scene1.svg'
import scene2 from '../assets/nocturne/scene2.svg'
import scene3 from '../assets/nocturne/scene3.svg'
import fireVideo from '../assets/fireplace.webm'
import firePoster from '../assets/fireplace.jpg'

export const SCENES = [{ name: 'Ashen Citadel', src: scene1 }, { name: 'Silent Expanse', src: scene2 }, { name: 'Crimson Woods', src: scene3 }]

/** The fireplace scene behind the character: a muted, looping video that pauses when the window is hidden or animations are off. */
export function HeroVideo({ play = true, className = 'scenevid', offset = 0 }: { play?: boolean; className?: string; offset?: number }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const v = ref.current; if (!v) return
    const sync = () => { if (play && !document.hidden) void v.play().catch(() => undefined); else v.pause() }
    const seek = () => { if (offset && v.duration) v.currentTime = offset % v.duration }
    v.addEventListener('loadedmetadata', seek); if (v.readyState >= 1) seek()
    sync(); document.addEventListener('visibilitychange', sync)
    return () => { document.removeEventListener('visibilitychange', sync); v.removeEventListener('loadedmetadata', seek) }
  }, [play, offset])
  return <video ref={ref} className={className} src={fireVideo} poster={firePoster} muted loop playsInline autoPlay preload="auto" aria-hidden="true" />
}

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
}) {
  // "x seconds ago" only needs a one-second clock while something was played in the last two minutes; otherwise it ticks slowly.
  useTicker(p.profiles.some(x => x.lastPlayed && Date.now() - Date.parse(x.lastPlayed) < 120_000) ? 1000 : 20_000)
  const [n] = useNocturne()
  const imageUrl = useStoredBg('image', n.hasImage, n.bgRev)
  const animatedUrl = useStoredBg('animated', n.hasAnimated, n.bgRev)
  const skin = useSkin(p.account)
  const { news } = useNews()
  const store = useStore()
  const idn = useIdentity()
  const rewards = useRewards()
  const equipped = store.equipped
  const [yaw, setYaw] = useState(0)
  const [editing, setEditing] = useState(false)
  // The character scales with the hero's real height, so a tall window gets a big character instead of a small one in empty space.
  const heroRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = heroRef.current; if (!el) return
    const set = () => el.style.setProperty('--s', String(Math.max(0.62, Math.min(1.5, (el.clientHeight - 70) / 255))))
    set(); const ro = new ResizeObserver(set); ro.observe(el); return () => ro.disconnect()
  }, [])

  const sel = p.profiles.find(x => x.id === p.selected) ?? p.profiles[0] ?? null
  const recent = [...p.profiles].sort((a, b) => (b.lastPlayed ?? '').localeCompare(a.lastPlayed ?? '')).filter(x => !!x.lastPlayed).slice(0, 3)
  if (recent.length === 0 && p.profiles.length > 0) recent.push(sel ?? p.profiles[0])

  const items = !SHOW_NEWS ? [] : news.filter(x => x.type === 'release').slice(0, 2).concat(news.filter(x => x.type !== 'release').slice(0, 2))
  const open = idn.access === 'premium' || idn.access === 'linked'
  const now = useNow(open && !rewardStatus(rewards).ready)   // a one-second clock only while the reward timer is counting down
  const rw = rewardStatus(rewards, Math.max(now, Date.now() - 1500))
  const takeDaily = () => { const c = claimDaily(); if (c) toast(`Daily reward: +${c} coins`) }
  return (
    <div className="page home">
      <div className="homegrid fill">
        <div className="homemain">
          <div className="hero" ref={heroRef}>
            <HomeBg mode={n.bgMode} imageUrl={imageUrl} animatedUrl={animatedUrl} play={p.animate && !p.gameRunning} animate={n.bgAnimate} offset={12} />
            <div className="fog" />
            <NModel loadout={equipped} flat noAuto className="stand" skinUrl={skin?.dataUrl} animation={poseAnimation(n.pose)} slim={n.slim === 'auto' ? !!skin?.slim : n.slim === 'slim'} yaw={yaw} onYaw={setYaw} />
            {p.account && <button type="button" className="nametag" title="Open your profile" aria-label={`${p.account.name}, open your profile`} onClick={p.onProfile}><b>{p.account.name}</b></button>}
            <div className="homebar">
          {idn.access === 'locked' && <button type="button" className="coinpill link" title="Link Discord to unlock coins and cosmetics" aria-label="Link Discord to unlock coins" onClick={p.onRewards}><Lock size={18} /><span>Link Discord</span></button>}
          {(idn.access === 'premium' || idn.access === 'linked') && <button type="button" className="coinpill" title="Open Rewards" aria-label={`${store.coins.toLocaleString()} coins, open Rewards`} onClick={p.onRewards}><Coin size={28} /><span>{store.coins.toLocaleString()}</span></button>}
            </div>
            <div className="hero-bottom">
              <div className="herowel">
                {p.account && <Head skinUrl={skin?.dataUrl} size={38} />}
                <div><b>{p.account?.name ?? 'Add an account to begin'}</b>{p.account && <small>{p.account.type === 'msa' ? 'Microsoft account' : 'Offline account'}{idn.discord ? ` · Discord ${idn.discord.globalName ?? idn.discord.username}` : ''}</small>}</div>
              </div>
              <Btn v="ghost" className="sq" aria-label="Customize Home" title="Customize Home" onClick={() => setEditing(true)}><Icon name="pencil" /></Btn>
            </div>
          </div>

          <div className="spread sectionhead"><h2>Last played</h2><Btn v="ghost" onClick={p.onAll}>View all <Icon name="arrow" /></Btn></div>
          {recent.length === 0
            ? <div className="empty">No versions yet. <Btn v="ghost" onClick={p.onNew}>Create your first one</Btn></div>
            : <div className="lastlist">{recent.map((pr, i) => <ProfileRow key={pr.id} p={pr} big={i === 0} state={p.states[pr.id]} onLaunch={() => p.onLaunch(pr.id)} onOpen={() => p.onOpenProfile(pr.id)} />)}</div>}
          <div className="actions">
            <Btn className="big" onClick={p.onAll}><Icon name="versions" /> Manage all versions</Btn>
            <Btn v="primary" className="big" onClick={p.onNew}><Icon name="plus" /> New version</Btn>
          </div>
        </div>

        <aside className="newscol today">
          {open && (
            <section className={`tcard daily${rw.ready ? ' ready' : ''}`} aria-label="Daily reward">
              <header><h2>Daily reward</h2><small>{rw.streak > 0 ? `${rw.streak}-day streak` : 'Start a streak'}</small></header>
              <div className="dr-row">
                <span className="dr-coin"><Coin size={40} /></span>
                <div className="dr-txt"><b>{rw.ready ? `+${rw.coins} coins` : fmtWait(rw.waitMs)}</b><small>{rw.ready ? `Day ${rw.day} reward is ready` : `until day ${rw.day} (+${rw.coins})`}</small></div>
              </div>
              <div className="dr-bar" aria-hidden="true"><i style={{ width: `${rw.ready ? 100 : Math.round((1 - rw.waitMs / COOLDOWN_MS) * 100)}%` }} /></div>
              <div className="dr-ladder" aria-label={`Streak progress, day ${rw.streak} of ${MAX_DAY}`}>
                {Array.from({ length: MAX_DAY }, (_, i) => <u key={i} className={i < rw.streak ? 'on' : ''} />)}
              </div>
              <Btn v="primary" className="hd-btn" disabled={!rw.ready} onClick={takeDaily}>{rw.ready ? `Claim ${rw.coins} coins` : <><Clock size={14} /> Next in {fmtWait(rw.waitMs)}</>}</Btn>
            </section>)}
          {idn.access === 'locked' && (
            <section className="tcard lockcard" aria-label="Link Discord">
              <span className="lk-ico"><Lock size={20} /></span>
              <h2>Daily rewards</h2>
              <p>Link Discord to earn coins and keep your cosmetics on your own account.</p>
              <LinkButton account={p.account} />
            </section>)}
          <section className="tnews" aria-label="Latest news">
            <div className="spread sectionhead"><h2>Latest news</h2><Btn v="ghost" onClick={p.onNews}>View all <Icon name="arrow" /></Btn></div>
            {items.length === 0 && <div className="empty">Nothing new right now. Announcements will appear here.</div>}
            {items.slice(0, 3).map(x => (
              <button key={x.version} type="button" className="newscard" onClick={() => x.type === 'release' ? p.onCreateVersion(x.version) : p.onNews()}>
                {x.image && <div className="newsbg" style={{ backgroundImage: `url(${x.image})` }} />}
                <span className={`tag ${x.type === 'release' ? 'red' : ''}`}>{x.type === 'release' ? 'Release' : 'Snapshot'}</span>
                <b>{x.title.replace(/^Minecraft:? (Java Edition )?/, '')}</b>
                <small>{timeAgo(x.date)}{x.type === 'release' ? ' · Create this version' : ''}</small>
              </button>))}
          </section>
        </aside>
      </div>
      {editing && <CustomizeHome skinUrl={skin?.dataUrl} slim={n.slim === 'auto' ? !!skin?.slim : n.slim === 'slim'} loadout={equipped} onClose={() => setEditing(false)} />}
    </div>
  )
}
