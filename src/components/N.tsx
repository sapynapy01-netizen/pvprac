import { useEffect } from 'react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'

type Variant = '' | 'primary' | 'ghost' | 'on'
/** The design's button: default, primary (red), ghost, or "on" (selected). */
export function Btn({ v = '', className = '', children, ...rest }: { v?: Variant; children?: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...rest} className={`nb ${v} ${className}`.trim()}>{children}</button>
}

export function Tabs<T extends string>({ items, active, onChange }: { items: readonly T[]; active: T; onChange: (v: T) => void }) {
  return <div className="tabs">{items.map(x => <button key={x} type="button" className={`nb tab ${x === active ? 'on' : ''}`} onClick={() => onChange(x)}>{x}</button>)}</div>
}

export function PageHead({ title, desc, children }: { title: ReactNode; desc?: ReactNode; children?: ReactNode }) {
  return (
    <div className="head spread">
      <div><h1>{title}</h1>{desc && <p className="muted">{desc}</p>}</div>
      <div className="nflex nwrap">{children}</div>
    </div>)
}

/** A settings-style row: title and help on the left, control on the right. */
export function Field({ title, desc, children }: { title: ReactNode; desc?: ReactNode; children?: ReactNode }) {
  return <div className="field"><div><h3>{title}</h3>{desc && <small>{desc}</small>}</div>{children}</div>
}

export function Tag({ children, red }: { children: ReactNode; red?: boolean }) { return <span className={`tag ${red ? 'red' : ''}`}>{children}</span> }

/** The design's dialog: dark overlay, titled card, buttons in the footer. */
export function Modal({ title, onClose, children, footer, wide }: { title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }; addEventListener('keydown', h); return () => removeEventListener('keydown', h) }, [onClose])
  return (
    <div className="overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <section role="dialog" aria-modal="true" className="modal" style={wide ? { width: 'min(720px,96vw)' } : undefined}>
        <div className="spread" style={{ marginBottom: 15 }}><h2>{title}</h2><Btn v="ghost" aria-label="Close" onClick={onClose}>✕</Btn></div>
        {children}
        {footer && <footer>{footer}</footer>}
      </section>
    </div>)
}
