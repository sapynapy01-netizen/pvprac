import { useEffect, useRef, useState } from 'react'
import { Head } from '../components/Head'
import type { LaunchState, Profile, PublicAccount, SkinInfo } from '@shared/types'
import { Btn } from '../components/N'
import { ChevronDown, Clock, Lock, Play } from 'lucide-react'
import { PlayButton, isBusy } from '../components/PlayButton'
import { ProfileIcon, profileSubtitle } from '../components/ProfileIcon'
import { Banner } from '../components/Banner'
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
  const store = useStore()
  const idn = useIdentity()
  const equipped = store.equipped
  const [yaw, setYaw] = useState(0)
  const [editing, setEditing] = useState(false)
  // The character scales with the hero's real height, so a tall window gets a big character instead of a small one in empty space.
  const heroRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = heroRef.current; if (!el) return
    const set = () => el.style.setProperty('--s', String(Math.max(0.6, Math.min(1.45, (el.clientHeight - 175) / 255))))
    set(); const ro = new ResizeObserver(set); ro.observe(el); return () => ro.disconnect()
  }, [])

  const [menu, setMenu] = useState(false)
  const launchRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!menu) return
    const down = (e: MouseEvent) => { if (!launchRef.current?.contains(e.target as Node)) setMenu(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false) }
    document.addEventListener('mousedown', down); document.addEventListener('keydown', key)
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key) }
  }, [menu])

  const sel = p.profiles.find(x => x.id === p.selected) ?? p.profiles[0] ?? null
  // The selected version is the Play dock in the hero; below it sits the one version that was played last.
  // The three quick slots under the Play button: the other versions, most recently played first.
  const quick = [...p.profiles].filter(x => x.id !== sel?.id).sort((a, b) => (b.lastPlayed ?? '').localeCompare(a.lastPlayed ?? '')).slice(0, 3)
  const last = [...p.profiles].filter(x => x.lastPlayed).sort((a, b) => (b.lastPlayed ?? '').localeCompare(a.lastPlayed ?? ''))[0] ?? null
  const selState = sel ? p.states[sel.id] : undefined
  const selRunning = selState?.stage === 'running'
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
            <div className="hero-bottom" ref={launchRef}>
              {sel
                ? <>
                    <div className="launch" aria-label={`Selected version: ${sel.name}`}>
                      <PlayButton state={selState} onClick={() => p.onLaunch(sel.id)} className="launch-btn" label={`Play ${sel.name}`} idleText="Play" sub={`${sel.name} · ${profileSubtitle(sel)}`} />
                      <button type="button" className="launch-sw" aria-label="Choose a version" aria-haspopup="listbox" aria-expanded={menu} onClick={() => setMenu(m => !m)}><ChevronDown size={20} /></button>
                      {selRunning && <Btn v="primary" className="launch-stop" aria-label={`Stop ${sel.name}`} onClick={() => void window.api.game.kill(sel.id)}>■ Stop</Btn>}
                      <Btn className="sq launch-set" aria-label={`${sel.name} settings`} title="Version settings" onClick={() => p.onOpenProfile(sel.id)}><Icon name="settings" /></Btn>
                      {menu && (
                        <div className="vmenu" role="listbox" aria-label="Versions">
                          {p.profiles.map(pr => (
                            <button key={pr.id} type="button" role="option" aria-selected={pr.id === sel.id} className={pr.id === sel.id ? 'on' : ''} onClick={() => { p.onSelect(pr.id); setMenu(false) }}>
                              <ProfileIcon profile={pr} size={26} />
                              <span><b>{pr.name}</b><small>{profileSubtitle(pr)}</small></span>
                              {pr.id === sel.id && <Icon name="check" />}
                            </button>))}
                          <button type="button" className="vmenu-new" onClick={() => { setMenu(false); p.onNew() }}><Icon name="plus" /> New version</button>
                        </div>)}
                    </div>
                    <div className="slots">
                      {[0, 1, 2].map(i => {
                        const pr = quick[i]
                        return pr
                          ? <button key={pr.id} type="button" className="slot" aria-label={`Switch to ${pr.name}`} onClick={() => p.onSelect(pr.id)}><ProfileIcon profile={pr} size={26} /><span><b>{pr.name}</b><small>{profileSubtitle(pr)}</small></span></button>
                          : <button key={`add${i}`} type="button" className="slot add" aria-label="Add a version" onClick={p.onNew}><Icon name="plus" /><span><b>Add a version</b></span></button>
                      })}
                    </div>
                  </>
                : <div className="launch"><Btn v="primary" className="big" onClick={p.account ? p.onNew : p.onAddAccount}>{p.account ? <><Icon name="plus" /> Create your first version</> : 'Add account'}</Btn></div>}
            </div>
          </div>

          <div className="spread sectionhead vhead"><h2><Clock size={16} aria-hidden="true" /> Last played</h2></div>
          {last
            ? <div className="minis one">{[last].map(pr => {
              const st = p.states[pr.id]; const run = st?.stage === 'running'
              return (
                <div key={pr.id} className={`mini${run ? ' live' : ''}`}>
                  <span className="mini-art" aria-hidden="true"><Banner mc={pr.mcVersion} /></span>
                  <button type="button" className="mini-open" aria-label={`Open ${pr.name}`} onClick={() => p.onOpenProfile(pr.id)}>
                    <ProfileIcon profile={pr} size={48} tilt={-8} />
                    <span className="mini-txt"><b>{pr.name}</b><small>{run ? 'Running now' : [profileSubtitle(pr), pr.lastPlayed ? timeAgo(pr.lastPlayed) : 'not played yet'].join(' · ')}</small></span>
                  </button>
                  <button type="button" className="mini-play" disabled={isBusy(st) && !run} aria-label={run ? `Launch another instance of ${pr.name}` : `Play ${pr.name}`} title={run ? 'Launch another' : isBusy(st) ? 'Starting' : 'Play'} onClick={() => p.onLaunch(pr.id)}>{isBusy(st) && !run ? <span className="mini-pct">{st?.progress == null ? '…' : `${Math.round(st.progress * 100)}%`}</span> : <><Play size={15} fill="currentColor" /> Play</>}</button>
                </div>)
            })}</div>
            : <div className="minis-empty">The version you play last will show up here.</div>}
          <div className="actions homebtns">
            <Btn onClick={p.onAll}><Icon name="versions" /> Manage all versions</Btn>
            <Btn v="primary" onClick={p.onNew}><Icon name="plus" /> New version</Btn>
            <Btn onClick={p.onMods}><Icon name="mods" /> Add mods</Btn>
          </div>
        </div>
      </div>
      {editing && <CustomizeHome skinUrl={skin?.dataUrl} slim={n.slim === 'auto' ? !!skin?.slim : n.slim === 'slim'} loadout={equipped} onClose={() => setEditing(false)} />}
    </div>
  )
}
