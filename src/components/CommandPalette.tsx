import { useEffect, useMemo, useRef, useState } from 'react'
import { CornerDownLeft, Home, LayoutGrid, Package, Play, Plus, Search, Server, Settings } from 'lucide-react'
import type { Profile } from '@shared/types'
import type { Page } from './TitleBar'

type Item = { id: string; label: string; hint: string; icon: typeof Home; run: () => void }

/** Ctrl+K: jump anywhere or start a version without touching the mouse. */
export function CommandPalette({ profiles, onClose, onPage, onSettings, onNew, onPlay }: {
  profiles: Profile[]; onClose: () => void; onPage: (p: Page) => void; onSettings: () => void; onNew: () => void; onPlay: (id: string) => void
}) {
  const [q, setQ] = useState('')
  const [i, setI] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const items: Item[] = useMemo(() => [
    { id: 'home', label: 'Go to Home', hint: 'Page', icon: Home, run: () => onPage('home') },
    { id: 'versions', label: 'Go to Versions', hint: 'Page', icon: LayoutGrid, run: () => onPage('profiles') },
    { id: 'servers', label: 'Go to Servers', hint: 'Page', icon: Server, run: () => onPage('servers') },
    { id: 'mods', label: 'Browse mods and packs', hint: 'Page', icon: Package, run: () => onPage('browse') },
    { id: 'settings', label: 'Open Settings', hint: 'Action', icon: Settings, run: onSettings },
    { id: 'new', label: 'Create a new version', hint: 'Action', icon: Plus, run: onNew },
    ...profiles.map(p => ({ id: 'play-' + p.id, label: `Play ${p.name}`, hint: `${p.loader === 'fabric' ? 'Fabric' : 'Vanilla'} ${p.mcVersion}`, icon: Play, run: () => onPlay(p.id) }))
  ], [profiles, onPage, onSettings, onNew, onPlay])
  const shown = useMemo(() => items.filter(x => (x.label + ' ' + x.hint).toLowerCase().includes(q.trim().toLowerCase())), [items, q])
  useEffect(() => { setI(0) }, [q])
  useEffect(() => { (list.current?.children[i] as HTMLElement | undefined)?.scrollIntoView({ block: 'nearest' }) }, [i])
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') onClose()
    else if (e.key === 'ArrowDown') { e.preventDefault(); setI(n => Math.min(shown.length - 1, n + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setI(n => Math.max(0, n - 1)) }
    else if (e.key === 'Enter') { e.preventDefault(); shown[i]?.run() }
  }
  return (
    <div className="fixed inset-0 z-50 grid place-items-start justify-center bg-black/60 pt-[14vh] backdrop-blur-sm" onClick={onClose}>
      <div role="dialog" aria-label="Command palette" className="w-[min(560px,94vw)] overflow-hidden rounded-2xl border border-white/10 bg-[#0f120d] shadow-[0_30px_90px_rgba(0,0,0,.8)]" onClick={e => e.stopPropagation()} onKeyDown={key}>
        <div className="flex items-center gap-3 border-b border-white/[.08] px-4">
          <Search size={18} className="text-white/40" />
          <input autoFocus className="h-14 flex-1 bg-transparent text-base outline-none placeholder:text-white/30" placeholder="Search pages, versions and actions" value={q} onChange={e => setQ(e.target.value)} />
          <kbd className="rounded-md border border-white/15 px-1.5 py-0.5 text-[11px] text-white/40">Esc</kbd>
        </div>
        <div ref={list} className="max-h-[340px] overflow-y-auto p-2">
          {shown.length === 0 && <p className="p-6 text-center text-sm text-white/40">Nothing matches.</p>}
          {shown.map((x, n) => (
            <button key={x.id} onMouseEnter={() => setI(n)} onClick={x.run} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${n === i ? 'bg-accent/15 text-white' : 'text-white/75'}`}>
              <span className={`grid h-8 w-8 place-items-center rounded-lg ${n === i ? 'bg-accent text-accent-ink' : 'bg-white/[.07] text-white/60'}`}><x.icon size={16} /></span>
              <span className="flex-1 truncate text-sm font-semibold">{x.label}</span>
              <span className="text-xs text-white/35">{x.hint}</span>
              {n === i && <CornerDownLeft size={14} className="text-white/40" />}
            </button>))}
        </div>
      </div>
    </div>
  )
}
