import { useEffect, useRef, useState } from 'react'

type Tip = { text: string; x: number; y: number; side: 'top' | 'right' | 'bottom' }

/** One big gray-block tooltip for every button. Reads data-tip, then title, then aria-label. */
export function BigTip() {
  const [tip, setTip] = useState<Tip | null>(null)
  const hushed = useRef<Element | null>(null)   // the button that was just pressed: no label until the pointer leaves it and comes back
  useEffect(() => {
    const over = (e: MouseEvent) => {
      const el = (e.target as HTMLElement | null)?.closest?.('button, [data-tip]') as HTMLElement | null
      if (hushed.current && el !== hushed.current) hushed.current = null
      if (!el || el.closest('.rail') || (el as HTMLButtonElement).disabled && !el.dataset.tip) { setTip(null); return }
      if (el === hushed.current) { setTip(null); return }
      const title = el.getAttribute('title')
      if (title) { el.dataset.tip = el.dataset.tip || title; el.removeAttribute('title') }   // hide the small native tooltip
      const text = el.dataset.tip || (el.textContent?.trim() ? '' : el.getAttribute('aria-label')) || ''
      if (!text) { setTip(null); return }
      const r = el.getBoundingClientRect()
      const side = r.left < 90 ? 'right' : r.top < 70 ? 'bottom' : 'top'
      const cx = Math.min(Math.max(r.left + r.width / 2, 116), window.innerWidth - 116)
      setTip(side === 'right' ? { text, side, x: Math.min(r.right + 8, window.innerWidth - 228), y: Math.min(Math.max(r.top + r.height / 2, 40), window.innerHeight - 40) }
        : side === 'bottom' ? { text, side, x: cx, y: Math.min(r.bottom + 8, window.innerHeight - 48) } : { text, side, x: cx, y: Math.max(r.top - 8, 8) })
    }
    const out = (e?: Event) => { setTip(null); const el = (e?.target as HTMLElement | null)?.closest?.('button, [data-tip]'); if (e?.type === 'mousedown' && el) hushed.current = el }
    document.addEventListener('mouseover', over); document.addEventListener('mousedown', out); document.addEventListener('mouseleave', out)
    return () => { document.removeEventListener('mouseover', over); document.removeEventListener('mousedown', out); document.removeEventListener('mouseleave', out) }
  }, [])
  if (!tip) return null
  const [main, ...rest] = tip.text.split('|')
  const tf = tip.side === 'right' ? 'translateY(-50%)' : tip.side === 'bottom' ? 'translateX(-50%)' : 'translate(-50%, -100%)'
  return <div className="big-tip" style={{ left: tip.x, top: tip.y, transform: tf }}>{main}{rest.length > 0 && <small>{rest.join(' ')}</small>}</div>
}
