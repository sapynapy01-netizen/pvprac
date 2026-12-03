import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Check, ShieldAlert } from 'lucide-react'
import type { BlockedMod } from '@shared/types'

/** Shown when the launcher switched off a cheat client (or found a suspicious jar) in a profile. One answer: "OK". */
export function CheatNotice({ profile, items, onClose }: { profile: string; items: BlockedMod[]; onClose: () => void }) {
  const ok = useRef<HTMLButtonElement>(null)
  const off = items.filter(i => i.disabled)
  useEffect(() => {
    ok.current?.focus()
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); onClose() } else if (e.key === 'Tab') { e.preventDefault(); ok.current?.focus() } }
    window.addEventListener('keydown', h, true)
    return () => window.removeEventListener('keydown', h, true)
  }, [onClose])
  return createPortal(
    <div className="cfm-overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <section role="alertdialog" aria-modal="true" aria-label="Cheat client found" className="cfm cheatn">
        <span className="cfm-ico" aria-hidden="true"><ShieldAlert size={28} /></span>
        <h2>{off.length > 0 ? 'A cheat client was switched off' : 'A suspicious mod was found'}</h2>
        <div className="cfm-subject"><b>{profile}</b></div>
        <div className="cfm-body">
          <p>{off.length > 0 ? 'PvpRac does not allow cheat clients. These mods were switched off, and the game starts without them. Nothing was deleted.' : 'These mods look like they could be cheats. They were not switched off.'}</p>
          <ul className="cheatn-list">
            {items.map(i => <li key={i.file}><b>{i.title}</b><small>{i.file}</small>
              {i.reasons.slice(0, 3).map(r => <span key={r}>{r}</span>)}</li>)}
          </ul>
        </div>
        <button ref={ok} type="button" className="cfm-btn yes cheatn-ok" onClick={onClose}><span className="cfm-badge"><Check size={22} strokeWidth={3} /></span><span>OK, understood</span></button>
      </section>
    </div>, document.body)
}
