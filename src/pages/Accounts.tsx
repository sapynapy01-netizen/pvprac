import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Eraser, Image as ImageIcon, LogOut, MoreHorizontal, Plus, RefreshCw, Search, Trash2 } from 'lucide-react'
import type { DeviceCodeInfo, PublicAccount } from '@shared/types'
import { Btn, Modal } from '../components/N'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { Head } from '../components/Head'
import { toast } from '../lib/toast'
import { usePvUser } from '../lib/pvauth'
import { linkedIgn, releaseLink, takenByOther, useIdentity } from '../lib/identity'
import { accountBanner, accountCrop, addedOn, modeArt } from '../lib/accbanner'
import { useSkin } from './Home'

const kind = (a: PublicAccount) => (a.type === 'msa' ? 'Microsoft' : 'Offline')
const clean = (e: unknown) => (e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
const skinArg = (a: PublicAccount) => ({ type: a.type, uuid: a.uuid, name: a.name })

function AccHead({ a, size = 52 }: { a: PublicAccount; size?: number }) { const sk = useSkin(a); return <Head skinUrl={sk?.dataUrl} size={size} /> }

type MenuItem = { id: string; label: string; icon: React.ReactNode; run: () => void; off?: boolean; title?: string }

/** The "..." menu of one account card: opens under its button and closes on a click outside, Escape, scroll or choosing an item. */
function Menu({ anchor, items, onClose }: { anchor: DOMRect; items: MenuItem[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const down = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) onClose() }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); onClose() } }
    const close = () => onClose()
    window.addEventListener('mousedown', down, true); window.addEventListener('keydown', key, true); window.addEventListener('resize', close); window.addEventListener('wheel', close, true)
    ref.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus()
    return () => { window.removeEventListener('mousedown', down, true); window.removeEventListener('keydown', key, true); window.removeEventListener('resize', close); window.removeEventListener('wheel', close, true) }
  }, [onClose])
  const w = 236, h = items.length * 40 + 12
  const left = Math.max(8, Math.min(innerWidth - w - 8, anchor.right - w))
  const top = anchor.bottom + 6 + h > innerHeight ? Math.max(8, anchor.top - h - 6) : anchor.bottom + 6
  return createPortal(
    <div ref={ref} className="ac-menu" role="menu" aria-label="Account options" style={{ left, top, width: w }}>
      {items.map(i => (
        <button key={i.id} type="button" role="menuitem" disabled={i.off} title={i.title} className="ac-mi" onClick={() => { onClose(); i.run() }}>{i.icon}<span>{i.label}</span></button>))}
    </div>, document.body)
}

