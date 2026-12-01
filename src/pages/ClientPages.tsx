import { NSelect } from '../components/NSelect'
import { useEffect, useRef, useState } from 'react'
import type { Profile, PublicAccount } from '@shared/types'
import { Btn, Field, Modal, PageHead, Tabs, Tag } from '../components/N'
import { Icon, Logo } from '../components/Icon'
import { NModel } from '../components/NModel'
import { SCENES, useSkin } from './Home'
import { useNocturne } from '../lib/prefs'
import { toast } from '../lib/toast'
import type { Page } from '../components/TitleBar'

const ANIMS = ['idle', 'walk', 'run', 'wave', 'spin', 'jump'] as const

export function Wardrobe({ account, onPage }: { account: PublicAccount | null; onPage: (p: Page) => void }) {
  const [n, setN] = useNocturne()
  const [yaw, setYaw] = useState(-22)
  const [reset, setReset] = useState(0)
  const [importing, setImporting] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const accountSkin = useSkin(account)
  const skinUrl = n.skin === 'original' ? undefined : n.skin.startsWith('data:') ? n.skin : accountSkin?.dataUrl

  const doImport = () => {
    if (!file) { toast('Choose a PNG'); return }
    const r = new FileReader()
    r.onload = () => {
      const im = new Image()
      im.onload = () => {
        if (im.width !== 64 || im.height !== 64) { toast('Skin must be 64 × 64'); return }
        setN({ skin: String(r.result) }); setImporting(false); setFile(null); toast('Skin preview imported')
      }
      im.onerror = () => toast('Invalid PNG')
      im.src = String(r.result)
    }
    r.readAsDataURL(file)
  }
  return (
    <div className="page">
      <PageHead title="Wardrobe" />
      <div className="ward">
        <div className="nstack">
          <div className="panel">
            <div className="spread"><h2>Skin collection</h2><Btn v="primary" onClick={() => setImporting(true)}>Import PNG</Btn></div>
            <div className="cards" style={{ marginTop: 12, gridTemplateColumns: 'repeat(2,1fr)' }}>
              <Btn className={`skinoption ${n.skin === '' ? 'on' : ''}`} onClick={() => setN({ skin: '' })}><Icon name="skin" /> {account ? `${account.name}'s skin` : 'Default skin'}</Btn>
              <Btn className={`skinoption ${n.skin === 'original' ? 'on' : ''}`} onClick={() => setN({ skin: 'original' })}><Icon name="skin" /> Steve (default)</Btn>
              <Btn className={`skinoption ${n.skin.startsWith('data:') ? 'on' : ''}`} onClick={() => setImporting(true)}><Icon name="skin" /> Custom imported skin</Btn>
            </div>
          </div>
          <div className="panel">
            <h2>Scene collection</h2>
            <div className="cards" style={{ marginTop: 12, gridTemplateColumns: 'repeat(3,1fr)' }}>
              {SCENES.map((s, i) => (
                <button key={s.name} type="button" className={`nb ${i === n.scene ? 'on' : ''}`} style={{ padding: 0, overflow: 'hidden', textAlign: 'left', display: 'block' }} onClick={() => setN({ scene: i })}>
                  <div style={{ height: 74, background: `center/cover url(${s.src})` }} /><div style={{ padding: 8 }}>{s.name}</div>
                </button>))}
            </div>
          </div>
          <div className="panel">
            <h2>Cape preview</h2>
            <Field title="Nocturne cape" desc="Cosmetic concept"><input type="checkbox" checked={n.cape} onChange={e => setN({ cape: e.target.checked })} /></Field>
          </div>
        </div>
        <div className="panel nstack">
          <div className="spread"><h2>Live preview</h2><Tag>Drag to rotate</Tag></div>
          <NModel skinUrl={skinUrl} animation={n.animation} cape={n.cape} slim={n.slim === 'auto' ? !!accountSkin?.slim : n.slim === 'slim'} yaw={yaw} onYaw={setYaw} resetToken={reset} />
          <div className="nflex nwrap">{ANIMS.map(a => <Btn key={a} v={n.animation === a ? 'on' : ''} onClick={() => setN({ animation: a })}>{a[0].toUpperCase() + a.slice(1)}</Btn>)}</div>
          <Field title="Arm model" desc="Automatic uses your account's skin model"><NSelect value={n.slim} onChange={e => setN({ slim: e.target.value as 'auto' | 'classic' | 'slim' })}><option value="auto">Automatic</option><option value="classic">Classic</option><option value="slim">Slim</option></NSelect></Field>
          <Field title="Inertia" desc="Keep spinning briefly after you let go"><input type="checkbox" aria-label="Inertia" checked={n.inertia} onChange={e => setN({ inertia: e.target.checked })} /></Field>
          <Field title="Auto-rotate" desc="Slowly turn when idle; pauses while you drag"><input type="checkbox" aria-label="Auto-rotate" checked={n.autoRotate} onChange={e => setN({ autoRotate: e.target.checked })} /></Field>
          <Btn onClick={() => { setYaw(-22); setReset(r => r + 1) }}>Reset camera</Btn>
          <Btn v="primary" onClick={() => onPage('home')}>Return home</Btn>
        </div>
      </div>
      {importing && (
        <Modal title="Import skin PNG" subtitle="Use a 64×64 Minecraft skin." icon={<Icon name="skin" />} onClose={() => setImporting(false)} footer={<><Btn onClick={() => setImporting(false)}>Cancel</Btn><Btn v="primary" onClick={doImport}>Import</Btn></>}>
          <p className="muted">Use a 64 × 64 Minecraft Java classic-arm texture. Preview renders the base layer.</p>
          <label>Skin file</label>
          <input type="file" accept="image/png" onChange={e => setFile(e.target.files?.[0] ?? null)} />
        </Modal>)}
    </div>
  )
}

