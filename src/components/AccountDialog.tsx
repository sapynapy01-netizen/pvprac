import { useEffect, useState } from 'react'
import { Trash2, X } from 'lucide-react'
import type { DeviceCodeInfo, PublicAccount } from '@shared/types'
import { ghostBtn, inputCls } from './ui'

export function AccountDialog({ accounts, selected, onClose, onChanged }: {
  accounts: PublicAccount[]; selected: string | null; onClose: () => void; onChanged: () => Promise<void>
}) {
  const [tab, setTab] = useState<'msa' | 'offline'>('msa')
  const [code, setCode] = useState<DeviceCodeInfo | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [name, setName] = useState('')

  useEffect(() => window.api.onDeviceCode(setCode), [])

  const signIn = async () => {
    setBusy(true); setError(''); setCode(null)
    try { await window.api.accounts.loginMicrosoft(); await onChanged(); onClose() }
    catch (e) { setError((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')) }
    finally { setBusy(false); setCode(null) }
  }
  const cancel = () => { void window.api.accounts.cancelLogin(); setBusy(false); setCode(null) }
  const addOffline = async () => {
    setError('')
    try { await window.api.accounts.addOffline(name); await onChanged(); onClose() }
    catch (e) { setError((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')) }
  }

  const tabCls = (t: string) => `px-4 py-2 text-sm transition-colors ${tab === t ? 'border-b-2 border-accent text-mist' : 'border-b-2 border-transparent text-mist/50 hover:text-mist'}`

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div role="dialog" aria-label="Accounts" className="w-[460px] rounded-lg border border-reed bg-pond p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold">Accounts</h2>
          <button aria-label="Close" onClick={onClose} className="text-mist/60 hover:text-mist"><X size={18} /></button>
        </div>

        {accounts.length > 0 && (
          <ul className="mb-5 divide-y divide-reed/70 rounded-md border border-reed">
            {accounts.map(a => (
              <li key={a.id} className="flex items-center justify-between px-3 py-2.5">
                <button className="flex-1 text-left" onClick={async () => { await window.api.accounts.select(a.id); await onChanged(); onClose() }}>
                  <span className="text-sm font-medium">{a.name}</span>
                  <span className="ml-2 text-xs text-mist/50">{a.type === 'msa' ? 'Microsoft' : 'Offline'}</span>
                  {a.id === selected && <span className="ml-2 text-xs text-accent">Selected</span>}
                </button>
                <button aria-label={`Remove ${a.name}`} onClick={async () => { await window.api.accounts.remove(a.id); await onChanged() }} className="text-mist/40 hover:text-red-400"><Trash2 size={15} /></button>
              </li>
            ))}
          </ul>
        )}

        <div className="mb-4 flex border-b border-reed">
          <button className={tabCls('msa')} onClick={() => setTab('msa')}>Microsoft</button>
          <button className={tabCls('offline')} onClick={() => setTab('offline')}>Offline</button>
        </div>

        {tab === 'msa' ? (
          code ? (
            <div className="text-center">
              <p className="text-sm text-mist/70">Open the page below and enter this code.</p>
              <div className="my-4 font-display text-4xl font-semibold tracking-[0.25em] text-accent">{code.userCode}</div>
              <div className="flex justify-center gap-2">
                <button className={ghostBtn} onClick={() => window.api.openExternal(code.verificationUri)}>Open {code.verificationUri.replace('https://', '')}</button>
                <button className={ghostBtn} onClick={cancel}>Cancel</button>
              </div>
              <p className="mt-3 text-xs text-mist/45">Waiting for you to finish signing in.</p>
            </div>
          ) : (
            busy ? (
              <div className="text-center">
                <p className="text-sm text-mist/70">Finish signing in inside the Microsoft window that just opened.</p>
                <button className={ghostBtn + ' mt-4'} onClick={cancel}>Cancel</button>
              </div>
            ) : (
              <button onClick={signIn} className="btn-green w-full">Sign in with Microsoft</button>
            )
          )
        ) : (
          <div>
            <div className="flex gap-2">
              <input className={inputCls + ' flex-1'} placeholder="Username" maxLength={16} value={name} onChange={e => setName(e.target.value)} onKeyDown={e => e.key === 'Enter' && addOffline()} />
              <button className="btn-green" onClick={addOffline}>Add</button>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-mist/50">Offline accounts only work on servers that don't verify accounts, and your skin will not load.</p>
          </div>
        )}
        {error && <p role="alert" className="mt-4 text-sm text-red-400">{error}</p>}
      </div>
    </div>
  )
}
