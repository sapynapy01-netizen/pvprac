import { useEffect, useMemo, useRef, useState } from 'react'
import { Copy, Search, Trash2, Terminal, Activity, AlertTriangle, Layers } from 'lucide-react'

type Filter = 'all' | 'process' | 'launcher'
const tone = (line: string) => /\b(ERROR|FATAL|Exception|failed)\b/i.test(line) ? 'text-rose-300' : /\bWARN(?:ING)?\b/i.test(line) ? 'text-amber-300' : /^\[launcher\]/i.test(line) ? 'text-sky-300' : 'text-zinc-300'
const isLauncher = (line: string) => /^\[launcher\]/i.test(line)

/** Live launch console shown when a game starts. */
export function LogWindow({ id, title }: { id: string; title: string }) {
  const [lines, setLines] = useState<string[]>([])
  const [follow, setFollow] = useState(true)
  const [paused, setPaused] = useState(false)
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const pending = useRef<string[]>([])
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let alive = true
    void window.api.game.log(id).then(v => { if (alive) setLines(v) })
    const off = window.api.onGameLog(m => {
      if (m.id !== id) return
      if (paused) pending.current.push(m.line)
      else setLines(old => old.length > 6000 ? [...old.slice(-4000), m.line] : [...old, m.line])
    })
    return () => { alive = false; off() }
  }, [id, paused])

  useEffect(() => {
    if (follow && box.current) box.current.scrollTop = box.current.scrollHeight
  }, [lines, follow, filter, query])
  useEffect(() => { document.title = `${title} — PvpRac Console` }, [title])

  const visible = useMemo(() => lines.filter(line => {
    if (filter === 'launcher' && !isLauncher(line)) return false
    if (filter === 'process' && isLauncher(line)) return false
    return !query || line.toLowerCase().includes(query.toLowerCase())
  }), [lines, filter, query])
  const errors = lines.filter(l => /\b(ERROR|FATAL|Exception|failed)\b/i.test(l)).length
  const addPending = () => {
    if (pending.current.length) { const next = pending.current.splice(0); setLines(old => [...old, ...next].slice(-6000)) }
    setPaused(false)
  }
  const copy = () => void navigator.clipboard.writeText(visible.join('\n'))

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#0d0e10] text-zinc-100">
      <header className="flex shrink-0 items-center justify-between border-b border-white/[.07] bg-[#151617] px-5 py-4">
        <div className="min-w-0"><div className="flex items-center gap-2"><Terminal size={18} className="text-zinc-300"/><h1 className="font-display text-lg font-bold tracking-tight">PvpRac Console</h1><span className="rounded-md border border-white/10 bg-white/[.04] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">Live</span></div><p className="mt-0.5 truncate text-xs text-zinc-500">{title} · startup output and game process logs</p></div>
        <div className="flex items-center gap-2"><button onClick={copy} className="console-action"><Copy size={14}/>Copy</button><button onClick={() => setLines([])} className="console-action"><Trash2 size={14}/>Clear</button></div>
      </header>
      <section className="grid shrink-0 grid-cols-3 gap-3 px-4 py-3">
        <Stat icon={<Activity size={15}/>} label="Session output" value={`${lines.length.toLocaleString()} lines`} />
        <Stat icon={<AlertTriangle size={15}/>} label="Errors detected" value={String(errors)} warn={errors > 0}/>
        <Stat icon={<Layers size={15}/>} label="Pending while paused" value={String(pending.current.length)} />
      </section>
      <div className="mx-4 mb-3 flex shrink-0 items-center gap-3 rounded-lg border border-white/[.08] bg-[#171819] px-3">
        <Search size={15} className="shrink-0 text-zinc-500"/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search console output" className="h-9 min-w-0 flex-1 bg-transparent text-sm text-zinc-200 outline-none placeholder:text-zinc-600"/>
      </div>
      <div className="mx-4 mb-2 flex shrink-0 items-center justify-between">
        <div className="flex rounded-lg border border-white/[.08] bg-[#171819] p-1">
          {(['all', 'process', 'launcher'] as Filter[]).map(f => <button key={f} onClick={() => setFilter(f)} className={`rounded-md px-4 py-1.5 text-xs font-semibold capitalize transition-colors ${filter === f ? 'bg-[#373a3e] text-white shadow-sm' : 'text-zinc-500 hover:text-zinc-200'}`}>{f}</button>)}
        </div>
        <div className="flex items-center gap-4 text-xs text-zinc-400">
          <button onClick={() => paused ? addPending() : setPaused(true)} className="hover:text-white">{paused ? 'Resume' : 'Pause'}</button>
          <label className="flex cursor-pointer items-center gap-2">Auto-scroll<input type="checkbox" checked={follow} onChange={e => setFollow(e.target.checked)} className="accent-emerald-500"/></label>
        </div>
      </div>
      <div ref={box} className="mx-4 mb-4 min-h-0 flex-1 overflow-y-auto rounded-xl border border-white/[.08] bg-[#151617] p-3 font-mono text-[12px] leading-[1.9] shadow-inner" onWheel={() => setFollow(false)}>
        {visible.length === 0 ? <div className="px-2 py-3 text-zinc-600">{lines.length ? 'No matching output.' : 'Waiting for launcher output…'}</div> : visible.map((line, i) => <div key={`${i}-${line}`} className="grid grid-cols-[76px_minmax(0,1fr)] gap-2 border-b border-white/[.025] px-1 py-[1px] last:border-0"><span className={`select-none text-[10px] font-bold uppercase tracking-wide ${isLauncher(line) ? 'text-sky-400' : 'text-zinc-600'}`}>{isLauncher(line) ? 'LAUNCHER' : 'PROCESS'}</span><span className={`whitespace-pre-wrap break-words ${tone(line)}`}>{line.replace(/^\[launcher\]\s*/i, '')}</span></div>)}
      </div>
    </div>
  )
}

function Stat({ icon, label, value, warn = false }: { icon: React.ReactNode; label: string; value: string; warn?: boolean }) {
  return <div className="rounded-lg border border-white/[.08] bg-[#151617] px-3 py-2.5"><div className="flex items-center gap-2 text-[11px] text-zinc-500">{icon}{label}</div><div className={`mt-1 text-sm font-semibold tabular-nums ${warn ? 'text-rose-300' : 'text-zinc-200'}`}>{value}</div></div>
}
