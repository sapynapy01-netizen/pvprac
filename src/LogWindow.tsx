import { useEffect, useMemo, useRef, useState } from 'react'
import { Copy, Download, Search, Square } from 'lucide-react'
import { Toggle } from './components/ui'
import bg from './assets/bg.webp'

type Filter = 'all' | 'process' | 'launcher'
type Stats = { osPid: number; elapsed: number; cpu: number; memMb: number; startSecs: number | null; ended: boolean }

const isLauncher = (line: string) => /^\[launcher\]/i.test(line)
const tone = (line: string) => /\b(ERROR|FATAL|Exception|failed)\b/i.test(line) ? 'text-rose-300' : /\bWARN(?:ING)?\b/i.test(line) ? 'text-amber-300' : 'text-white/85'
const clock = (s: number) => [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(n => String(n).padStart(2, '0')).join(':')
const mem = (mb: number) => mb >= 1024 ? `${(mb / 1024).toFixed(1)} GiB` : `${mb} MiB`

const btn = 'flex h-9 items-center gap-2 rounded-lg border border-white/15 bg-white/[0.07] px-5 text-sm font-semibold text-white transition hover:bg-white/[0.14] active:scale-[.98]'

/** Live console for a running game: output, playtime, CPU, memory and how long the game took to start. */
export function LogWindow({ id, title }: { id: string; title: string }) {
  const [lines, setLines] = useState<string[]>([])
  const [follow, setFollow] = useState(true)
  const [paused, setPaused] = useState(false)
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [st, setSt] = useState<Stats | null>(null)
  const [msg, setMsg] = useState('')
  const [now, setNow] = useState(Date.now())
  const t0 = useRef(Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  const pending = useRef<string[]>([])
  const pausedRef = useRef(false)
  const box = useRef<HTMLDivElement>(null)
  pausedRef.current = paused

  useEffect(() => {
    let alive = true
    void window.api.game.log(id).then(v => { if (alive) setLines(v) })
    const offLog = window.api.onGameLog(m => {
      if (m.id !== id) return
      if (pausedRef.current) pending.current.push(m.line)
      else setLines(old => old.length > 6000 ? [...old.slice(-4000), m.line] : [...old, m.line])
    })
    const offStats = window.api.onGameStats(m => { if (m.profileId === id) setSt(m) })
    return () => { alive = false; offLog(); offStats() }
  }, [id])

  useEffect(() => { if (follow && box.current) box.current.scrollTop = box.current.scrollHeight }, [lines, follow, filter, query])
  useEffect(() => { document.title = `${title} - PvpRac Console` }, [title])

  const visible = useMemo(() => lines.filter(line => {
    if (filter === 'launcher' && !isLauncher(line)) return false
    if (filter === 'process' && isLauncher(line)) return false
    return !query || line.toLowerCase().includes(query.toLowerCase())
  }), [lines, filter, query])

  const setPause = (v: boolean) => {
    setPaused(v)
    if (!v && pending.current.length) { const next = pending.current.splice(0); setLines(old => [...old, ...next].slice(-6000)) }
  }
  const flash = (t: string) => { setMsg(t); setTimeout(() => setMsg(''), 2200) }
  // The log is the source of truth when live stats are missing (no process id yet) or report a zero launch time.
  const tookLine = lines.find(l => /Game took [\d.]+ seconds to start/i.test(l))
  const logTook = tookLine ? Number(/([\d.]+) seconds/.exec(tookLine)?.[1]) : null
  const launchSecs = st && st.startSecs && st.startSecs > 0 ? st.startSecs : logTook
  const exited = !!st?.ended || lines.some(l => /\[launcher\] game exited/i.test(l))
  const [frozen, setFrozen] = useState<number | null>(null)
  useEffect(() => { if (exited && frozen === null) setFrozen(st && st.elapsed > 0 ? st.elapsed : Math.floor((Date.now() - t0.current) / 1000)) }, [exited]) // eslint-disable-line react-hooks/exhaustive-deps
  const playSecs = frozen ?? (st && st.elapsed > 0 ? st.elapsed : Math.floor((now - t0.current) / 1000))
  const status = exited ? 'Game closed' : launchSecs !== null ? 'Game window ready' : 'Starting…'
  const tabCls = (on: boolean) => `h-10 rounded-lg border px-5 text-sm font-semibold transition ${on ? 'border-white/25 bg-white/[0.16] text-white' : 'border-white/10 bg-white/[0.04] text-white/60 hover:text-white'}`

  return (
    <div className="relative flex h-full min-h-0 flex-col overflow-hidden bg-[#06080c] text-white">
      <div aria-hidden className="pointer-events-none absolute inset-0" style={{ backgroundImage: `linear-gradient(rgba(5,7,10,.84), rgba(5,7,10,.93)), url(${bg})`, backgroundSize: 'cover', backgroundPosition: 'center' }} />
      <div className="relative flex min-h-0 flex-1 flex-col gap-3 p-5">
        <header className="flex shrink-0 items-center justify-between rounded-lg border border-line bg-black/45 px-6 py-5 backdrop-blur-md">
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-semibold tracking-tight">PvpRac Console</h1>
            <p className="mt-1 truncate text-sm text-white/60">{title}{st ? ` · PID ${st.osPid}` : ''} · {status}</p>
          </div>
          <div className="flex shrink-0 gap-3">
            <button className={btn} onClick={() => { void window.api.game.exportLog(id); flash('Saved to the logs folder') }}><Download size={16} />Export</button>
            <button className="flex h-9 items-center gap-2 rounded-lg border border-red-400/40 bg-red-600 px-5 text-sm font-semibold text-white transition hover:bg-red-500 active:scale-[.98]" onClick={() => void window.api.game.kill(id)}><Square size={14} />Terminate</button>
          </div>
        </header>

        <section className="grid shrink-0 grid-cols-4 gap-3 max-[900px]:grid-cols-2">
          <Stat label="Playtime" value={clock(playSecs)} />
          <Stat label="CPU" value={st && !st.ended ? `${st.cpu.toFixed(1)}%` : '-'} />
          <Stat label="Memory" value={st && !st.ended && st.memMb > 0 ? mem(st.memMb) : '-'} />
          <Stat label="Launch time" value={launchSecs != null ? `${launchSecs.toFixed(1)} s` : '...'} />
        </section>

        <div className="flex h-10 shrink-0 items-center gap-3 rounded-lg border border-line bg-black/45 px-4 backdrop-blur-md">
          <Search size={17} className="shrink-0 text-white/45" />
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search console" className="h-full min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-white/40" />
        </div>

        <div className="flex shrink-0 items-center justify-between">
          <div className="flex gap-2 rounded-lg border border-line bg-black/40 p-1.5">
            {(['all', 'process', 'launcher'] as Filter[]).map(f => <button key={f} onClick={() => setFilter(f)} className={tabCls(filter === f)}>{f === 'all' ? 'All' : f === 'process' ? 'Process' : 'Launcher'}</button>)}
          </div>
          <div className="flex items-center gap-5 text-sm text-white/75">
            {msg && <span className="text-emerald-300">{msg}</span>}
            <button className={btn} onClick={() => { void navigator.clipboard.writeText(visible.join('\n')); flash('Copied') }}><Copy size={15} />Copy</button>
            <label className="flex items-center gap-2">Pause <Toggle on={paused} onChange={setPause} label="Pause output" /></label>
            <label className="flex items-center gap-2">Autoscroll <Toggle on={follow} onChange={setFollow} label="Autoscroll" /></label>
          </div>
        </div>

        <div ref={box} onWheel={() => setFollow(false)} className="min-h-0 flex-1 overflow-y-auto rounded-lg border border-line bg-black/50 p-4 font-sans text-[13px] leading-[1.95] backdrop-blur-md">
          {visible.length === 0
            ? <div className="px-2 py-3 text-white/40">{lines.length ? 'No matching output.' : 'Waiting for output…'}</div>
            : visible.map((line, i) => {
              const l = isLauncher(line)
              return (
                <div key={i} className="grid grid-cols-[84px_minmax(0,1fr)] gap-3">
                  <span className={`text-[11px] font-semibold tracking-wider ${l ? 'text-sky-400' : 'text-emerald-400'}`}>{l ? 'LAUNCHER' : 'PROC'}</span>
                  <span className={`break-words ${tone(line)}`}>{l ? line.replace(/^\[launcher\]\s*/i, '') : line}</span>
                </div>)
            })}
        </div>
      </div>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-line bg-black/45 px-5 py-4 backdrop-blur-md">
      <div className="text-xs font-medium text-white/55">{label}</div>
      <div className="mt-1 font-display text-2xl font-semibold tabular-nums">{value}</div>
    </div>)
}
