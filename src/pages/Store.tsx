import { useMemo, useState } from 'react'
import { Search, ArrowRight, ArrowLeft, Lock } from 'lucide-react'
import type { PublicAccount } from '@shared/types'
import { Btn, Modal } from '../components/N'
import { CosmeticArt } from '../components/CosmeticArt'
import { Coin } from '../components/Coin'
import { CATS, COSMETICS, RARITY, type Cat, type Cosmetic } from '../lib/cosmetics'
import { buy, saveEquipped, timeLeft, useStore } from '../lib/loadout'
import { NModel } from '../components/NModel'
import { useSkin } from './Home'
import { toast } from '../lib/toast'
import { track } from '../lib/quests'
import type { Page } from '../components/TitleBar'

export { Coin }

/** Item card shared by the store (price / owned) and the wardrobe (equip). */
export function CosmeticCard({ item, foot, onOpen, art = 112 }: { item: Cosmetic; foot: React.ReactNode; onOpen?: () => void; art?: number }) {
  const r = RARITY[item.rarity]
  return (
    <div className="ccard" style={{ ['--rc' as string]: r.color }} onClick={onOpen} role={onOpen ? 'button' : undefined} tabIndex={onOpen ? 0 : undefined} onKeyDown={e => { if (onOpen && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onOpen() } }}>
      <span className="cpool"><CosmeticArt item={item} size={art} /></span>
      <div className="cmeta"><b>{item.name}</b><small>{r.label}</small></div>
      {foot}
    </div>
  )
}

