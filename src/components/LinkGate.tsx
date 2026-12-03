import { useState } from 'react'
import { Check, Globe, Lock } from 'lucide-react'
import type { PublicAccount } from '@shared/types'
import { Btn } from './N'
import { allBanners } from '../lib/banners'
import { linkDiscord } from '../lib/identity'
import { toast } from '../lib/toast'

/** A button that links the Discord account signed in to the Discord app on this PC to `account`, and says what happened in a toast. */
export function LinkButton({ account, label = 'Link Discord', className = '' }: { account: PublicAccount | null; label?: string; className?: string }) {
  const [busy, setBusy] = useState(false)
  const go = async () => {
    if (!account) return
    setBusy(true)
    const r = await linkDiscord(account.id)
    setBusy(false)
    toast(r.ok ? `Discord linked: ${r.user.globalName ?? r.user.username}`
      : r.reason === 'taken' ? `That Discord is already linked to the account “${r.by}” on this PC`
        : r.reason === 'closed' ? 'Open the Discord app on this PC, then try again' : 'Sign in to an account first')
  }
  return <Btn v="primary" className={className} disabled={busy || !account} onClick={() => void go()}><Globe size={16} /> {busy ? 'Looking…' : label}</Btn>
}

/** What the player sees on a page that needs coins or cosmetics while signed in with an offline account that has no Discord linked. */
export function LinkGate({ account, what = 'coins and cosmetics' }: { account: PublicAccount | null; what?: string }) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const link = async () => {
    if (!account) return
    setBusy(true); setMsg('')
    const r = await linkDiscord(account.id)
    setBusy(false)
    if (r.ok) toast(`Discord linked: ${r.user.globalName ?? r.user.username}`)
    else setMsg(r.reason === 'taken'
      ? `That Discord account is already linked to the account “${r.by}” on this PC. Sign in with that account, or unlink it there first.`
      : r.reason === 'closed'
        ? 'Discord is not running. Open the Discord app on this PC, sign in, then press Link Discord again.'
        : 'Sign in to an account first.')
  }
  if (!account) {
    return (
      <section className="lgate" aria-label="Sign in">
        <div className="lg-art" style={{ backgroundImage: `url(${allBanners[2] ?? ''})` }} aria-hidden="true" />
        <div className="lg-body">
          <span className="lg-ico"><Lock size={26} /></span>
          <h2>Sign in to use {what}</h2>
          <p>Your {what} belong to your account. Add a Microsoft or offline account from the account menu at the top right.</p>
        </div>
      </section>)
  }
  return (
    <section className="lgate" aria-label="Link Discord">
      <div className="lg-art" style={{ backgroundImage: `url(${allBanners[2] ?? ''})` }} aria-hidden="true" />
      <div className="lg-body">
        <span className="lg-ico"><Lock size={26} /></span>
        <h2>Link Discord to unlock {what}</h2>
        <p>Offline accounts keep their {what} on a linked Discord account. That keeps them yours: nobody else who signs in on this PC with an offline account can use them.</p>
        <ul>
          <li><Check size={15} />Your coins, items and quest progress are saved to your Discord account</li>
          <li><Check size={15} />Everything is saved by your Discord id; another account on this PC starts empty until it links its own</li>
          <li><Check size={15} />Microsoft accounts do not need this, but can link Discord to save by it too</li>
        </ul>
        <div className="lg-act">
          <Btn v="primary" className="big" disabled={busy} onClick={() => void link()}><Globe size={17} /> {busy ? 'Looking for Discord…' : 'Link Discord'}</Btn>
        </div>
        {msg && <p className="lg-err" role="alert">{msg}</p>}
        <small>PvpRac reads which account is signed in to the Discord app on this PC. No password and no login window are used, and nothing leaves this PC until PvpRac servers launch.</small>
      </div>
    </section>
  )
}
