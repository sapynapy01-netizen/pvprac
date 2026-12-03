import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Check, X } from 'lucide-react'

/** "Are you sure?" for actions that take something away. Red cross = keep things as they are, green tick = go ahead.
 *  Escape and a click outside also say no, and the cross has the focus first, so Enter alone never confirms by accident. */
export function ConfirmDialog({ title, icon, subject, children, confirmLabel, cancelLabel, busy, onConfirm, onCancel }: {
  title: ReactNode; icon: ReactNode; subject?: ReactNode; children: ReactNode
  confirmLabel: string; cancelLabel: string; busy?: boolean; onConfirm: () => void; onCancel: () => void
}) {
  const id = useId()
  const noRef = useRef<HTMLButtonElement>(null)
  const yesRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    noRef.current?.focus()
    // Capture phase: this dialog can sit on top of another one, and Escape must only close the top one.
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); onCancel() }
      else if (e.key === 'Tab') {   // keep the focus inside the dialog: it moves between the two answers only
        e.preventDefault()
        const a = document.activeElement
        ;(a === noRef.current ? yesRef.current : noRef.current)?.focus()
      }
    }
    window.addEventListener('keydown', h, true)
    return () => window.removeEventListener('keydown', h, true)
  }, [onCancel])
  return createPortal(
    <div className="cfm-overlay" onMouseDown={e => { if (e.target === e.currentTarget) onCancel() }}>
      <section role="alertdialog" aria-modal="true" aria-labelledby={`${id}-t`} aria-describedby={`${id}-d`} className="cfm">
        <span className="cfm-ico" aria-hidden="true">{icon}</span>
        <h2 id={`${id}-t`}>{title}</h2>
        {subject && <div className="cfm-subject">{subject}</div>}
        <div id={`${id}-d`} className="cfm-body">{children}</div>
        <div className="cfm-actions">
          <button ref={noRef} type="button" className="cfm-btn no" onClick={onCancel} disabled={busy}>
            <span className="cfm-badge"><X size={22} strokeWidth={3} /></span><span>{cancelLabel}</span>
          </button>
          <button ref={yesRef} type="button" className="cfm-btn yes" onClick={onConfirm} disabled={busy}>
            <span className="cfm-badge"><Check size={22} strokeWidth={3} /></span><span>{confirmLabel}</span>
          </button>
        </div>
      </section>
    </div>, document.body)
}