/** Accounts: one card per Minecraft account (pixel background, tilts under the pointer), a search box and an Add account card. */
export function Accounts({ accounts, selected, onChanged, onSkins }: { accounts: PublicAccount[]; selected: string | null; onChanged: () => Promise<void>; onSkins: (a: PublicAccount) => void }) {
  const pv = usePvUser()
  useIdentity()   // re-render when the link between the PvpRac account and a Minecraft name changes
  const linked = pv ? linkedIgn() : null
  const added = useMemo(() => addedOn(accounts.map(a => a.id)), [accounts])
  const [q, setQ] = useState('')
  const [adding, setAdding] = useState(false)
  const [menu, setMenu] = useState<{ id: string; rect: DOMRect } | null>(null)
  const [removing, setRemoving] = useState<PublicAccount | null>(null)
  const [removeBusy, setRemoveBusy] = useState(false)
  const [releasing, setReleasing] = useState<PublicAccount | null>(null)
  const [using, setUsing] = useState<PublicAccount | null>(null)
  const [useBusy, setUseBusy] = useState(false)

  const shown = accounts.filter(a => !q.trim() || a.name.toLowerCase().includes(q.trim().toLowerCase()))
  const askUse = (a: PublicAccount) => { if (a.id === selected) toast(`You are already playing as ${a.name}`); else setUsing(a) }
  const doUse = async () => {
    if (!using) return
    setUseBusy(true)
    try { await window.api.accounts.select(using.id); await onChanged(); toast(`Now playing as ${using.name}`) } catch (e) { toast(clean(e)) }
    setUseBusy(false); setUsing(null)
  }
  const doRemove = async () => {
    if (!removing) return
    setRemoveBusy(true)
    try { await window.api.accounts.remove(removing.id); await onChanged(); toast(`${removing.name} removed`) } catch (e) { toast(clean(e)) }
    setRemoveBusy(false); setRemoving(null)
  }
  const refreshSkin = async (a: PublicAccount, wipe: boolean) => {
    try { await window.api.skinForget(skinArg(a), wipe); await window.api.skin(skinArg(a)); toast(wipe ? `Skin cache cleared for ${a.name}` : `Refreshing the skin of ${a.name}…`) } catch (e) { toast(clean(e)) }
  }
  const items = (a: PublicAccount): MenuItem[] => {
    const mine = linked?.id === a.id
    const list: MenuItem[] = []
    if (a.id !== selected) list.push({ id: 'use', label: 'Use this account', icon: <Check size={17} />, run: () => askUse(a) })
    list.push({ id: 'refresh', label: 'Refresh skin', icon: <RefreshCw size={17} />, run: () => void refreshSkin(a, false) })
    list.push({ id: 'cache', label: 'Clear cache', icon: <Eraser size={17} />, run: () => void refreshSkin(a, true) })
    if (mine) list.push({ id: 'release', label: 'Release claim', icon: <LogOut size={17} />, run: () => setReleasing(a) })
    list.push({ id: 'delete', label: 'Delete', icon: <Trash2 size={17} />, run: () => setRemoving(a) })
    return list
  }
  const menuAcc = menu ? accounts.find(a => a.id === menu.id) ?? null : null

  return (
    <div className="page ac">
      <h1 className="wtitle">Your Accounts</h1>
      <label className="ac-search"><Search size={18} aria-hidden="true" /><input aria-label="Search accounts" placeholder="Search accounts..." value={q} onChange={e => setQ(e.target.value)} /></label>
      <div className="ac-grid">
        {shown.map(a => {
          const isSel = a.id === selected; const mine = linked?.id === a.id; const other = pv && !mine ? takenByOther(a.id) : null
          return (
            <article key={a.id} className={`ac-card${isSel ? ' sel' : ''}`} aria-label={a.name}
              onPointerMove={e => {
                const el = e.currentTarget; if (e.pointerType !== 'mouse' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
                const r = el.getBoundingClientRect(), px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height
                el.style.setProperty('--rx', `${((0.5 - py) * 7).toFixed(2)}deg`); el.style.setProperty('--ry', `${((px - 0.5) * 9).toFixed(2)}deg`)
                el.style.setProperty('--gx', `${(px * 100).toFixed(1)}%`); el.style.setProperty('--gy', `${(py * 100).toFixed(1)}%`); el.classList.add('hot')
              }}
              onPointerLeave={e => { const el = e.currentTarget; el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); el.classList.remove('hot') }}>
              <span className="ac-art" aria-hidden="true" style={{ backgroundImage: `url(${accountBanner()})`, backgroundPosition: accountCrop(a.uuid || a.name) }} />
              <button type="button" className="ac-hit" aria-label={`Use ${a.name}`} onClick={() => askUse(a)} />
              <span className="ac-slant" aria-hidden="true" />
              <span className="ac-glare" aria-hidden="true" />
              {isSel && <span className="ac-check" role="img" aria-label="Selected account" title="Selected account"><Check size={17} strokeWidth={3} /></span>}
              <div className="ac-top">
                <AccHead a={a} />
                <span className="ac-who">
                  <b>{a.name}</b>
                  <small>{kind(a)} · Added {new Date(added[a.id] ?? Date.now()).toLocaleDateString()}</small>
                  {(mine || other) && <small className="ac-link">{mine ? 'Linked to your PvpRac account' : `Belongs to PvpRac account “${other}”`}</small>}
                </span>
              </div>
              <div className="ac-bar">
                <button type="button" className="ac-skins" onClick={() => onSkins(a)}><ImageIcon size={16} aria-hidden="true" /> Skins</button>
                <button type="button" className="ac-more" aria-label={`Options for ${a.name}`} aria-haspopup="menu" aria-expanded={menu?.id === a.id} onClick={e => { const rect = e.currentTarget.getBoundingClientRect(); setMenu(m => m?.id === a.id ? null : { id: a.id, rect }) }}><MoreHorizontal size={18} /></button>
              </div>
            </article>)
        })}
        <button type="button" className="ac-add" onClick={() => setAdding(true)}><Plus size={34} strokeWidth={1.4} aria-hidden="true" /><span>Add account</span></button>
      </div>
      {shown.length === 0 && accounts.length > 0 && <p className="ac-none">No account matches “{q}”.</p>}
      {accounts.length === 0 && <p className="ac-none">You have no Minecraft account yet. Add a Microsoft or an offline account to start playing.</p>}

      {menu && menuAcc && <Menu anchor={menu.rect} items={items(menuAcc)} onClose={() => setMenu(null)} />}
      {adding && <AddAccount onClose={() => setAdding(false)} onChanged={onChanged} />}
      {using && (
        <ConfirmDialog title="Do you want to use this account?" icon={<Check size={26} />} confirmLabel="Yes, use it" cancelLabel="No, keep mine" busy={useBusy}
          onCancel={() => setUsing(null)} onConfirm={() => void doUse()}
          subject={<><AccHead a={using} size={28} /><b>{using.name}</b><small>{kind(using)}</small></>}>
          <p>The launcher, Wardrobe, Social and your skin switch to {using.name} right away.</p>
        </ConfirmDialog>)}
      {removing && (
        <ConfirmDialog title="Are you sure you want to remove this account?" icon={<Trash2 size={26} />} confirmLabel="Yes, remove" cancelLabel="No, keep it" busy={removeBusy}
          onCancel={() => setRemoving(null)} onConfirm={() => void doRemove()}
          subject={<><AccHead a={removing} size={28} /><b>{removing.name}</b><small>{kind(removing)}</small></>}>
          <p>{removing.name} will be taken out of the launcher on this PC.{removing.type === 'msa' ? ' You can sign in with it again at any time.' : ''} Coins and cosmetics are not deleted: they stay saved on your PvpRac account.</p>
        </ConfirmDialog>)}
      {releasing && (
        <ConfirmDialog title="Release this name from your PvpRac account?" icon={<LogOut size={26} />} confirmLabel="Yes, release" cancelLabel="No, keep it linked"
          onCancel={() => setReleasing(null)} onConfirm={() => { toast(releaseLink() ? `${releasing.name} released. Transfer your account to a name to use it again` : 'Nothing to release'); setReleasing(null) }}
          subject={<><AccHead a={releasing} size={28} /><b>{releasing.name}</b><small>{kind(releasing)}</small></>}>
          <p>Your PvpRac account will not be linked to any Minecraft name. Your coins and cosmetics stay on the account, but you cannot use them (or chat with friends) until you transfer it to a name again.</p>
        </ConfirmDialog>)}
    </div>
  )
}

