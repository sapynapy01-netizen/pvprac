import { Children, isValidElement, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactElement, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

type Opt = { value: string; label: string; disabled?: boolean }
const text = (n: ReactNode): string => Children.toArray(n).map(c => typeof c === 'string' || typeof c === 'number' ? String(c) : isValidElement(c) ? text((c.props as { children?: ReactNode }).children) : '').join('')
function collect(children: ReactNode, out: Opt[] = []): Opt[] {
  Children.forEach(children, c => {
    if (!isValidElement(c)) return
    const el = c as ReactElement<{ value?: string | number; children?: ReactNode; disabled?: boolean }>
    if (el.type === 'option') { const label = text(el.props.children); out.push({ value: el.props.value !== undefined ? String(el.props.value) : label, label, disabled: el.props.disabled }) }
    else if (el.props.children) collect(el.props.children, out)
  })
  return out
}

/** A modern drop-in replacement for a native select: same props (value, onChange(e.target.value), disabled, className, <option> children),
 *  but a styled, keyboard-accessible menu instead of the system list. */
export function NSelect({ value, onChange, disabled, className = '', children, style, ...rest }: {
  value?: string | number; onChange?: (e: { target: { value: string } }) => void; disabled?: boolean; className?: string; children?: ReactNode; style?: CSSProperties; 'aria-label'?: string
}) {
  const opts = collect(children)
  const cur = opts.find(o => o.value === String(value ?? ''))
  const [open, setOpen] = useState(false)
  const [hi, setHi] = useState(0)
  const [box, setBox] = useState({ left: 0, top: 0, width: 0, up: false, max: 260 })
  const btn = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)

  const place = () => {
    const r = btn.current?.getBoundingClientRect(); if (!r) return
    const below = innerHeight - r.bottom - 10, above = r.top - 10
    const up = below < 180 && above > below
    setBox({ left: r.left, width: r.width, up, top: up ? r.top - 4 : r.bottom + 4, max: Math.max(120, Math.min(280, up ? above : below)) })
  }
  useLayoutEffect(() => { if (open) place() }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open) return
    const close = (e: Event) => { if (!menu.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); setOpen(false); btn.current?.focus() } }
    const resize = () => setOpen(false)
    addEventListener('mousedown', close, true); addEventListener('keydown', key, true); addEventListener('resize', resize)
    return () => { removeEventListener('mousedown', close, true); removeEventListener('keydown', key, true); removeEventListener('resize', resize) }
  }, [open])
  useEffect(() => { if (open) menu.current?.querySelector('[data-hi="true"]')?.scrollIntoView({ block: 'nearest' }) }, [open, hi])

  const pick = (o: Opt) => { if (o.disabled) return; setOpen(false); btn.current?.focus(); if (o.value !== String(value ?? '')) onChange?.({ target: { value: o.value } }) }
  const onKey = (e: React.KeyboardEvent) => {
    if (disabled) return
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setHi(Math.max(0, opts.findIndex(o => o.value === String(value ?? '')))); setOpen(true); return }
    if (!open) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setHi(h => Math.min(opts.length - 1, h + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => Math.max(0, h - 1)) }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (opts[hi]) pick(opts[hi]) }
    else if (e.key === 'Tab') setOpen(false)
  }
  return (
    <>
      <button ref={btn} type="button" role="combobox" aria-expanded={open} aria-haspopup="listbox" aria-label={rest['aria-label']} disabled={disabled}
        className={`nsel ${open ? 'open' : ''} ${className}`} style={style} onClick={() => { if (!disabled) { setHi(Math.max(0, opts.findIndex(o => o.value === String(value ?? '')))); setOpen(o => !o) } }} onKeyDown={onKey}>
        <span className="nsel-v">{cur?.label ?? opts[0]?.label ?? ''}</span>
        <svg className="nsel-c" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 4.5l4 4 4-4" /></svg>
      </button>
      {open && createPortal(
        <div ref={menu} role="listbox" className={`nsel-menu ${box.up ? 'up' : ''}`} style={{ left: box.left, width: box.width, maxHeight: box.max, ...(box.up ? { bottom: innerHeight - box.top } : { top: box.top }) }}>
          {opts.map((o, i) => (
            <div key={o.value + i} role="option" aria-selected={o.value === String(value ?? '')} data-hi={i === hi} aria-disabled={o.disabled}
              className={`nsel-o ${o.value === String(value ?? '') ? 'sel' : ''} ${i === hi ? 'hi' : ''}`} onMouseEnter={() => setHi(i)} onMouseDown={e => e.preventDefault()} onClick={() => pick(o)}>
              <span>{o.label}</span>{o.value === String(value ?? '') && <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 6.5l3 3 5-6" /></svg>}
            </div>))}
        </div>, document.body)}
    </>)
}
