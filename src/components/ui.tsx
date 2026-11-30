import { useState, type ReactNode, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { Info } from 'lucide-react'

/** Small info icon; hovering it shows a short description of the setting. */
export function InfoTip({ text }: { text: string }) {
  const [pos, setPos] = useState<CSSProperties | null>(null)
  const show = (el: HTMLElement) => {
    const r = el.getBoundingClientRect()
    const top = r.bottom + 9 + 86 < window.innerHeight ? r.bottom + 9 : Math.max(8, r.top - 94)
    setPos({ position: 'fixed', left: Math.min(Math.max(12, r.left + r.width / 2), window.innerWidth - 132), top, transform: 'translateX(-50%)' })
  }
  return <>
    <span className="tip ml-1.5" tabIndex={0} aria-label={text} onMouseEnter={e => show(e.currentTarget)} onMouseLeave={() => setPos(null)} onFocus={e => show(e.currentTarget)} onBlur={() => setPos(null)}>
      <Info size={14} className="cursor-help text-mist/55 hover:text-white" />
    </span>
    {pos && createPortal(<span role="tooltip" className="tip-box tip-portal" style={pos}>{text}</span>, document.body)}
  </>
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
      className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors ${on ? 'border-accent bg-accent' : 'border-line bg-black/40'}`}>
      <span className={`absolute top-[2px] h-[18px] w-[18px] rounded-full shadow transition-all ${on ? 'left-[22px] bg-accent-ink/90' : 'left-[2px] bg-mist/70'}`} />
    </button>
  )
}

/** A settings row: label and help on the left, control on the right, hairline between rows. */
export function Row({ title, help, children }: { title: string; help?: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-8 border-b border-reed/70 py-5 last:border-0">
      <div className="max-w-md">
        <div className="font-medium">{title}</div>
        {help && <p className="mt-1 text-sm leading-relaxed text-mist/55">{help}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

export const inputCls = 'border-2 border-line bg-black/30 px-3 py-2 text-sm text-mist placeholder:text-mist/30 focus:border-accent focus:outline-none'
export const ghostBtn = 'border-2 border-line bg-black/20 px-3 py-2 text-sm font-semibold text-mist/90 transition-colors hover:border-accent/60 hover:text-mist'