/** Add a Microsoft (online) or an offline account, laid out like "Create version": two picture cards, then the details. */
function AddAccount({ onClose, onChanged }: { onClose: () => void; onChanged: () => Promise<void> }) {
  const [step, setStep] = useState<'kind' | 'form'>('kind')
  const [tab, setTab] = useState<'msa' | 'offline'>('msa')
  const [code, setCode] = useState<DeviceCodeInfo | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [name, setName] = useState('')
  useEffect(() => window.api.onDeviceCode(setCode), [])
  const cancel = () => { void window.api.accounts.cancelLogin(); setBusy(false); setCode(null) }
  const close = () => { if (busy) cancel(); onClose() }
  const addMicrosoft = async () => {
    setBusy(true); setError(''); setCode(null)
    try { await window.api.accounts.loginMicrosoft(); await onChanged(); toast('Microsoft account added'); onClose() }
    catch (e) { setError(clean(e)) }
    finally { setBusy(false); setCode(null) }
  }
  const addOffline = async () => {
    setError('')
    try { await window.api.accounts.addOffline(name); await onChanged(); toast('Offline account added'); onClose() }
    catch (e) { setError(clean(e)) }
  }
  const online = tab === 'msa'
  return (
    <Modal wide title="Add an account" subtitle={step === 'kind' ? 'How do you want to play?' : online ? 'Online · Microsoft' : 'Offline'} onClose={close}
      footer={<>
        <Btn className="big" onClick={() => { if (step === 'kind') close(); else { if (busy) cancel(); setStep('kind'); setError('') } }}>{step === 'kind' ? 'Cancel' : 'Back'}</Btn>
        <span className="spacer" />
        {step === 'kind' && <Btn v="primary" className="big" onClick={() => setStep('form')}>Next</Btn>}
        {step === 'form' && !online && <Btn v="primary" className="big" onClick={() => void addOffline()}>Add account</Btn>}
      </>}>
      {step === 'kind' ? (
        <div className="kinds acc-kinds" role="tablist">
          <button type="button" role="tab" aria-selected={online} className={`kind ${online ? 'on' : ''}`} onClick={() => setTab('msa')}>
            <div className="kart" style={{ backgroundImage: `url(${modeArt.online})` }} />
            <div className="kbody"><h3>Online <span className="rec">Microsoft</span></h3><p>Sign in with your Microsoft account to play on any server and use your real skin and capes.</p></div>
          </button>
          <button type="button" role="tab" aria-selected={!online} className={`kind ${!online ? 'on' : ''}`} onClick={() => setTab('offline')}>
            <div className="kart" style={{ backgroundImage: `url(${modeArt.offline})` }} />
            <div className="kbody"><h3>Offline</h3><p>Pick any username. Works on servers that don't check accounts, and on singleplayer.</p></div>
          </button>
        </div>
      ) : (
        <>
          <div className="vhero acc-hero" style={{ backgroundImage: `url(${online ? modeArt.online : modeArt.offline})` }}>
            <div className="vhero-t"><b>{online ? 'Online account' : 'Offline account'}</b><small>{online ? 'Sign in with Microsoft' : 'Choose a username'}</small></div>
          </div>
          {online ? (
            code ? (
              <div className="ap-code">
                <p>Open the page below and enter this code.</p>
                <div className="ap-codebox">{code.userCode}</div>
                <div className="ap-row">
                  <button type="button" className="nb ap-btn" onClick={() => window.api.openExternal(code.verificationUri)}>Open {code.verificationUri.replace('https://', '')}</button>
                  <button type="button" className="nb ap-btn" onClick={cancel}>Cancel</button>
                </div>
                <small>Waiting for you to finish signing in…</small>
              </div>
            ) : busy ? (
              <div className="ap-code"><p>Finish signing in inside the Microsoft window that just opened.</p><button type="button" className="nb ap-btn" onClick={cancel}>Cancel</button></div>
            ) : <button type="button" className="nb ap-btn primary ap-wide" onClick={() => void addMicrosoft()}><Plus size={16} aria-hidden="true" /> Sign in with Microsoft</button>
          ) : (
            <div className="ap-offline">
              <input className="ap-input" aria-label="Offline username" placeholder="Username" maxLength={16} value={name} onChange={e => setName(e.target.value)} onKeyDown={e => e.key === 'Enter' && void addOffline()} autoFocus />
              <small>Offline accounts only work on servers that don't verify accounts, and your skin will not load.</small>
            </div>)}
        </>)}
      {error && <p className="ap-error" role="alert">{error}</p>}
    </Modal>
  )
}