export function Store({ account, onPage }: { account: PublicAccount | null; onPage: (p: Page) => void }) {
  const st = useStore()
  const [cat, setCat] = useState<Cat | 'all'>('all')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<Cosmetic | null>(null)
  const [gate, setGate] = useState(false)
  const [wear, setWear] = useState(true)
  const [yaw, setYaw] = useState(0)
  const skin = useSkin(account)
  const t = timeLeft()
  const premium = account?.type === 'msa'
  const list = useMemo(() => COSMETICS.filter(c => (cat === 'all' || c.cat === cat) && c.name.toLowerCase().includes(q.trim().toLowerCase())), [cat, q])
  const owned = (id: string) => st.owned.includes(id)
  // The Aurora Nights banner shows three items that read clearly at a glance (the Binary Aura is only a few small pixels).
  const featured = COSMETICS.filter(c => ['cloak-glitch', 'cloak-fire', 'hat-vampire'].includes(c.id))

  const doBuy = (c: Cosmetic) => {
    // Offline (cracked) accounts must link Discord first so purchases can be saved; Microsoft accounts need nothing extra.
    if (!premium) { setGate(true); return }
    const r = buy(c.id)
    if (r === 'ok') { track('buy'); toast(`${c.name} added to your wardrobe`) }
    else if (r === 'coins') toast('Not enough coins')
  }
  const price = (c: Cosmetic) => owned(c.id) ? <span className="cown">Owned</span> : c.price === 0 ? <span className="cown">Free</span> : <span className="cprice"><Coin />{c.price.toLocaleString()}</span>

  if (open) {
    const rc = RARITY[open.rarity].color
    const equippedNow = st.equipped[open.cat] === open.id
    const catLabel = CATS.find(c => c.id === open.cat)?.label ?? ''
    return (
      <div className="page storepg sdet">
        <div className="sdtop">
          <button type="button" className="sdback" onClick={() => setOpen(null)}><ArrowLeft size={16} /> Back to Store</button>
          <span className="sdcrumb">Store / {catLabel} / {open.name}</span>
          <span className="spacer" /><span className="coinpill"><Coin size={22} />{st.coins.toLocaleString()}</span>
        </div>
        <div className="sdgrid">
          <div className="sdprev" style={{ ['--rc' as string]: rc }}>
            <h2>Preview</h2>
            <NModel loadout={wear ? { [open.cat]: open.id } : {}} flat noAuto className="stand" skinUrl={skin?.dataUrl} slim={!!skin?.slim} yaw={yaw} onYaw={setYaw} />
            <span className="sdhint">Drag to rotate</span>
            <button type="button" className="sdtoggle" onClick={() => setWear(w => !w)}>{wear ? 'Hide cosmetic' : 'Preview cosmetic'}</button>
          </div>
          <div className="sdinfo" style={{ ['--rc' as string]: rc }}>
            <span className="sdtag">{catLabel}</span>
            <h1>{open.name}</h1>
            <p className="muted">{open.blurb}</p>
            <div className="sdrar"><span><b>{RARITY[open.rarity].label}</b></span><span>Visible to PvpRac users only</span><span>Works on every Java Edition version</span></div>
            {!owned(open.id) && <div className="sdprice">{open.price === 0 ? 'Free' : <><Coin size={28} />{open.price.toLocaleString()}</>}</div>}
            {owned(open.id)
              ? <Btn v="primary" className="big" disabled={equippedNow} onClick={() => { saveEquipped({ ...st.equipped, [open.cat]: open.id }); track('equip'); toast(`${open.name} equipped`) }}>{equippedNow ? 'Equipped' : 'Equip'}</Btn>
              : <Btn v="primary" className="big" onClick={() => doBuy(open)}>{open.price === 0 ? 'Get' : 'Buy'}</Btn>}
            {equippedNow && <Btn className="big" onClick={() => { const e = { ...st.equipped }; delete e[open.cat]; saveEquipped(e) }}>Remove</Btn>}
            <Btn className="big" onClick={() => onPage('wardrobe')}>Open wardrobe</Btn>
            {!premium && !owned(open.id) && <p className="warnline">Offline accounts need a linked Discord account before buying, so purchases can be saved.</p>}
          </div>
        </div>
        {gate && (
          <Modal title="Connect Discord first" subtitle="Needed for offline accounts" icon={<Lock size={20} />} onClose={() => setGate(false)} footer={<><Btn className="big" onClick={() => setGate(false)}>Close</Btn><Btn className="big" disabled>Connect Discord</Btn></>}>
            <p className="muted">Purchases on offline accounts are saved to your Discord account, so they are not lost. Discord linking arrives with PvpRac accounts and is not available yet. Microsoft accounts can buy without it.</p>
          </Modal>)}
      </div>)
  }
  return (
    <div className="page storepg">
      <div className="sthead">
        <h1 className="wtitle">Store</h1>
        <div className="stnote"><Lock size={14} /> Preview store: items stay on this device until PvpRac servers launch</div>
        <span className="coinpill"><Coin size={22} />{st.coins.toLocaleString()}</span>
      </div>
      <div className="sttabs">
        <button type="button" className={`sttab ${cat === 'all' ? 'on' : ''}`} onClick={() => setCat('all')}>All</button>
        {CATS.map(c => <button key={c.id} type="button" className={`sttab ${cat === c.id ? 'on' : ''}`} onClick={() => setCat(c.id)}>{c.label}</button>)}
      </div>
      <label className="wsearch big"><Search size={16} /><input placeholder="Search the store…" value={q} onChange={e => setQ(e.target.value)} /></label>

      {cat === 'all' && !q && (
        <div className="stbanner">
          <div className="stb-t"><small>Winter Collection</small><h2>Aurora Nights</h2><p>Leaves the store in <b>{t.d}d {String(t.h).padStart(2, '0')}h</b></p>
            <button type="button" className="viewcol" onClick={() => { setOpen(featured[0]) }}>View collection <ArrowRight size={14} /></button></div>
          <div className="stb-a">{featured.map(f => <span key={f.id} onClick={() => setOpen(f)}><CosmeticArt item={f} size={96} /></span>)}</div>
        </div>)}

      <h2 className="sthd">{cat === 'all' ? 'All cosmetics' : CATS.find(c => c.id === cat)?.label}<small>{list.filter(c => owned(c.id)).length} / {list.length} owned</small></h2>
      <div className="cgrid">
        {list.map(c => <CosmeticCard key={c.id} art={150} item={c} onOpen={() => setOpen(c)} foot={<div className="cfoot">{price(c)}<span className="cview">View item <ArrowRight size={14} /></span></div>} />)}
        {list.length === 0 && <p className="muted">Nothing matches that search.</p>}
      </div>

      {gate && (
        <Modal title="Connect Discord first" subtitle="Needed for offline accounts" icon={<Lock size={20} />} onClose={() => setGate(false)} footer={<><Btn className="big" onClick={() => setGate(false)}>Close</Btn><Btn className="big" disabled>Connect Discord</Btn></>}>
          <p className="muted">Purchases on offline accounts are saved to your Discord account, so they are not lost. Discord linking arrives with PvpRac accounts and is not available yet. Microsoft accounts can buy without it.</p>
        </Modal>)}
    </div>
  )
}
