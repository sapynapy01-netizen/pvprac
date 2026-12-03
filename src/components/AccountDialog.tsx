import { Icon } from './Icon'
import { useEffect, useState } from 'react'
import { Trash2 } from 'lucide-react'
import type { DeviceCodeInfo, PublicAccount } from '@shared/types'
import { Modal } from './N'
import { ConfirmDialog } from './ConfirmDialog'
import { Head } from './Head'
import { useSkin } from '../pages/Home'

/** One account's head, from its own skin (Steve until the skin arrives). */
function AccHead({ a }: { a: PublicAccount }) { const sk = useSkin(a); return <Head skinUrl={sk?.dataUrl} size={28} /> }

export function AccountDialog({ accounts, selected, onClose, onChanged }: {
  accounts: PublicAccount[]; selected: string | null; onClose: () => void; onChanged: () => Promise<void>
}) {
  const [tab, setTab] = useState<'msa' | 'offline'>('msa')
  const [code, setCode] = useState<DeviceCodeInfo | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [name, setName] = useState('')
  const [removing, setRemoving] = useState<PublicAccount | null>(null)
  const [removeBusy, setRemoveBusy] = useState(false)

  const clean = (e: unknown) => (e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
  useEffect(() => window.api.onDeviceCode(setCode), [])

  const signIn = async () => {
    setBusy(true); setError(''); setCode(null)
    try { await window.api.accounts.loginMicrosoft(); await onChanged(); onClose() }
    catch (e) { setError(clean(e)) }
    finally { setBusy(false); setCode(null) }
  }
  const cancel = () => { void window.api.accounts.cancelLogin(); setBusy(false); setCode(null) }
  const doRemove = async () => {
    if (!removing) return
    setRemoveBusy(true)
    try { await window.api.accounts.remove(removing.id); await onChanged() } catch (e) { setError(clean(e)) }
    setRemoveBusy(false); setRemoving(null)
  }
  const addOffline = async () => {
    setError('')
    try { await window.api.accounts.addOffline(name); await onChanged(); onClose() }
    catch (e) { setError(clean(e)) }
  }

  return (
    <Modal title="Accounts" subtitle="Choose who you play as." onClose={onClose}>
      {accounts.length > 0 && (
        <div className="list" style={{ marginBottom: 14 }}>
          {accounts.map(a => (
            <div key={a.id} className="listrow" style={{ minHeight: 48 }}>
              <button className="nb ghost spacer" style={{ justifyContent: 'flex-start', textAlign: 'left' }} onClick={async () => { await window.api.accounts.select(a.id); await onChanged(); onClose() }}>
                <span className="nflex"><AccHead a={a} /><b>{a.name}</b><small>{a.type === 'msa' ? 'Microsoft' : 'Offline'}</small>{a.id === selected && <span className="tag red"><span className="dot" />Selected</span>}</span>
              </button>
              <button aria-label={`Remove ${a.name}`} className="nb ghost" onClick={() => setRemoving(a)}><Trash2 size={15} /></button>
            </div>))}
        </div>)}
      <div className="tabs acct-tabs" style={{ marginBottom: 12 }}>
        <button className={`tab ${tab === 'msa' ? 'on' : ''}`} onClick={() => setTab('msa')}>Microsoft</button>
        <button className={`tab ${tab === 'offline' ? 'on' : ''}`} onClick={() => setTab('offline')}>Offline</button>
      </div>
      {tab === 'msa' ? (
        code ? (
          <div className="panel" style={{ textAlign: 'center' }}>
            <p className="muted">Open the page below and enter this code.</p>
            <div style={{ fontSize: 30, fontWeight: 650, letterSpacing: '.25em', color: 'var(--red)', margin: '12px 0' }}>{code.userCode}</div>
            <div className="nflex" style={{ justifyContent: 'center' }}>
              <button className="nb" onClick={() => window.api.openExternal(code.verificationUri)}>Open {code.verificationUri.replace('https://', '')}</button>
              <button className="nb" onClick={cancel}>Cancel</button>
            </div>
            <p className="muted" style={{ marginTop: 10 }}>Waiting for you to finish signing in…</p>
          </div>
        ) : busy ? (
          <div className="panel" style={{ textAlign: 'center' }}>
            <p className="muted">Finish signing in inside the Microsoft window that just opened.</p>
            <button className="nb" style={{ marginTop: 12 }} onClick={cancel}>Cancel</button>
          </div>
        ) : <button onClick={signIn} className="nb primary" style={{ width: '100%' }}>Sign in with Microsoft</button>
      ) : (
        <div>
          <div className="nflex">
            <input className="spacer" placeholder="Username" maxLength={16} value={name} onChange={e => setName(e.target.value)} onKeyDown={e => e.key === 'Enter' && addOffline()} />
            <button className="nb primary" onClick={addOffline}>Add</button>
          </div>
          <p className="muted" style={{ marginTop: 10 }}>Offline accounts only work on servers that don't verify accounts, and your skin will not load.</p>
        </div>)}
      {error && <p role="alert" style={{ color: '#ff8fa0', marginTop: 12 }}>{error}</p>}
      {removing && (
        <ConfirmDialog title="Are you sure you want to remove this account?" icon={<Trash2 size={26} />} confirmLabel="Yes, remove" cancelLabel="No, keep it" busy={removeBusy}
          onCancel={() => setRemoving(null)} onConfirm={() => void doRemove()}
          subject={<><AccHead a={removing} /><b>{removing.name}</b><small>{removing.type === 'msa' ? 'Microsoft' : 'Offline'}</small></>}>
          <p>{removing.name} will be taken out of the launcher on this PC.{removing.type === 'msa' ? ' You can sign in with it again at any time.' : ''} Its coins and cosmetics are not deleted: they stay saved under {removing.type === 'msa' ? 'this account or its linked Discord id' : 'its linked Discord id'}.</p>
        </ConfirmDialog>)}
    </Modal>
  )
}
