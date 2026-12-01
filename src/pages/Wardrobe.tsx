import { useEffect, useMemo, useRef, useState } from 'react'
import { Search, Plus, Shirt, Flag, Check } from 'lucide-react'
import type { PublicAccount } from '@shared/types'
import { Btn, Modal } from '../components/N'
import { Icon } from '../components/Icon'
import { NModel } from '../components/NModel'
import { normaliseSkin } from '../components/Player'
import { useNocturne } from '../lib/prefs'
import { toast } from '../lib/toast'
import { useSkin } from './Home'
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

type Tab = 'skins' | 'capes'

/** Wardrobe: pick a skin, preview it on the player, apply it. Capes only exist for Microsoft accounts. */
export function Wardrobe({ account }: { account: PublicAccount | null; onPage?: (p: never) => void }) {
  const [n, setN] = useNocturne()
  const [tab, setTab] = useState<Tab>('skins')
  const [q, setQ] = useState('')
  const [reset, setReset] = useState(0)
  const [yaw, setYaw] = useState(-22)
  const [importing, setImporting] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const accountSkin = useSkin(account)
  const premium = account?.type === 'msa'
  const custom = n.skin.startsWith('data:') ? n.skin : ''
  // The skin being looked at; "Apply skin" makes it the one the launcher shows.
  const [draft, setDraft] = useState(n.skin)
  useEffect(() => { setDraft(n.skin) }, [n.skin])
  useEffect(() => { if (!premium && tab === 'capes') setTab('skins') }, [premium, tab])

  const skins = useMemo(() => {
    const list: { key: string; name: string; src?: string }[] = []
    if (account) list.push({ key: '', name: account.name, src: accountSkin?.dataUrl })
    list.push({ key: 'original', name: 'Steve' })
    if (custom) list.push({ key: custom, name: 'Imported skin', src: custom })
    return list.filter(s => s.name.toLowerCase().includes(q.trim().toLowerCase()))
  }, [account, accountSkin, custom, q])

  const draftUrl = draft === 'original' ? undefined : draft.startsWith('data:') ? draft : accountSkin?.dataUrl
  const changed = draft !== n.skin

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

  return (
    <div className="page ward2">
      <h1 className="wtitle">Wardrobe</h1>
      <div className="wtabs">
        <button type="button" className={`wtab ${tab === 'skins' ? 'on' : ''}`} onClick={() => setTab('skins')}>
          <Shirt size={26} /><div><b>Skins</b><small>Update and manage your Minecraft skin</small></div>{tab === 'skins' && <Check size={16} className="wtick" />}
        </button>
        {premium && (
          <button type="button" className={`wtab ${tab === 'capes' ? 'on' : ''}`} onClick={() => setTab('capes')}>
            <Flag size={26} /><div><b>Capes</b><small>Capes from your Minecraft account</small></div>{tab === 'capes' && <Check size={16} className="wtick" />}
          </button>)}
      </div>

      <div className="wgrid">
        <div className="wmain">
          {tab === 'skins' && (<>
            <div className="wbar">
              <span className="wcount">All <i>{skins.length}</i></span>
              <label className="wsearch"><Search size={16} /><input placeholder="Search…" value={q} onChange={e => setQ(e.target.value)} /></label>
            </div>
            <div className="skingrid">
              <button type="button" className="skincard add" onClick={() => setImporting(true)}>
                <span className="addfig"><Plus size={26} /></span><b>Add skin</b>
              </button>
              {skins.map(s => (
                <button key={s.key || 'account'} type="button" className={`skincard ${draft === s.key ? 'on' : ''}`} onClick={() => setDraft(s.key)}>
                  <SkinFront src={s.src} /><b>{s.name}</b>
                </button>))}
            </div>
          </>)}
          {tab === 'capes' && (
            <div className="wempty"><Flag size={34} /><b>No capes to show yet</b><small>Capes owned by your Microsoft account will be listed here.</small></div>)}
        </div>

        <aside className="wprev">
          <div className="wprev-h"><b>Preview</b></div>
          <NModel skinUrl={draftUrl} animation="idle" slim={n.slim === 'auto' ? !!accountSkin?.slim : n.slim === 'slim'} yaw={yaw} onYaw={setYaw} resetToken={reset} />
          <div className="wprev-b">
            <Btn onClick={() => { setYaw(-22); setReset(r => r + 1) }}>Reset view</Btn>
            <Btn disabled={!changed} onClick={() => setDraft(n.skin)}>Cancel</Btn>
            <Btn v="primary" disabled={!changed} onClick={() => { setN({ skin: draft }); toast('Skin applied') }}>Apply skin</Btn>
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
