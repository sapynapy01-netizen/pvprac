import { useEffect, useRef, useState } from 'react'
import type { HostedServer, ServerState } from '@shared/types'
import type { LaunchState, Profile, PublicAccount, SkinInfo } from '@shared/types'
import { Banner } from '../components/Banner'
import { Btn, PageHead } from '../components/N'
import { NSelect } from '../components/NSelect'
import { Head } from '../components/Head'
import { Icon } from '../components/Icon'
import { NModel } from '../components/NModel'
import { PlayButton } from '../components/PlayButton'
import { profileSubtitle } from '../components/ProfileIcon'
import { useNocturne } from '../lib/prefs'
import scene1 from '../assets/nocturne/scene1.svg'
import scene2 from '../assets/nocturne/scene2.svg'
import scene3 from '../assets/nocturne/scene3.svg'

export const SCENES = [{ name: 'Ashen Citadel', src: scene1 }, { name: 'Silent Expanse', src: scene2 }, { name: 'Crimson Woods', src: scene3 }]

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

const fmtPlay = (s: number) => s < 60 ? { n: '0', u: 'm' } : s < 3600 ? { n: String(Math.floor(s / 60)), u: 'm' } : { n: `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}`, u: 'm' }

export function Home(p: {
  states: Record<string, LaunchState>; profiles: Profile[]; selected: string; account: PublicAccount | null; animate: boolean
  onLaunch: (id: string) => void; onAddAccount: () => void; onOpenProfile: (id: string) => void; onNew: () => void; onSelect: (id: string) => void
  onAll: () => void; onServers: () => void; onMods: () => void; onWardrobe: () => void; onIngame: () => void
}) {
  useTicker(1000)
  const [n, setN] = useNocturne()
  const [yaw, setYaw] = useState(-22)
  const skin = useSkin(p.account)
  const [servers, setServers] = useState<{ servers: HostedServer[]; states: Record<string, ServerState> }>({ servers: [], states: {} })
  useEffect(() => { void window.api.servers.list().then(setServers) }, [])
  // The character scales with the hero's real height, so a tall window gets a big character instead of a small one in empty space.
  const heroRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = heroRef.current; if (!el) return
    const set = () => el.style.setProperty('--s', String(Math.max(1.05, Math.min(2.6, (el.clientHeight - 60) / 175))))
    set(); const ro = new ResizeObserver(set); ro.observe(el); return () => ro.disconnect()
  }, [])
  useEffect(() => {
    if (!n.auto || !p.animate) return
    const t = setInterval(() => { if (!document.hidden) setN({ scene: (n.scene + 1) % SCENES.length }) }, 8500)
    return () => clearInterval(t)
  }, [n.auto, n.scene, p.animate, setN])

  const sel = p.profiles.find(x => x.id === p.selected) ?? p.profiles[0] ?? null
  const recent = [...p.profiles].sort((a, b) => (b.lastPlayed ?? '').localeCompare(a.lastPlayed ?? '')).filter(x => !!x.lastPlayed).slice(0, 3)
  if (recent.length === 0 && p.profiles.length > 0) recent.push(sel ?? p.profiles[0])
  const seen = useRef<Record<string, number>>({})
  for (const pr of p.profiles) { if (p.states[pr.id]?.stage === 'running') seen.current[pr.id] ??= Date.now(); else delete seen.current[pr.id] }
  const liveSec = Object.values(seen.current).reduce((t, at) => t + Math.floor((Date.now() - at) / 1000), 0)
  const totalSec = p.profiles.reduce((t, x) => t + (x.playSeconds ?? 0), 0) + liveSec
  const play = fmtPlay(totalSec)
  const scene = SCENES[((n.scene % 3) + 3) % 3]
  const go = (i: number) => setN({ scene: (i + SCENES.length) % SCENES.length })

  return (
    <div className="page home">
      <PageHead title="Home" />
      <div className="homegrid fill">
        <div className="homemain">
          <div className="hero" ref={heroRef}>
            <div className="scene" key={scene.src} style={{ backgroundImage: `url(${scene.src})` }} />
            <div className="fog" />
            <div className="particles">{Array.from({ length: 18 }, (_, i) => <i key={i} style={{ ['--x' as string]: `${(i * 37) % 100}%`, ['--d' as string]: `${5 + (i % 7)}s`, ['--delay' as string]: `-${(i * 0.73).toFixed(2)}s` }} />)}</div>
            <div className="hero-copy">
              <div className="tiny red">P V P R A C &nbsp; / &nbsp; N O C T U R N E</div>
              <h1>Beyond<br />the ordinary.</h1>
              <p>Make your next Minecraft session your own.</p>
              <div className="nflex" style={{ marginTop: 16 }}><Btn className="big" onClick={p.onWardrobe}>Customize <Icon name="arrow" /></Btn></div>
            </div>
            <NModel className="" skinUrl={skin?.dataUrl} animation="idle" cape={n.cape} slim={n.slim === 'auto' ? !!skin?.slim : n.slim === 'slim'} yaw={yaw} onYaw={setYaw} />
            {p.account && <div className="nametag">{p.account.name}</div>}
            <div className="hero-bottom">
              <div className="nflex">
                <Btn v="ghost" aria-label="Previous scene" onClick={() => go(n.scene - 1)}>‹</Btn>
                <small className="scene-name">{scene.name}</small>
                <Btn v="ghost" aria-label="Next scene" onClick={() => go(n.scene + 1)}>›</Btn>
                <div className="dots">{SCENES.map((sc, i) => <button key={sc.name} type="button" aria-label={sc.name} className={`nb ${i === n.scene ? 'on' : ''}`} onClick={() => go(i)} />)}</div>
              </div>
              <Btn v="ghost" onClick={p.onWardrobe}><Icon name="skin" /> Skin</Btn>
            </div>
          </div>

          <div className="launchbar">
            <Btn className="big" onClick={p.onAddAccount} aria-label="Account"><Head skinUrl={skin?.dataUrl} size={24} /> {p.account?.name ?? 'No account'} ▾</Btn>
            <NSelect aria-label="Selected version" className="big" value={sel?.id ?? ''} onChange={e => p.onSelect(e.target.value)}>
              {p.profiles.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
              {p.profiles.length === 0 && <option value="">No version</option>}
            </NSelect>
            {sel
              ? (p.states[sel.id]?.stage === 'running'
                ? <Btn v="primary" className="big play" onClick={() => void window.api.game.kill(sel.id)}>■ Stop</Btn>
                : <PlayButton state={p.states[sel.id]} onClick={() => p.onLaunch(sel.id)} className="h-[50px] min-w-[190px]" label={`Play ${sel.name}`} idleText="Play" />)
              : <Btn v="primary" className="big play" onClick={p.onNew}><Icon name="plus" /> New version</Btn>}
          </div>

          <div className="spread sectionhead"><h2>Last played</h2><Btn v="ghost" onClick={p.onAll}>View all <Icon name="arrow" /></Btn></div>
          {recent.length === 0
            ? <div className="empty">No versions yet. <Btn v="ghost" onClick={p.onNew}>Create your first one</Btn></div>
            : <div className="list lastlist">{recent.map(pr => {
              const st = p.states[pr.id]
              const running = st?.stage === 'running'
              return (
                <div key={pr.id} className="listrow rowbg">
                  <Banner mc={pr.mcVersion} />
                  <div className="spacer">
                    <h3>{pr.name} {pr.pinned ? '★' : ''}</h3>
                    <small>{profileSubtitle(pr)} · {running ? 'Running' : pr.lastPlayed ? timeAgo(pr.lastPlayed) : 'Not played yet'}</small>
                  </div>
                  {running
                    ? <><Btn className="big" onClick={() => void window.api.game.launchAnother(pr.id)}><Icon name="plus" /> Another</Btn><Btn v="primary" className="big" onClick={() => void window.api.game.kill(pr.id)}>■ Stop</Btn></>
                    : <PlayButton state={st} onClick={() => p.onLaunch(pr.id)} className="h-[44px] min-w-[130px]" label={`Play ${pr.name}`} idleText="Play" />}
                  <Btn className="big sq" aria-label={`${pr.name} settings`} title="Version settings" onClick={() => p.onOpenProfile(pr.id)}><Icon name="settings" /></Btn>
                </div>)
            })}</div>}
          <div className="actions">
            <Btn className="big" onClick={p.onAll}><Icon name="versions" /> Manage all versions</Btn>
            <Btn v="primary" className="big" onClick={p.onNew}><Icon name="plus" /> New version</Btn>
          </div>
        </div>

        <aside className="sideinfo">
          <div className="panel">
            <div className="nflex tiny"><Icon name="servers" /> Your servers</div>
            {servers.servers.length === 0
              ? <p className="muted">Host a Minecraft server from this PC in a couple of clicks.</p>
              : <ul className="svlist">{servers.servers.slice(0, 4).map(sv => <li key={sv.id} className="nflex" style={{ gap: 7 }}><i className="dot" style={{ background: (servers.states[sv.id] ?? 'stopped') === 'running' ? '#4ade80' : '#6b6b75' }} />{sv.name}</li>)}</ul>}
            <Btn className="big" onClick={p.onServers}>Manage servers <Icon name="arrow" /></Btn>
          </div>
          <div className="panel">
            <div className="nflex tiny"><Icon name="clock" /> Playtime</div>
            <div className="stat">{play.n}<span className="muted">{play.u}</span></div>
            <p className="muted">{totalSec > 0 ? 'Across all your versions.' : 'Your playtime shows up here.'}</p>
          </div>
          <div className="panel">
            <div className="nflex tiny"><Icon name="mods" /> Mods and packs</div>
            <p className="muted">Find mods, resource packs and shaders for any version.</p>
            <Btn className="big" onClick={p.onMods}>Browse mods <Icon name="arrow" /></Btn>
          </div>
        </aside>
      </div>
    </div>
  )
}
