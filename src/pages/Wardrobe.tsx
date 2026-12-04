import { useEffect, useMemo, useRef, useState } from 'react'
import { Search, Plus, Shirt, Flag, Check, Package, ArrowLeft } from 'lucide-react'
import type { PublicAccount } from '@shared/types'
import { Btn, Modal } from '../components/N'
import { Icon } from '../components/Icon'
import { NModel } from '../components/NModel'
import { LoadoutLayers } from '../components/LoadoutLayers'
import { CosmeticArt } from '../components/CosmeticArt'
import { normaliseSkin } from '../components/Player'
import { useNocturne } from '../lib/prefs'
import { toast } from '../lib/toast'
import { CATS, COSMETICS, byId, type Cat } from '../lib/cosmetics'
import { saveEquipped, useStore } from '../lib/loadout'
import { useIdentity } from '../lib/identity'
import { AccountGate } from '../components/AccountGate'
import { useSkin } from './Home'
import { CosmeticCard } from './Store'
import steve from '../assets/nocturne/steve.png'

/** A flat front view of a skin (head, body, arms, legs and the outer layer), drawn on a tiny canvas and scaled up. */
function SkinFront({ src }: { src?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current; if (!c) return
    let alive = true
    const im = new Image()
    im.onload = () => {
      if (!alive) return
      const t = new Image()
      t.onload = () => {
        if (!alive) return
        const g = c.getContext('2d')!; g.imageSmoothingEnabled = false; g.clearRect(0, 0, 16, 32)
        const d = (sx: number, sy: number, w: number, h: number, dx: number, dy: number) => g.drawImage(t, sx, sy, w, h, dx, dy, w, h)
        d(8, 8, 8, 8, 4, 0); d(20, 20, 8, 12, 4, 8); d(44, 20, 4, 12, 0, 8); d(36, 52, 4, 12, 12, 8); d(4, 20, 4, 12, 4, 20); d(20, 52, 4, 12, 8, 20)
        d(40, 8, 8, 8, 4, 0); d(20, 36, 8, 12, 4, 8); d(44, 36, 4, 12, 0, 8); d(52, 52, 4, 12, 12, 8); d(4, 36, 4, 12, 4, 20); d(4, 52, 4, 12, 8, 20)
      }
      t.src = normaliseSkin(im)
    }
    im.src = src || steve
    return () => { alive = false }
  }, [src])
  return <canvas ref={ref} width={16} height={32} className="skinfront" />
}

type Tab = 'inv' | 'skins' | 'capes'
type Eq = Partial<Record<Cat, string>>
const same = (a: Eq, b: Eq) => CATS.every(c => a[c.id] === b[c.id])

