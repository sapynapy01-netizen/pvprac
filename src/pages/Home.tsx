import { useEffect, useRef, useState } from 'react'
import { Head } from '../components/Head'
import type { LaunchState, OptionAudit, Profile, PublicAccount, SkinInfo } from '@shared/types'
import { Btn } from '../components/N'
import { useNews, SHOW_NEWS } from '../lib/news'
import { Clock, Lock, Play, ShieldAlert, ShieldCheck } from 'lucide-react'
import { PlayButton, isBusy } from '../components/PlayButton'
import { ProfileIcon, profileSubtitle } from '../components/ProfileIcon'
import { useScan } from '../lib/protect'
import { Banner } from '../components/Banner'
import { MemoryStick, Newspaper, Undo2, Zap } from 'lucide-react'
import { LinkButton } from '../components/LinkGate'
import { MAX_DAY, claimDaily, fmtWait, rewardStatus, useNow, useRewards } from '../lib/rewards'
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
  // The selected version is the big Play block in the hero; the row below holds the others, most recently played first.
  const others = [...p.profiles].filter(x => x.id !== sel?.id).sort((a, b) => (b.lastPlayed ?? '').localeCompare(a.lastPlayed ?? '')).slice(0, 3)
  const selState = sel ? p.states[sel.id] : undefined
  const selRunning = selState?.stage === 'running'
  // PvP tune-up: settings in this version's options.txt that cost reaction time. Shown only when there is something to say.
  const [tune, setTune] = useState<OptionAudit | null>(null)
  const [tuneErr, setTuneErr] = useState('')
  const tuneId = sel?.id
  useEffect(() => { if (!tuneId) { setTune(null); return }; let live = true; void window.api.options.audit(tuneId).then(a => { if (live) setTune(a) }).catch(() => undefined); return () => { live = false } }, [tuneId, selState?.stage === 'running'])
  const tuneDo = (run: () => Promise<OptionAudit>) => { setTuneErr(''); run().then(setTune).catch(e => setTuneErr(e instanceof Error ? e.message : String(e))) }
  const scan = useScan()
  // Game memory: the slider changes this version's own setting when it has one, otherwise the launcher-wide one.
  const [totalMb, setTotalMb] = useState(16384)
  useEffect(() => { void window.api.system().then(i => { if (i?.totalMemMb) setTotalMb(i.totalMemMb) }).catch(() => undefined) }, [])
  const ownRam = sel?.ramMb
  const ram = ownRam ?? p.ramMb ?? 4096
  const maxRam = Math.max(4096, Math.min(16384, Math.floor(totalMb * 0.75 / 512) * 512))
  const setRam = (mb: number) => { if (ownRam && sel) void window.api.profiles.update(sel.id, { ramMb: mb }).then(() => p.onChanged?.()).catch(() => undefined); else p.onRam?.(mb) }
  const ramNote = ram < 3072 ? 'Low: the game may stutter' : ram > 8192 ? 'Very high: long pauses are more likely' : ram >= 4096 && ram <= 6144 ? 'Good for PvP' : 'Fine for most setups'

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
              {sel
                ? <div className="herop" aria-label={`Selected version: ${sel.name}`}>
                    <span className="herop-art" aria-hidden="true"><Banner mc={sel.mcVersion} /></span>
                    <ProfileIcon profile={sel} size={46} tilt={-8} />
                    <div className="herop-txt">
                      <small className="kick">{selRunning ? 'Running now' : isBusy(selState) ? 'Getting ready' : 'Ready to play'}</small>
                      <h2>{sel.name}</h2>
                      <small>{[profileSubtitle(sel), sel.lastPlayed ? timeAgo(sel.lastPlayed) : 'not played yet', playedFor(sel.playSeconds ?? 0)].filter(Boolean).join(' · ')}</small>
                    </div>
                    <div className="herop-act">
                      <PlayButton state={selState} onClick={() => p.onLaunch(sel.id)} className="herop-btn" label={`Play ${sel.name}`} idleText="Play" />
                      {selRunning && <Btn v="primary" className="hb" aria-label={`Stop ${sel.name}`} onClick={() => void window.api.game.kill(sel.id)}>■ Stop</Btn>}
                      <Btn className="hb sq" aria-label={`${sel.name} settings`} title="Version settings" onClick={() => p.onOpenProfile(sel.id)}><Icon name="settings" /></Btn>
                    </div>
                  </div>
                : <div className="herop"><div className="herop-txt"><small className="kick">Welcome</small><h2>{p.account ? 'Create your first version' : 'Add an account to begin'}</h2></div>
                    <div className="herop-act">{p.account ? <Btn v="primary" className="big" onClick={p.onNew}><Icon name="plus" /> New version</Btn> : <Btn v="primary" className="big" onClick={p.onAddAccount}>Add account</Btn>}</div></div>}
              <Btn v="ghost" className="sq" aria-label="Customize Home" title="Customize Home" onClick={() => setEditing(true)}><Icon name="pencil" /></Btn>
            </div>
          </div>

          <div className="spread sectionhead vhead"><h2>Your versions</h2>
            <div className="actions">
              <Btn onClick={p.onAll}><Icon name="versions" /> Manage all versions</Btn>
              <Btn v="primary" onClick={p.onNew}><Icon name="plus" /> New version</Btn>
            </div>
          </div>
          {others.length > 0
            ? <div className="minis">{others.map(pr => {
              const st = p.states[pr.id]; const run = st?.stage === 'running'
              return (
                <div key={pr.id} className={`mini${run ? ' live' : ''}`}>
                  <span className="mini-art" aria-hidden="true"><Banner mc={pr.mcVersion} /></span>
                  <button type="button" className="mini-open" aria-label={`Open ${pr.name}`} onClick={() => p.onOpenProfile(pr.id)}>
                    <ProfileIcon profile={pr} size={38} tilt={-8} />
                    <span className="mini-txt"><b>{pr.name}</b><small>{run ? 'Running now' : [profileSubtitle(pr), pr.lastPlayed ? timeAgo(pr.lastPlayed) : 'not played yet'].join(' · ')}</small></span>
                  </button>
                  <button type="button" className="mini-play" disabled={isBusy(st) && !run} aria-label={run ? `Launch another instance of ${pr.name}` : `Play ${pr.name}`} title={run ? 'Launch another' : isBusy(st) ? 'Starting' : 'Play'} onClick={() => p.onLaunch(pr.id)}>{isBusy(st) && !run ? <span className="mini-pct">{st?.progress == null ? '…' : `${Math.round(st.progress * 100)}%`}</span> : <Play size={15} fill="currentColor" />}</button>
                </div>)
            })}</div>
            : <div className="minis-empty">Your other versions will show up here, with their own Play button.</div>}
        </div>

        <aside className="newscol today">
          <section className={`tcard shield${scan && scan.flagged > 0 ? ' warn' : ''}`} aria-label="Mod shield">
            <span className="sh-ico" aria-hidden="true">{scan && scan.flagged > 0 ? <ShieldAlert size={22} /> : <ShieldCheck size={22} />}</span>
            <div className="sh-txt">
              <b>{!scan ? 'Mod shield is on' : scan.flagged > 0 ? `${scan.flagged} mod${scan.flagged === 1 ? '' : 's'} flagged` : 'No cheat clients found'}</b>
              <small>{scan ? `${scan.jars} mod file${scan.jars === 1 ? '' : 's'} checked ${timeAgo(new Date(scan.at * 1000).toISOString())}` : 'Checks your mods when the launcher opens and before every launch'}</small>
            </div>
          </section>
          {open && (
            <section className={`tcard daily${rw.ready ? ' ready' : ''}`} aria-label="Daily reward">
              <header><h2>Daily reward</h2><small>{rw.streak > 0 ? `${rw.streak}-day streak` : 'Start a streak'}</small></header>
              <div className="dr-row">
                <span className="dr-coin"><Coin size={30} /></span>
                <div className="dr-txt"><b>{rw.ready ? `+${rw.coins} coins` : fmtWait(rw.waitMs)}</b><small>{rw.ready ? `Day ${rw.day} is ready` : `until day ${rw.day} (+${rw.coins})`}</small></div>
                <Btn v="primary" className="hd-btn" disabled={!rw.ready} onClick={takeDaily}>{rw.ready ? `Claim ${rw.coins} coins` : <><Clock size={13} /> Next in {fmtWait(rw.waitMs)}</>}</Btn>
              </div>
              <div className="dr-ladder" aria-label={`Streak progress, day ${rw.streak} of ${MAX_DAY}`}>
                {Array.from({ length: MAX_DAY }, (_, i) => <u key={i} className={i < rw.streak ? 'on' : ''} />)}
              </div>
            </section>)}
          {idn.access === 'locked' && (
            <section className="tcard lockcard" aria-label="Link Discord">
              <span className="lk-ico"><Lock size={20} /></span>
              <h2>Daily rewards</h2>
              <p>Link Discord to earn coins and keep your cosmetics on your own account.</p>
              <LinkButton account={p.account} />
            </section>)}
          <section className="tcard mem" aria-label="Game memory">
            <header><h2><MemoryStick size={16} aria-hidden="true" /> Game memory</h2><b>{(ram / 1024).toFixed(ram % 1024 ? 1 : 0)} GB</b></header>
            <input type="range" aria-label="Game memory" min={2048} max={maxRam} step={512} value={Math.min(Math.max(ram, 2048), maxRam)} onChange={e => setRam(Number(e.target.value))} />
            <small>{ramNote}{ownRam ? ` · only for ${sel?.name}` : ' · all versions'}</small>
          </section>
          {sel && tune && (tune.items.length > 0 || tune.canUndo) && (
            <section className="tcard tune" aria-label="PvP tune-up">
              <header><h2><Zap size={16} aria-hidden="true" /> PvP tune-up</h2>{tune.canUndo && <button type="button" className="nb ghost" onClick={() => tuneDo(() => window.api.options.undo(sel.id))}><Undo2 size={14} /> Undo</button>}</header>
              {tune.items.map(t => (
                <div key={t.key} className="tune-row">
                  <div title={t.why}><b>{t.label}</b><small>{t.key === 'maxFps' ? `${t.current} fps → ${t.suggested === '260' ? 'unlimited' : t.suggested}` : `${t.current === 'true' ? 'on' : t.current === 'false' ? 'off' : t.current} → ${t.suggested === 'true' ? 'on' : t.suggested === 'false' ? 'off' : t.suggested}`}</small></div>
                  <button type="button" className="nb" aria-label={`Fix ${t.label}`} onClick={() => tuneDo(() => window.api.options.apply(sel.id, t.key))}>Fix</button>
                </div>))}
              {tune.items.length === 0 && <small>All set. Your changes can be undone.</small>}
              {tuneErr && <small className="tune-err" role="alert">{tuneErr}</small>}
            </section>)}
          <section className="tnews" aria-label="Latest news">
            <header><h2><Newspaper size={16} aria-hidden="true" /> Latest news</h2><Btn v="ghost" onClick={p.onNews}>View all <Icon name="arrow" /></Btn></header>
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
