import { useEffect, useState } from 'react'
import { Check, LogOut, Plus, Trash2, UserRound, UserPlus, ArrowRightLeft } from 'lucide-react'
import type { DeviceCodeInfo, PublicAccount } from '@shared/types'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { Head } from '../components/Head'
import { toast } from '../lib/toast'
import { signOut, usePvUser } from '../lib/pvauth'
import { linkedIgn, takenByOther, transferTo, useIdentity } from '../lib/identity'
import { useSkin } from './Home'

/** One account's head, from its own skin (Steve until the skin arrives). */
function AccHead({ a, size = 44 }: { a: PublicAccount; size?: number }) { const sk = useSkin(a); return <Head skinUrl={sk?.dataUrl} size={size} /> }
const kind = (a: PublicAccount) => (a.type === 'msa' ? 'Microsoft' : 'Offline')
const PROVIDER: Record<string, string> = { google: 'Google', discord: 'Discord' }
const clean = (e: unknown) => (e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')

/** Accounts: your PvpRac account (friends, chat, coins, cosmetics) and the Minecraft accounts you play with. */
export function Accounts({ accounts, selected, onChanged, onSignIn }: { accounts: PublicAccount[]; selected: string | null; onChanged: () => Promise<void>; onSignIn: () => void }) {
  const pv = usePvUser()
  useIdentity()   // re-render when the link between the PvpRac account and a Minecraft name changes
  const linked = pv ? linkedIgn() : null
  const [tab, setTab] = useState<'msa' | 'offline'>('msa')
  const [code, setCode] = useState<DeviceCodeInfo | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [name, setName] = useState('')
  const [removing, setRemoving] = useState<PublicAccount | null>(null)
  const [removeBusy, setRemoveBusy] = useState(false)
  const [leaving, setLeaving] = useState(false)
  useEffect(() => window.api.onDeviceCode(setCode), [])

  const addMicrosoft = async () => {
    setBusy(true); setError(''); setCode(null)
    try { await window.api.accounts.loginMicrosoft(); await onChanged(); toast('Microsoft account added') }
    catch (e) { setError(clean(e)) }
    finally { setBusy(false); setCode(null) }
  }
  const cancel = () => { void window.api.accounts.cancelLogin(); setBusy(false); setCode(null) }
  const addOffline = async () => {
    setError('')
    try { await window.api.accounts.addOffline(name); await onChanged(); setName(''); toast('Offline account added') }
    catch (e) { setError(clean(e)) }
  }
  const use = async (a: PublicAccount) => { await window.api.accounts.select(a.id); await onChanged(); toast(`Playing as ${a.name}`) }
  const doRemove = async () => {
    if (!removing) return
    setRemoveBusy(true)
    try { await window.api.accounts.remove(removing.id); await onChanged(); toast(`${removing.name} removed`) } catch (e) { setError(clean(e)) }
    setRemoveBusy(false); setRemoving(null)
  }

  return (
    <div className="page ap">
      <div className="ap-head"><h1 className="wtitle">Accounts</h1><p>Your PvpRac account and the Minecraft accounts you play with.</p></div>

      <section className="ap-card" aria-label="PvpRac account">
        <header><h2>PvpRac account</h2><small>Friends, chat, coins and cosmetics</small></header>
        {pv ? (
          <div className="ap-me">
            <span className="ap-av" aria-hidden="true">{pv.name.slice(0, 1).toUpperCase()}</span>
            <span className="ap-who"><b>{pv.name}</b><small>{pv.email || 'No email shared'} · {PROVIDER[pv.provider] ?? pv.provider}</small></span>
            <button type="button" className="nb ap-btn" onClick={() => setLeaving(true)}><LogOut size={16} aria-hidden="true" /> Sign out</button>
          </div>
        ) : (
          <div className="ap-me">
            <span className="ap-av" aria-hidden="true"><UserRound size={22} /></span>
            <span className="ap-who"><b>You are not signed in</b><small>Create an account with Google or Discord to add friends, chat and keep your coins safe.</small></span>
            <button type="button" className="nb ap-btn primary" onClick={onSignIn}><UserPlus size={16} aria-hidden="true" /> Sign in or create</button>
          </div>)}
        {pv && <p className="ap-note">A PvpRac account works on one Minecraft name at a time. Your coins and cosmetics are on the account. To use it on another name, press <b>Transfer to this IGN</b> below.</p>}
      </section>

      <section className="ap-card" aria-label="Minecraft accounts">
        <header><h2>Minecraft accounts</h2><small>{accounts.length === 0 ? 'None yet' : `${accounts.length} on this PC`}</small></header>
        {accounts.length === 0 && <p className="ap-empty">Add a Microsoft or offline account below to start playing.</p>}
        <div className="ap-list">
          {accounts.map(a => {
            const isSel = a.id === selected; const mine = linked?.id === a.id; const other = pv && !mine ? takenByOther(a.id) : null
            return (
              <article key={a.id} className={`ap-acc${isSel ? ' sel' : ''}`}>
                <AccHead a={a} />
                <span className="ap-who">
                  <b>{a.name}</b>
                  <small>{kind(a)}{other ? ` · belongs to PvpRac account “${other}”` : ''}</small>
                  <span className="ap-tags">{isSel && <span className="tag"><span className="dot" />Playing</span>}{mine && <span className="tag"><span className="dot" />Linked to PvpRac</span>}</span>
                </span>
                <span className="ap-acts">
                  {!isSel && <button type="button" className="nb ap-btn" onClick={() => void use(a)}><Check size={16} aria-hidden="true" /> Use this account</button>}
                  {pv && !mine && <button type="button" className="nb ap-btn" disabled={!!other} title={other ? 'Another PvpRac account owns this name' : 'Move your PvpRac account to this name'}
                    onClick={() => toast(transferTo(a.id) === 'ok' ? `Your PvpRac account now belongs to ${a.name}` : 'Could not transfer this name')}><ArrowRightLeft size={16} aria-hidden="true" /> Transfer to this IGN</button>}
                  <button type="button" className="nb ap-btn ap-rm" aria-label={`Remove ${a.name}`} onClick={() => setRemoving(a)}><Trash2 size={16} aria-hidden="true" /> Remove</button>
                </span>
              </article>)
          })}
        </div>
      </section>

      <section className="ap-card" aria-label="Add a Minecraft account">
        <header><h2>Add an account</h2><small>Microsoft for online servers, offline for the rest</small></header>
        <div className="tabs acct-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'msa'} className={`tab ${tab === 'msa' ? 'on' : ''}`} onClick={() => setTab('msa')}>Microsoft</button>
          <button type="button" role="tab" aria-selected={tab === 'offline'} className={`tab ${tab === 'offline' ? 'on' : ''}`} onClick={() => setTab('offline')}>Offline</button>
        </div>
        {tab === 'msa' ? (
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
            <div className="ap-row">
              <input className="ap-input" aria-label="Offline username" placeholder="Username" maxLength={16} value={name} onChange={e => setName(e.target.value)} onKeyDown={e => e.key === 'Enter' && void addOffline()} />
              <button type="button" className="nb ap-btn primary" onClick={() => void addOffline()}><Plus size={16} aria-hidden="true" /> Add</button>
            </div>
            <small>Offline accounts only work on servers that don't verify accounts, and your skin will not load.</small>
          </div>)}
        {error && <p className="ap-error" role="alert">{error}</p>}
      </section>

      {removing && (
        <ConfirmDialog title="Are you sure you want to remove this account?" icon={<Trash2 size={26} />} confirmLabel="Yes, remove" cancelLabel="No, keep it" busy={removeBusy}
          onCancel={() => setRemoving(null)} onConfirm={() => void doRemove()}
          subject={<><AccHead a={removing} size={28} /><b>{removing.name}</b><small>{kind(removing)}</small></>}>
          <p>{removing.name} will be taken out of the launcher on this PC.{removing.type === 'msa' ? ' You can sign in with it again at any time.' : ''} Coins and cosmetics are not deleted: they stay saved on your PvpRac account.</p>
        </ConfirmDialog>)}
      {leaving && pv && (
        <ConfirmDialog title="Are you sure you want to sign out?" icon={<LogOut size={26} />} confirmLabel="Yes, sign out" cancelLabel="No, stay signed in"
          onCancel={() => setLeaving(false)} onConfirm={() => { signOut(); setLeaving(false); toast('Signed out of PvpRac') }}
          subject={<><span className="ap-av sm" aria-hidden="true">{pv.name.slice(0, 1).toUpperCase()}</span><b>{pv.name}</b><small>{PROVIDER[pv.provider] ?? pv.provider}</small></>}>
          <p>Friends and chat stop until you sign in again. Your coins, cosmetics and friends are kept on your account.</p>
        </ConfirmDialog>)}
    </div>
  )
}