/** Wardrobe: Inventory (equip what you own), Skins, Capes (Microsoft accounts only). One preview, one Save. */
export function Wardrobe({ account, initialTab = 'inv', onBack, backLabel = 'Back to Accounts' }: { account: PublicAccount | null; initialTab?: Tab; onBack?: () => void; backLabel?: string }) {
  const [n, setN] = useNocturne()
  const st = useStore()
  const idn = useIdentity()
  const locked = idn.access === 'locked' || idn.access === 'none'
  const [tab, setTab] = useState<Tab>(initialTab)
  const [cat, setCat] = useState<Cat | 'all'>('all')
  const [q, setQ] = useState('')
  const [reset, setReset] = useState(0)
  const [yaw, setYaw] = useState(-22)
  const [importing, setImporting] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const accountSkin = useSkin(account)
  const premium = account?.type === 'msa'
  const custom = n.skin.startsWith('data:') ? n.skin : ''
  const [draft, setDraft] = useState(n.skin)
  const [eq, setEq] = useState<Eq>(st.equipped)
  useEffect(() => { setDraft(n.skin) }, [n.skin])
  // Another account (or a saved change) means another loadout: start from what that identity really has equipped.
  useEffect(() => { setEq(st.equipped) }, [st])
  useEffect(() => { if (!premium && tab === 'capes') setTab('inv') }, [premium, tab])

  const owned = useMemo(() => COSMETICS.filter(c => st.owned.includes(c.id) && (cat === 'all' || c.cat === cat) && c.name.toLowerCase().includes(q.trim().toLowerCase())), [st.owned, cat, q])
  const skins = useMemo(() => {
    const list: { key: string; name: string; src?: string }[] = []
    if (account) list.push({ key: '', name: account.name, src: accountSkin?.dataUrl })
    if (custom) list.push({ key: custom, name: 'Imported skin', src: custom })
    return list.filter(s => s.name.toLowerCase().includes(q.trim().toLowerCase()))
  }, [account, accountSkin, custom, q])

  const draftUrl = draft.startsWith('data:') ? draft : accountSkin?.dataUrl
  const changed = draft !== n.skin || !same(eq, st.equipped)
  const toggle = (id: string) => { const it = byId(id); if (!it) return; setEq(e => { const next = { ...e }; if (next[it.cat] === id) delete next[it.cat]; else next[it.cat] = id; return next }) }

  const save = () => { setN({ skin: draft }); saveEquipped(eq); toast('Saved') }
  const cancel = () => { setDraft(n.skin); setEq(st.equipped) }
  const doImport = () => {
    if (!file) { toast('Choose a PNG'); return }
    const r = new FileReader()
    r.onload = () => {
      const im = new Image()
      im.onload = () => {
        if (im.width !== 64 || im.height !== 64) { toast('Skin must be 64 × 64'); return }
        setN({ skin: String(r.result) }); setImporting(false); setFile(null); toast('Skin added')
      }
      im.onerror = () => toast('Invalid PNG')
      im.src = String(r.result)
    }
    r.readAsDataURL(file)
  }
  const tabBtn = (id: Tab, icon: React.ReactNode, title: string, sub: string) => (
    <button type="button" className={`wtab ${tab === id ? 'on' : ''}`} onClick={() => setTab(id)}>{icon}<div><b>{title}</b><small>{sub}</small></div>{tab === id && <Check size={16} className="wtick" />}</button>)
  const equippedItems = CATS.map(c => eq[c.id]).filter(Boolean).map(id => byId(id as string)!).filter(Boolean)

  return (
    <div className="page ward2">
      <div className="whead"><h1 className="wtitle">Wardrobe</h1>{onBack && <button type="button" className="nb ap-btn wback" onClick={onBack}><ArrowLeft size={16} aria-hidden="true" /> {backLabel}</button>}</div>
      <div className="wtabs">
        {tabBtn('inv', <Package size={26} />, 'Inventory', 'Manage your cosmetics and active loadout')}
        {tabBtn('skins', <Shirt size={26} />, 'Skins', 'Update and manage your Minecraft skin')}
        {premium && tabBtn('capes', <Flag size={26} />, 'Capes', 'Equip your Minecraft capes')}
      </div>

      <div className="wgrid">
        <div className="wmain">
          {tab === 'inv' && locked && <AccountGate account={account} what="cosmetics" />}
          {tab === 'inv' && !locked && (<>
            <div className="chips">
              <button type="button" className={`chip ${cat === 'all' ? 'on' : ''}`} onClick={() => setCat('all')}>All</button>
              {CATS.map(c => <button key={c.id} type="button" className={`chip ${cat === c.id ? 'on' : ''}`} onClick={() => setCat(c.id)}>{c.label}</button>)}
            </div>
            <label className="wsearch big"><Search size={16} /><input placeholder="Search…" value={q} onChange={e => setQ(e.target.value)} /></label>
            <div className="cgrid">
              {owned.map(c => {
                const on = eq[c.cat] === c.id
                return <CosmeticCard key={c.id} item={c} foot={<button type="button" className={`equip ${on ? 'on' : ''}`} onClick={() => toggle(c.id)}>{on ? 'Equipped' : 'Equip'}<Check size={15} /></button>} />
              })}
              {owned.length === 0 && <p className="muted">Nothing here yet. Find more in the Store.</p>}
            </div>
          </>)}
          {tab === 'skins' && (<>
            <label className="wsearch big"><Search size={16} /><input placeholder="Search…" value={q} onChange={e => setQ(e.target.value)} /></label>
            <div className="skingrid">
              <button type="button" className="skincard add" onClick={() => setImporting(true)}><span className="addfig"><Plus size={26} /></span><b>Add skin</b></button>
              {skins.map(s => (
                <button key={s.key || 'account'} type="button" className={`skincard ${draft === s.key ? 'on' : ''}`} onClick={() => setDraft(s.key)}><SkinFront src={s.src} /><b>{s.name}</b></button>))}
            </div>
          </>)}
          {tab === 'capes' && <div className="wempty"><Flag size={34} /><b>No capes to show yet</b><small>Capes owned by your Microsoft account will be listed here.</small></div>}
        </div>

        <aside className="wprev">
          <div className="wprev-h"><b>Preview</b><small>{equippedItems.length} applied</small></div>
          <LoadoutLayers equipped={eq}>
            <NModel loadout={eq} skinUrl={draftUrl} animation="idle" slim={n.slim === 'auto' ? !!accountSkin?.slim : n.slim === 'slim'} yaw={yaw} onYaw={setYaw} resetToken={reset} />
          </LoadoutLayers>
          {equippedItems.length > 0 && <div className="loadchips">{equippedItems.map(i => <span key={i.id} title={i.name}><CosmeticArt item={i} size={34} still /></span>)}</div>}
          <div className="wprev-b">
            <Btn onClick={() => { setYaw(-22); setReset(r => r + 1) }}>Reset view</Btn>
            <Btn disabled={!changed} onClick={cancel}>Cancel</Btn>
            <Btn v="primary" disabled={!changed} onClick={save}>Save loadout</Btn>
          </div>
        </aside>
      </div>

      {importing && (
        <Modal title="Add skin" subtitle="Use a 64×64 Minecraft skin PNG." icon={<Icon name="skin" />} onClose={() => setImporting(false)} footer={<><Btn className="big" onClick={() => setImporting(false)}>Cancel</Btn><Btn v="primary" className="big" onClick={doImport}>Add</Btn></>}>
          <p className="muted">Pick a 64 × 64 Minecraft Java skin texture.</p>
          <label>Skin file</label>
          <input type="file" accept="image/png" onChange={e => setFile(e.target.files?.[0] ?? null)} />
        </Modal>)}
    </div>
  )
}