export function Practice() {
  return (
    <div className="page">
      <PageHead title="PvP Practice" desc={<>Train in a dedicated fair-play practice interface. <Tag>New concept</Tag></>} />
      <div className="panel nstack">
        <h2>Configure session</h2>
        <Field title="Game mode" desc="Choose a training kit"><NSelect>{['Spear Mace', 'Sword', 'Axe', 'Crystal', 'UHC'].map(x => <option key={x}>{x}</option>)}</NSelect></Field>
        <Field title="Training tier" desc="Bot skill preset"><NSelect>{[5, 4, 3, 2, 1].map(x => <option key={x}>Tier {x}</option>)}</NSelect></Field>
        <Field title="Arena" desc="Practice environment"><NSelect>{['Obsidian Arena', 'Open Plains', 'Ruins'].map(x => <option key={x}>{x}</option>)}</NSelect></Field>
        <Btn v="primary" onClick={() => toast('Practice bot integration required · session preview')}>Preview session</Btn>
        <p className="muted">This screen proposes controls only; no bot is running.</p>
      </div>
    </div>
  )
}

export function Quests() {
  const [n, setN] = useNocturne()
  const [tab, setTab] = useState<'Weekly' | 'Monthly' | 'Rewards'>('Weekly')
  const rows: [string, number, number][] = [[`Practice for ${tab === 'Weekly' ? '1 hour' : '5 hours'}`, 30, 60], ['Win practice matches', 1, 3], ['Complete a training session', 1, 1]]
  const claim = () => { if (!n.claimed) setN({ points: n.points + 100, claimed: true }) }
  const redeem = () => { if (n.points < 100) { toast('Not enough demo points'); return } setN({ points: n.points - 100, cape: true }); toast('Cape equipped in preview') }
  return (
    <div className="page">
      <PageHead title="Quests" desc={<>Earn cosmetic points through legitimate practice. <Tag>New concept</Tag></>}><Tag>{n.points} demo points</Tag></PageHead>
      <div className="toolbar"><Tabs items={['Weekly', 'Monthly', 'Rewards'] as const} active={tab} onChange={setTab} /></div>
      <div className="panel nstack">
        {tab === 'Rewards'
          ? <><h2>Cosmetic rewards</h2><Field title="Nocturne cape" desc="100 demo points"><Btn v="primary" onClick={redeem}>Redeem</Btn></Field></>
          : rows.map(([name, c, t], i) => (
            <div key={name} className="field">
              <div style={{ width: '75%', maxWidth: '75%' }}><h3>{name}</h3><small>{c} / {t} · sample progress</small><div className="progress" style={{ marginTop: 8 }}><i style={{ width: `${(c / t) * 100}%` }} /></div></div>
              {i === 2 ? <Btn v={n.claimed ? '' : 'primary'} onClick={claim}>{n.claimed ? 'Claimed' : 'Claim 100'}</Btn> : <Tag>In progress</Tag>}
            </div>))}
      </div>
    </div>
  )
}

