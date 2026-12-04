import { ArrowRightLeft, Check, Lock, UserPlus } from 'lucide-react'
import type { PublicAccount } from '@shared/types'
import { Btn } from './N'
import { allBanners } from '../lib/banners'
import { useIdentity } from '../lib/identity'
import { useTransfer } from './TransferConfirm'
import { openSignInDialog, signOut } from '../lib/pvauth'
import { ConfirmDialog } from './ConfirmDialog'
import { toast } from '../lib/toast'
import { useState } from 'react'

/** What the player sees on a page that needs coins or cosmetics when this Minecraft account cannot use them yet:
 *  not signed in to PvpRac, the PvpRac account is linked to another IGN (offer the transfer), or the IGN belongs to another PvpRac account. */
export function AccountGate({ account, what = 'coins and cosmetics' }: { account: PublicAccount | null; what?: string }) {
  const idn = useIdentity()
  const { ask, dialog } = useTransfer()
  const [switching, setSwitching] = useState(false)
  const art = <div className="lg-art" style={{ backgroundImage: `url(${allBanners[2] ?? ''})` }} aria-hidden="true" />
  if (!account) {
    return (
      <section className="lgate" aria-label="Add a Minecraft account">
        {art}
        <div className="lg-body">
          <span className="lg-ico"><Lock size={26} /></span>
          <h2>Add a Minecraft account first</h2>
          <p>Your {what} belong to your PvpRac account, which is linked to one Minecraft name. Add a Microsoft or offline account from the account menu at the top right.</p>
        </div>
      </section>)
  }
  if (idn.why === 'other-ign' || idn.why === 'unlinked') {
    return (
      <section className="lgate" aria-label="Transfer your PvpRac account">
        {art}
        <div className="lg-body">
          <span className="lg-ico"><ArrowRightLeft size={26} /></span>
          <h2>{idn.why === 'unlinked' ? 'Your PvpRac account is not linked to a Minecraft name' : `Your PvpRac account is linked to ${idn.boundName}`}</h2>
          <p>A PvpRac account works on one Minecraft name at a time. To use your {what} on <b>{account.name}</b>, transfer the account to this name. Your coins and items move with it.</p>
          <div className="lg-act">
            <Btn v="primary" className="big" onClick={() => ask(account)}><ArrowRightLeft size={17} /> Transfer to this IGN</Btn>
          </div>
        </div>
        {dialog}
      </section>)
  }
  if (idn.why === 'taken') {
    return (
      <section className="lgate" aria-label="Name already used">
        {art}
        <div className="lg-body">
          <span className="lg-ico"><Lock size={26} /></span>
          <h2>{account.name} belongs to another PvpRac account</h2>
          <p>On this PC, {account.name} is already linked to the PvpRac account “{idn.takenBy}”. Create another PvpRac account to save your coins and items on this name, or choose another Minecraft account.</p>
          <div className="lg-act"><Btn v="primary" className="big" onClick={() => setSwitching(true)}><UserPlus size={17} /> Use another PvpRac account</Btn></div>
          {switching && <ConfirmDialog title="Switch to another PvpRac account?" icon={<UserPlus size={26} />} confirmLabel="Yes, switch" cancelLabel="No, stay" onCancel={() => setSwitching(false)} onConfirm={() => { setSwitching(false); signOut(); toast('Signed out. Create or sign in to another PvpRac account'); openSignInDialog() }}><p>You will be signed out of “{idn.takenBy}”. Its coins and items stay saved on that account.</p></ConfirmDialog>}
        </div>
      </section>)
  }
  return (
    <section className="lgate" aria-label="Sign in to PvpRac">
      {art}
      <div className="lg-body">
        <span className="lg-ico"><Lock size={26} /></span>
        <h2>Sign in to use {what}</h2>
        <p>Your {what} are saved on your PvpRac account, not on a Minecraft name. Create a free account or sign in with Google or Discord.</p>
        <ul>
          <li><Check size={15} />One PvpRac account works on one Minecraft name; you can transfer it to another name any time</li>
          <li><Check size={15} />Your coins, items and quest progress follow the account</li>
          <li><Check size={15} />Anything you already had on this name moves to your account the first time you sign in</li>
        </ul>
        <div className="lg-act">
          <Btn v="primary" className="big" onClick={openSignInDialog}><UserPlus size={17} /> Create account / Sign in</Btn>
        </div>
      </div>
    </section>)
}
