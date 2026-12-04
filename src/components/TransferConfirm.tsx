import { useState, type ReactNode } from 'react'
import { ArrowRightLeft } from 'lucide-react'
import type { PublicAccount } from '@shared/types'
import { ConfirmDialog } from './ConfirmDialog'
import { Head } from './Head'
import { toast } from '../lib/toast'
import { transferTo } from '../lib/identity'
import { useSkin } from '../pages/Home'

function Face({ a }: { a: PublicAccount }) { const sk = useSkin(a); return <Head skinUrl={sk?.dataUrl} size={28} /> }

/** "Transfer to this IGN" always asks first: the PvpRac account (with its coins and items) moves to another Minecraft name. */
export function useTransfer(): { ask: (a: PublicAccount) => void; dialog: ReactNode } {
  const [target, setTarget] = useState<PublicAccount | null>(null)
  const dialog = target ? (
    <ConfirmDialog title="Move your PvpRac account to this name?" icon={<ArrowRightLeft size={26} />} confirmLabel="Yes, transfer" cancelLabel="No, stay"
      onCancel={() => setTarget(null)}
      onConfirm={() => { const r = transferTo(target.id); toast(r === 'ok' ? `Your PvpRac account now belongs to ${target.name}` : 'Could not transfer: another PvpRac account owns this name'); setTarget(null) }}
      subject={<><Face a={target} /><b>{target.name}</b><small>{target.type === 'msa' ? 'Microsoft' : 'Offline'}</small></>}>
      <p>Your coins, cosmetics and quest progress move to {target.name} with the account. The name you used before is no longer linked, and your friends will see the new name.</p>
    </ConfirmDialog>) : null
  return { ask: setTarget, dialog }
}