/** The in-game main menu the client will show, previewed here with the active version. */
export function InGame({ profile, onPage, onOpenWorlds }: { profile: Profile | null; onPage: (p: Page) => void; onOpenWorlds: (id: string) => void }) {
  const [n] = useNocturne()
  const [dlg, setDlg] = useState<'' | 'single' | 'multi'>('')
  const scene = SCENES[((n.scene % 3) + 3) % 3]
  const items: [string, () => void][] = [
    ['Singleplayer', () => setDlg('single')], ['Multiplayer', () => setDlg('multi')], ['PvP Practice', () => onPage('practice')], ['Client mods', () => onPage('gamemods')],
    ['Cosmetics', () => onPage('wardrobe')], ['Options', () => onPage('settings')], ['Quit game preview', () => onPage('home')]
  ]
  return (
    <div className="game" style={{ ['--gameart' as string]: `url(${scene.src})`, minHeight: 'calc(100vh - 100px)' }}>
      <div className="particles">{Array.from({ length: 18 }, (_, i) => <i key={i} style={{ ['--x' as string]: `${(i * 37) % 100}%`, ['--d' as string]: `${5 + (i % 7)}s`, ['--delay' as string]: `-${(i * 0.73).toFixed(2)}s` }} />)}</div>
      <div className="return"><Btn onClick={() => onPage('home')}>← Launcher</Btn></div>
      <div className="gamemenu">
        <div><Logo /><h1>PvpRac</h1><div className="tiny" style={{ marginBottom: 12 }}>MINECRAFT CLIENT / NOCTURNE</div></div>
        {items.map(([label, run]) => <Btn key={label} onClick={run}>{label} <span style={{ float: 'right' }}>›</span></Btn>)}
      </div>
      <div className="gameinfo muted">Minecraft {profile?.mcVersion ?? '1.21.1'} · PvpRac v{__APP_VERSION__} · UI preview</div>
      {dlg === 'single' && <Modal title="Singleplayer" onClose={() => setDlg('')} footer={<><Btn onClick={() => setDlg('')}>Close</Btn><Btn v="primary" onClick={() => { setDlg(''); if (profile) onOpenWorlds(profile.id); else onPage('profiles') }}>World manager</Btn></>}><p className="muted">This preview is not the live game. Open the worlds manager for your active version instead.</p></Modal>}
      {dlg === 'multi' && <Modal title="Multiplayer" onClose={() => setDlg('')} footer={<><Btn onClick={() => setDlg('')}>Back</Btn><Btn v="primary" onClick={() => { setDlg(''); toast('Multiplayer connection simulated') }}>Preview connection</Btn></>}><label>Server address</label><input placeholder="example.net" /><p className="muted" style={{ marginTop: 9 }}>Connection is simulated only.</p></Modal>}
    </div>
  )
}

export function ClientMods({ onPage }: { onPage: (p: Page) => void }) {
  const [n, setN] = useNocturne()
  return (
    <div className="page">
      <PageHead title="Client mods" desc="Independent client GUI concept."><Btn onClick={() => onPage('hud')}>HUD editor</Btn><Btn onClick={() => onPage('ingame')}>← Game</Btn></PageHead>
      <div className="panel">
        {Object.entries(n.modules).map(([name, on]) => (
          <Field key={name} title={name} desc="Visual / quality-of-life preview"><input aria-label={name} type="checkbox" checked={on} onChange={e => setN({ modules: { ...n.modules, [name]: e.target.checked } })} /></Field>))}
      </div>
    </div>
  )
}

const HUD_LABEL: Record<string, string> = { 'FPS Counter': '240 FPS', 'CPS Counter': '8 CPS', 'Keystrokes': 'W A S D' }

export function HudEditor({ onPage }: { onPage: (p: Page) => void }) {
  const [n, setN] = useNocturne()
  const scene = SCENES[((n.scene % 3) + 3) % 3]
  const names = Object.entries(n.modules).filter(([k, on]) => on && ['FPS Counter', 'CPS Counter', 'Keystrokes', 'Armor HUD', 'Coordinates'].includes(k)).map(([k]) => k)
  const box = useRef<HTMLDivElement>(null)
  const drag = useRef<{ name: string; sx: number; sy: number; ox: number; oy: number } | null>(null)
  useEffect(() => { drag.current = null }, [names.join()])
  const pos = (name: string, i: number): [number, number] => n.hud[name] ?? [16 + i * 100, 18 + i * 35]
  return (
    <div className="page">
      <PageHead title="HUD editor" desc="Drag enabled widgets to arrange the overlay."><Btn onClick={() => setN({ hud: {} })}>Reset layout</Btn><Btn v="primary" onClick={() => onPage('gamemods')}>Done</Btn></PageHead>
      <div className="hud" ref={box} style={{ ['--gameart' as string]: `url(${scene.src})` }}>
        {names.map((name, i) => {
          const [x, y] = pos(name, i)
          return (
            <div key={name} className="huditem" style={{ left: x, top: y }}
              onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { name, sx: e.clientX, sy: e.clientY, ox: x, oy: y } }}
              onPointerMove={e => {
                const d = drag.current; const b = box.current; if (!d || d.name !== name || !b) return
                const el = e.currentTarget
                el.style.left = `${Math.max(0, Math.min(b.clientWidth - el.offsetWidth, d.ox + e.clientX - d.sx))}px`
                el.style.top = `${Math.max(0, Math.min(b.clientHeight - el.offsetHeight, d.oy + e.clientY - d.sy))}px`
              }}
              onPointerUp={e => { if (drag.current?.name === name) { setN({ hud: { ...n.hud, [name]: [e.currentTarget.offsetLeft, e.currentTarget.offsetTop] } }); drag.current = null } }}>
              {HUD_LABEL[name] ?? name}
            </div>)
        })}
      </div>
    </div>
  )
}
