import { useState } from 'react'
import { Modal } from './N'
import { toast } from '../lib/toast'
import { LogOut } from 'lucide-react'
import { beginSignIn, cancelSignIn, signOut, usePvUser, type Provider } from '../lib/pvauth'
import { linkedIgn, takenByOther, useIdentity } from '../lib/identity'
import { ConfirmDialog } from './ConfirmDialog'
import { useTransfer } from './TransferConfirm'
import type { PublicAccount } from '@shared/types'
import { copyText } from '../lib/clip'
import { Logo } from './Icon'
import { allBanners } from '../lib/banners'
import { accountBanner } from '../lib/accbanner'
import { Head } from './Head'
import { useSkin } from '../pages/Home'

const PROVIDERS = [
  { id: 'google', name: 'Google', d: 'M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z' },
  { id: 'discord', name: 'Discord', d: 'M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z' }
]

function RowHead({ a }: { a: PublicAccount }) { const sk = useSkin(a); return <Head skinUrl={sk?.dataUrl} size={40} /> }
const LABEL: Record<string, string> = { google: 'Google', discord: 'Discord' }

/** Create a PvpRac account / sign in with Google or Discord (through the system browser). When signed in it is the account window: who you are, the linked Minecraft name and "Transfer to this IGN" (both it and Sign out ask first). */
export function PvpracSignIn({ accounts, onClose }: { accounts: PublicAccount[]; onClose: () => void }) {
  const user = usePvUser()
  useIdentity()   // re-render when the link between this PvpRac account and a Minecraft name changes
  const { ask, dialog } = useTransfer()
  const [leaving, setLeaving] = useState(false)
  const [mode, setMode] = useState<'create' | 'signin'>('create')
  const [busy, setBusy] = useState<string>('')
  const [link, setLink] = useState('')
  const [note, setNote] = useState('')
  const create = mode === 'create'
  const close = () => { if (busy) cancelSignIn(); onClose() }
  const pick = async (id: Provider, name: string) => {
    setBusy(id); setNote(''); setLink('')
    try { const r = await beginSignIn(id); setLink(r.url); const u = await r.done; toast(`Signed in as ${u.name}`) }
    catch (e) { const m = (e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''); if (!/cancelled/i.test(m)) setNote(`${name}: ${m}`) }
    finally { setBusy(''); setLink('') }
  }
  const copyLink = async () => toast(await copyText(link) ? 'Sign-in link copied. Paste it into your browser.' : 'Could not copy the link')
  const reopen = () => { if (link) void window.api.openExternal(link) }
  const linked = user ? linkedIgn() : null
  if (user) return (
    <Modal wide title="Your PvpRac account" subtitle="You are signed in." onClose={close}>
      <div className="signin si-wide">
        <div className="si-hero" style={{ backgroundImage: `url(${accountBanner()})` }}><span className="si-slant" aria-hidden="true" /><div className="si-me"><span className="si-av" aria-hidden="true">{user.name.slice(0, 1).toUpperCase()}</span><span><b>{user.name}</b><small>{user.email || 'No email shared'} · {LABEL[user.provider] ?? user.provider}</small></span></div></div>
        <div className="si-igns" aria-label="Minecraft names">
          <p className="si-h">Linked Minecraft name</p>
          <p className="si-sub">A PvpRac account works on one Minecraft name at a time. Your coins and cosmetics are on the account. To use it on another name, press Transfer.</p>
          {accounts.length === 0 && <small className="si-fine">Add a Minecraft account from the Accounts page first.</small>}
          {accounts.map(a => {
            const mine = linked?.id === a.id; const other = !mine ? takenByOther(a.id) : null
            return (
              <div key={a.id} className={`si-ign${mine ? ' on' : ''}`}>
                <RowHead a={a} /><span className="si-ignt"><b>{a.name}</b><small>{a.type === 'msa' ? 'Microsoft' : 'Offline'}{mine ? ' · linked to your PvpRac account' : other ? ` · belongs to PvpRac account “${other}”` : ''}</small></span>
                {mine ? <span className="tag si-tag"><span className="dot" />Linked</span>
                  : <button type="button" className="nb si-tr" disabled={!!other} title={other ? 'Another PvpRac account owns this name' : 'Move your PvpRac account to this name'} onClick={() => ask(a)}>Transfer to this IGN</button>}
              </div>)
          })}
        </div>
        <button type="button" className="nb si-btn" onClick={() => setLeaving(true)}><LogOut size={16} aria-hidden="true" /> Sign out</button>
      </div>
      {dialog}
      {leaving && (
        <ConfirmDialog title="Are you sure you want to sign out?" icon={<LogOut size={26} />} confirmLabel="Yes, sign out" cancelLabel="No, stay signed in"
          onCancel={() => setLeaving(false)} onConfirm={() => { signOut(); toast('Signed out of PvpRac'); setLeaving(false); onClose() }}
          subject={<><span className="si-av sm" aria-hidden="true">{user.name.slice(0, 1).toUpperCase()}</span><b>{user.name}</b><small>{LABEL[user.provider] ?? user.provider}</small></>}>
          <p>Friends and chat stop until you sign in again. Your coins, cosmetics and friends stay saved on your account.</p>
        </ConfirmDialog>)}
    </Modal>)
  return (
    <Modal wide title={create ? 'Create your account' : 'Welcome back'} subtitle={create ? 'One PvpRac account for friends, chat and your Store items.' : 'Sign in to your PvpRac account.'} onClose={close}>
      <div className="signin si-wide">
        <Logo className="si-logo" />
        <div className="si-list si-cards">
          {PROVIDERS.map((p, i) => (
            <button key={p.id} type="button" className="nb si-btn si-card" style={{ backgroundImage: `url(${allBanners[i === 0 ? 11 : 4] ?? ''})` }} disabled={!!busy} onClick={() => void pick(p.id as Provider, p.name)}>
              <span className="si-shade" aria-hidden="true" /><svg viewBox="0 0 24 24" aria-hidden="true" className="si-ico"><path d={p.d} fill="currentColor" /></svg>
              <span>{busy === p.id ? `Finish signing in with ${p.name} in your browser…` : `Continue with ${p.name}`}</span>
            </button>))}
        </div>
        {busy && (
          <div className="si-wait">
            <small>Closed the tab by accident? Copy the link, paste it into any browser and carry on.</small>
            <div className="si-waitbtns">
              <button type="button" className="nb" disabled={!link} onClick={() => void copyLink()}>Copy link</button>
              <button type="button" className="nb" disabled={!link} onClick={reopen}>Open again</button>
              <button type="button" className="nb" onClick={() => { cancelSignIn(); setBusy(''); setLink('') }}>Cancel</button>
            </div>
          </div>)}
        {note && <p className="si-note" role="alert">{note}</p>}
        <p className="si-switch">{create ? 'Already have an account?' : 'New to PvpRac?'} <button type="button" className="si-link" onClick={() => { setMode(create ? 'signin' : 'create'); setNote('') }}>{create ? 'Sign in' : 'Create an account'}</button></p>
        <small className="si-fine">Sign-in opens in your browser. Your Minecraft account stays separate and is chosen from the account button.</small>
      </div>
    </Modal>)
}
