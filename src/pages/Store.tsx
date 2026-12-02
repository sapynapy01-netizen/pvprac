import { useMemo, useState } from 'react'
import { Search, ArrowRight, Sparkles, Lock } from 'lucide-react'
import type { PublicAccount } from '@shared/types'
import { Btn, Modal } from '../components/N'
import { CosmeticArt } from '../components/CosmeticArt'
import { CATS, COSMETICS, RARITY, type Cat, type Cosmetic } from '../lib/cosmetics'
import { buy, timeLeft, useStore } from '../lib/loadout'
import { toast } from '../lib/toast'
import type { Page } from '../components/TitleBar'

export const Coin = ({ size = 18 }: { size?: number }) => <i className="coin" style={{ width: size, height: size }} aria-hidden="true" />

/** Item card shared by the store (price / owned) and the wardrobe (equip). */
export function CosmeticCard({ item, foot, onOpen }: { item: Cosmetic; foot: React.ReactNode; onOpen?: () => void }) {
  const r = RARITY[item.rarity]
  return (
    <div className="ccard" style={{ ['--rc' as string]: r.color }} onClick={onOpen} role={onOpen ? 'button' : undefined} tabIndex={onOpen ? 0 : undefined} onKeyDown={e => { if (onOpen && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onOpen() } }}>
      <span className="cpool"><CosmeticArt item={item} size={112} /></span>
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
  const t = timeLeft()
  const premium = account?.type === 'msa'
  const list = useMemo(() => COSMETICS.filter(c => (cat === 'all' || c.cat === cat) && c.name.toLowerCase().includes(q.trim().toLowerCase())), [cat, q])
  const owned = (id: string) => st.owned.includes(id)
  const featured = COSMETICS.filter(c => c.rarity === 'epic').slice(0, 3)

  const doBuy = (c: Cosmetic) => {
    // Offline (cracked) accounts must link Discord first so purchases can be saved; Microsoft accounts need nothing extra.
    if (!premium) { setGate(true); return }
    const r = buy(c.id)
    if (r === 'ok') toast(`${c.name} added to your wardrobe`)
    else if (r === 'coins') toast('Not enough coins')
  }
  const price = (c: Cosmetic) => owned(c.id) ? <span className="cown">Owned</span> : c.price === 0 ? <span className="cown">Free</span> : <span className="cprice"><Coin />{c.price.toLocaleString()}</span>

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
        {list.map(c => <CosmeticCard key={c.id} item={c} onOpen={() => setOpen(c)} foot={<div className="cfoot">{price(c)}<span className="cview">View item <ArrowRight size={14} /></span></div>} />)}
        {list.length === 0 && <p className="muted">Nothing matches that search.</p>}
      </div>

      {open && (
        <Modal wide title={open.name} subtitle={`${RARITY[open.rarity].label} · ${CATS.find(c => c.id === open.cat)?.label}`} icon={<Sparkles size={20} />} onClose={() => setOpen(null)}
          footer={<>
            <Btn className="big" onClick={() => setOpen(null)}>Close</Btn><span className="spacer" />
            {owned(open.id)
              ? <Btn v="primary" className="big" onClick={() => { setOpen(null); onPage('wardrobe') }}>Open wardrobe</Btn>
              : <Btn v="primary" className="big" onClick={() => { doBuy(open); if (premium && st.coins >= open.price) setOpen(null) }}><Coin size={18} /> Buy for {open.price.toLocaleString()}</Btn>}
          </>}>
          <div className="citem">
            <span className="cpool big" style={{ ['--rc' as string]: RARITY[open.rarity].color }}><CosmeticArt item={open} size={190} /></span>
            <div className="cinfo"><p>{open.blurb}</p><ul><li>Animation: {open.anim === 'flap' ? 'flapping' : open.anim === 'pulse' ? 'glowing pulse' : open.anim === 'sparkle' ? 'sparkles' : 'gentle float'}</li><li>Visible to PvpRac users only</li><li>Java Edition</li></ul>
              {!premium && !owned(open.id) && <p className="warnline">Offline accounts need a linked Discord account before buying, so purchases can be saved.</p>}</div>
          </div>
        </Modal>)}
      {gate && (
        <Modal title="Connect Discord first" subtitle="Needed for offline accounts" icon={<Lock size={20} />} onClose={() => setGate(false)} footer={<><Btn className="big" onClick={() => setGate(false)}>Close</Btn><Btn className="big" disabled>Connect Discord</Btn></>}>
          <p className="muted">Purchases on offline accounts are saved to your Discord account, so they are not lost. Discord linking arrives with PvpRac accounts and is not available yet. Microsoft accounts can buy without it.</p>
        </Modal>)}
    </div>
  )
}
