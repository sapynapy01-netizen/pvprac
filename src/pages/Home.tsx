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
import { ChevronDown, MemoryStick, Newspaper, Undo2, Zap } from 'lucide-react'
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
  // One small popover at a time (game memory or PvP tune-up); it closes on Escape or a click anywhere else.
  const [pop, setPop] = useState<'mem' | 'tune' | null>(null)
  const chipsRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!pop) return
    const down = (e: MouseEvent) => { if (!chipsRef.current?.contains(e.target as Node)) setPop(null) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setPop(null) }
    document.addEventListener('mousedown', down); document.addEventListener('keydown', key)
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key) }
  }, [pop])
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
            <HomeBg mode={n.bgMode} imageUrl={imageUrl} animatedUrl={animatedUrl} play={p.animate && !p.gameRunning} animate={n.bgAnimate} />
            <div className="fog" />
            <NModel loadout={equipped} flat noAuto className="stand" skinUrl={skin?.dataUrl} animation={poseAnimation(n.pose)} slim={n.slim === 'auto' ? !!skin?.slim : n.slim === 'slim'} yaw={yaw} onYaw={setYaw} />
            {p.account && <button type="button" className="nametag" title="Open your profile" aria-label={`${p.account.name}, open your profile`} onClick={p.onProfile}><b>{p.account.name}</b></button>}
            <div className="homebar">
          {idn.access === 'locked' && <button type="button" className="coinpill link" title="Link Discord to unlock coins and cosmetics" aria-label="Link Discord to unlock coins" onClick={p.onRewards}><Lock size={18} /><span>Link Discord</span></button>}
          {(idn.access === 'premium' || idn.access === 'linked') && <button type="button" className="coinpill" title="Open Rewards" aria-label={`${store.coins.toLocaleString()} coins, open Rewards`} onClick={p.onRewards}><Coin size={28} /><span>{store.coins.toLocaleString()}</span></button>}
            </div>
            <Btn v="ghost" className="sq heroedit" aria-label="Customize Home" title="Customize Home" onClick={() => setEditing(true)}><Icon name="pencil" /></Btn>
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
            </div>
          </div>

          <div className="chips" ref={chipsRef}>
            <button type="button" className={`chip shield${scan && scan.flagged > 0 ? ' warn' : ''}`} aria-label="Mod shield" onClick={p.onMods}>
              <span className="chip-ico" aria-hidden="true">{scan && scan.flagged > 0 ? <ShieldAlert size={19} /> : <ShieldCheck size={19} />}</span>
              <span className="chip-txt"><b>{!scan ? 'Mod shield is on' : scan.flagged > 0 ? `${scan.flagged} mod${scan.flagged === 1 ? '' : 's'} flagged` : 'No cheat clients found'}</b>
                <small>{scan ? `${scan.jars} mod file${scan.jars === 1 ? '' : 's'} checked ${timeAgo(new Date(scan.at * 1000).toISOString())}` : 'Checked at start and before every launch'}</small></span>
            </button>
            {open
              ? <div className={`chip daily${rw.ready ? ' ready' : ''}`} role="group" aria-label="Daily reward">
                  <span className="chip-ico coin-ico" aria-hidden="true"><Coin size={24} /></span>
                  <span className="chip-txt"><b>Daily reward</b><small>{rw.ready ? 'Ready to claim' : rw.streak > 0 ? `${rw.streak}-day streak` : 'Start a streak'}</small></span>
                  <Btn v="primary" className="hd-btn" disabled={!rw.ready} aria-label={rw.ready ? `Claim ${rw.coins} coins` : undefined} onClick={takeDaily}>{rw.ready ? `Claim ${rw.coins}` : <><Clock size={13} /> Next in {fmtWait(rw.waitMs)}</>}</Btn>
                </div>
              : idn.access === 'locked'
                ? <div className="chip lockcard" role="group" aria-label="Link Discord">
                    <span className="chip-ico" aria-hidden="true"><Lock size={19} /></span>
                    <span className="chip-txt"><b>Daily rewards</b><small>Link Discord to earn coins</small></span>
                    <LinkButton account={p.account} />
                  </div>
                : null}
            <div className="chipwrap">
              <button type="button" className={`chip mem${pop === 'mem' ? ' on' : ''}`} aria-label="Game memory" aria-expanded={pop === 'mem'} onClick={() => setPop(pop === 'mem' ? null : 'mem')}>
                <span className="chip-ico" aria-hidden="true"><MemoryStick size={19} /></span>
                <span className="chip-txt"><b>{(ram / 1024).toFixed(ram % 1024 ? 1 : 0)} GB memory</b><small>{ramNote}</small></span>
                <ChevronDown size={15} className="chev" aria-hidden="true" />
              </button>
              {pop === 'mem' && (
                <div className="pop mem" role="dialog" aria-label="Game memory">
                  <header><h2>Game memory</h2><b>{(ram / 1024).toFixed(ram % 1024 ? 1 : 0)} GB</b></header>
                  <input type="range" aria-label="Game memory" min={2048} max={maxRam} step={512} value={Math.min(Math.max(ram, 2048), maxRam)} onChange={e => setRam(Number(e.target.value))} />
                  <small>{ramNote}{ownRam ? ` · only for ${sel?.name}` : ' · all versions'}</small>
                </div>)}
            </div>
            {sel && tune && (tune.items.length > 0 || tune.canUndo) && (
              <div className="chipwrap">
                <button type="button" className={`chip tune${pop === 'tune' ? ' on' : ''}`} aria-label="PvP tune-up" aria-expanded={pop === 'tune'} onClick={() => setPop(pop === 'tune' ? null : 'tune')}>
                  <span className="chip-ico" aria-hidden="true"><Zap size={19} /></span>
                  <span className="chip-txt"><b>PvP tune-up</b><small>{tune.items.length > 0 ? `${tune.items.length} setting${tune.items.length === 1 ? '' : 's'} to fix` : 'All set'}</small></span>
                  <ChevronDown size={15} className="chev" aria-hidden="true" />
                </button>
                {pop === 'tune' && (
                  <div className="pop tune" role="dialog" aria-label="PvP tune-up">
                    <header><h2>PvP tune-up</h2>{tune.canUndo && <button type="button" className="nb ghost" onClick={() => tuneDo(() => window.api.options.undo(sel.id))}><Undo2 size={14} /> Undo</button>}</header>
                    {tune.items.map(t => (
                      <div key={t.key} className="tune-row">
                        <div title={t.why}><b>{t.label}</b><small>{t.key === 'maxFps' ? `${t.current} fps → ${t.suggested === '260' ? 'unlimited' : t.suggested}` : `${t.current === 'true' ? 'on' : t.current === 'false' ? 'off' : t.current} → ${t.suggested === 'true' ? 'on' : t.suggested === 'false' ? 'off' : t.suggested}`}</small></div>
                        <button type="button" className="nb" aria-label={`Fix ${t.label}`} onClick={() => tuneDo(() => window.api.options.apply(sel.id, t.key))}>Fix</button>
                      </div>))}
                    {tune.items.length === 0 && <small>All set. Your changes can be undone.</small>}
                    {tuneErr && <small className="tune-err" role="alert">{tuneErr}</small>}
                  </div>)}
              </div>)}
            {SHOW_NEWS && (
              <button type="button" className="chip news" aria-label="Latest news" onClick={() => (items[0]?.type === 'release' ? p.onCreateVersion(items[0].version) : p.onNews())}>
                <span className="chip-ico" aria-hidden="true"><Newspaper size={19} /></span>
                <span className="chip-txt"><b>{items[0] ? items[0].title.replace(/^Minecraft:? (Java Edition )?/, '') : 'Latest news'}</b>
                  <small>{items[0] ? `${items[0].type === 'release' ? 'Release' : 'Snapshot'} · ${timeAgo(items[0].date)}` : 'Nothing new right now'}</small></span>
              </button>)}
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
      </div>
      {editing && <CustomizeHome skinUrl={skin?.dataUrl} slim={n.slim === 'auto' ? !!skin?.slim : n.slim === 'slim'} loadout={equipped} onClose={() => setEditing(false)} />}
    </div>
  )
}
