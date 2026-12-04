import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { convertFileSrc } from '@tauri-apps/api/core'
import { Clapperboard, FolderOpen, Pause, Play, Scissors, Share2, Trash2, Volume2, VolumeX, X } from 'lucide-react'
import type { Clip } from '@shared/types'
import { Btn } from '../components/N'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { toast } from '../lib/toast'

const src = (c: Clip) => { try { return convertFileSrc(c.path) } catch { return c.path } }
const fmtTime = (s: number) => { if (!Number.isFinite(s) || s < 0) s = 0; const m = Math.floor(s / 60); return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}` }
const fmtSize = (b: number) => b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : b >= 1e6 ? `${Math.round(b / 1e6)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`
const fmtDate = (ms: number) => { try { return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) } catch { return '' } }
const clean = (e: unknown) => (e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
/** The link that will open this clip in the launcher (or the browser page) once clip sharing is connected to the recorder mod. */
const shareLink = (c: Clip) => `pvprac://clip/${encodeURIComponent(c.id)}`

/** Clips: the videos the PvpRac clip recorder mod saves. Play, trim, change the volume, share a link and delete. */
export function Clips() {
  const [list, setList] = useState<Clip[] | null>(null)
  const [dir, setDir] = useState('')
  const [err, setErr] = useState('')
  const [open, setOpen] = useState<Clip | null>(null)

  const load = useCallback(async () => {
    try { const r = await window.api.clips.list(); setList(r.clips); setDir(r.dir); setErr('') } catch (e) { setErr(clean(e)); setList(l => l ?? []) }
  }, [])
  useEffect(() => { void load() }, [load])
  const total = (list ?? []).reduce((a, c) => a + c.size, 0)

  return (
    <div className="page clipspg">
      <header className="vhero compact clips clip-head">
        <div className="vhero-txt"><h1>Clips</h1><small>{list === null ? 'Looking for clips…' : list.length === 0 ? 'Clips saved by the PvpRac clip recorder show up here.' : `${list.length} clip${list.length === 1 ? '' : 's'} · ${fmtSize(total)}`}</small></div>
        <Btn onClick={() => void window.api.clips.openFolder()}><FolderOpen size={16} /> Open folder</Btn>
      </header>
      {err && <p role="alert" className="clip-err">{err}</p>}
      {list !== null && list.length === 0 && !err && (
        <div className="clip-empty">
          <span><Clapperboard size={30} /></span>
          <h2>No clips yet</h2>
          <p>When the PvpRac clip recorder mod saves a clip, it appears here on its own. You will be able to trim it, change the volume and share it with a link.</p>
          {dir && <small title={dir}>{dir}</small>}
        </div>)}
      {list !== null && list.length > 0 && (
        <div className="clip-grid">
          {list.map(c => (
            <button key={c.id} type="button" className="clipcard" onClick={() => setOpen(c)} aria-label={`Open clip ${c.title}`}>
              <span className="clip-thumb">
                <video src={`${src(c)}#t=0.5`} preload="metadata" muted playsInline tabIndex={-1} aria-hidden="true" />
                <span className="clip-play"><Play size={22} fill="currentColor" /></span>
                {c.trimStart != null && <span className="clip-badge"><Scissors size={12} /> Trimmed</span>}
              </span>
              <span className="clip-meta"><b>{c.title}</b><small>{fmtDate(c.modified)} · {fmtSize(c.size)}</small></span>
            </button>))}
        </div>)}
      {open && <ClipPlayer clip={open} onClose={() => setOpen(null)} onChanged={() => void load()} />}
    </div>
  )
}

function ClipPlayer({ clip, onClose, onChanged }: { clip: Clip; onClose: () => void; onChanged: () => void }) {
  const vref = useRef<HTMLVideoElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const drag = useRef<'start' | 'end' | 'seek' | null>(null)
  const [dur, setDur] = useState(0)
  const [t, setT] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [vol, setVol] = useState(() => { try { const v = Number(localStorage.getItem('pvprac-clip-vol')); return Number.isFinite(v) && localStorage.getItem('pvprac-clip-vol') !== null ? Math.max(0, Math.min(1, v)) : 0.8 } catch { return 0.8 } })
  const [muted, setMuted] = useState(false)
  const [a, setA] = useState<number | null>(clip.trimStart)
  const [b, setB] = useState<number | null>(clip.trimEnd)
  const [saved, setSaved] = useState({ a: clip.trimStart, b: clip.trimEnd })
  const [ask, setAsk] = useState(false)
  const [busy, setBusy] = useState(false)
  const [bad, setBad] = useState(false)
  const start = a ?? 0, end = b ?? dur
  const dirty = (a ?? null) !== saved.a || (b ?? null) !== saved.b

  useEffect(() => { const v = vref.current; if (v) { v.volume = vol; v.muted = muted } }, [vol, muted])
  useEffect(() => { try { localStorage.setItem('pvprac-clip-vol', String(vol)) } catch { /* storage unavailable */ } }, [vol])
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h)
  }, [onClose])

  const seek = (s: number) => { const v = vref.current; if (!v) return; v.currentTime = Math.max(0, Math.min(dur || s, s)); setT(v.currentTime) }
  const toggle = () => {
    const v = vref.current; if (!v) return
    if (v.paused) { if (v.currentTime >= end - 0.05 || v.currentTime < start) v.currentTime = start; void v.play().catch(() => setBad(true)) } else v.pause()
  }
  const onTime = () => {
    const v = vref.current; if (!v) return
    setT(v.currentTime)
    if (b !== null && v.currentTime >= b) { v.pause(); v.currentTime = b }   // a trimmed clip stops where the trim ends
  }
  const at = (e: React.PointerEvent) => { const r = track.current!.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * dur }
  const onDown = (e: React.PointerEvent) => {
    if (!dur) return
    const r = track.current!.getBoundingClientRect(); const x = e.clientX - r.left
    const near = (s: number) => Math.abs((s / dur) * r.width - x) <= 10
    drag.current = near(end) && (!near(start) || x > ((start + end) / 2 / dur) * r.width) ? 'end' : near(start) ? 'start' : 'seek'
    track.current!.setPointerCapture(e.pointerId); onMove(e)
  }
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current || !dur) return
    const s = at(e)
    if (drag.current === 'seek') seek(s)
    else if (drag.current === 'start') { const n = Math.min(s, end - 0.5); setA(n <= 0.05 ? null : Math.max(0, n)); seek(Math.max(0, n)) }
    else { const n = Math.max(s, start + 0.5); setB(n >= dur - 0.05 ? null : Math.min(dur, n)); seek(Math.min(dur, n)) }
  }
  const onUp = () => { drag.current = null }
  const key = (which: 'start' | 'end') => (e: React.KeyboardEvent) => {
    const d = e.key === 'ArrowLeft' ? -0.5 : e.key === 'ArrowRight' ? 0.5 : 0; if (!d) return
    e.preventDefault()
    if (which === 'start') setA(Math.max(0, Math.min(end - 0.5, start + d))); else setB(Math.min(dur, Math.max(start + 0.5, end + d)))
  }

  const saveTrim = async () => {
    setBusy(true)
    try {
      const s = a ?? null, en = b ?? null
      if (s === null && en === null) await window.api.clips.setTrim(clip.id, null, null)
      else await window.api.clips.setTrim(clip.id, s ?? 0, en ?? dur)
      setSaved({ a: s, b: en }); toast('Trim saved'); onChanged()
    } catch (e) { toast(clean(e)) } finally { setBusy(false) }
  }
  const resetTrim = () => { setA(null); setB(null) }
  const share = async () => {
    try { await navigator.clipboard.writeText(shareLink(clip)); toast('Link copied. It will open in PvpRac once clip sharing is connected.') } catch { toast(shareLink(clip)) }
  }
  const remove = async () => {
    try { await window.api.clips.remove(clip.id); toast('Clip deleted'); onChanged(); onClose() } catch (e) { toast(clean(e)); setAsk(false) }
  }
  const pct = (s: number) => dur ? `${Math.max(0, Math.min(100, (s / dur) * 100))}%` : '0%'

  // Rendered on <body>: the page animates, and an animated ancestor would confine a fixed overlay to the page's own box.
  return createPortal(
    <div className="cp-overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <section className="cp" role="dialog" aria-label={`Clip ${clip.title}`}>
        <header><div><h2>{clip.title}</h2><small>{fmtDate(clip.modified)} · {fmtSize(clip.size)}</small></div>
          <button type="button" className="cp-x" aria-label="Close" onClick={onClose}><X size={18} /></button></header>
        <div className="cp-video" onClick={toggle}>
          <video ref={vref} src={src(clip)} preload="metadata" playsInline onLoadedMetadata={e => { const v = e.currentTarget; setDur(v.duration); setBad(false); v.volume = vol; if (clip.trimStart) v.currentTime = clip.trimStart }}
            onTimeUpdate={onTime} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} onError={() => setBad(true)} />
          {bad && <div className="cp-bad">This clip cannot be played here.</div>}
          {!playing && !bad && <span className="cp-big"><Play size={30} fill="currentColor" /></span>}
        </div>
        <div className="cp-bar">
          <button type="button" className="cp-btn" aria-label={playing ? 'Pause' : 'Play'} onClick={toggle}>{playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}</button>
          <span className="cp-time">{fmtTime(t)} / {fmtTime(dur)}</span>
          <div className="cp-track" ref={track} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} aria-label="Seek and trim">
            <i className="cp-rail" /><i className="cp-keep" style={{ left: pct(start), width: dur ? `${Math.max(0, ((end - start) / dur) * 100)}%` : '100%' }} />
            <i className="cp-head" style={{ left: pct(t) }} />
            <button type="button" className="cp-h s" role="slider" aria-label="Trim start" aria-valuemin={0} aria-valuemax={Math.round(dur)} aria-valuenow={Math.round(start)} style={{ left: pct(start) }} onKeyDown={key('start')} />
            <button type="button" className="cp-h e" role="slider" aria-label="Trim end" aria-valuemin={0} aria-valuemax={Math.round(dur)} aria-valuenow={Math.round(end)} style={{ left: pct(end) }} onKeyDown={key('end')} />
          </div>
          <button type="button" className="cp-btn" aria-label={muted || vol === 0 ? 'Unmute' : 'Mute'} onClick={() => setMuted(m => !m)}>{muted || vol === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}</button>
          <input className="cp-vol" type="range" min={0} max={100} value={Math.round((muted ? 0 : vol) * 100)} aria-label="Volume" onChange={e => { const n = Number(e.target.value) / 100; setVol(n); setMuted(false) }} />
        </div>
        <div className="cp-actions">
          <div className="cp-trim">
            <Scissors size={16} />
            <span>Keep <b>{fmtTime(start)}</b> to <b>{fmtTime(end)}</b> <small>({fmtTime(Math.max(0, end - start))})</small></span>
            <Btn className="sm" onClick={() => setA(Math.max(0, Math.min(end - 0.5, t)))}>Start here</Btn>
            <Btn className="sm" onClick={() => setB(Math.min(dur, Math.max(start + 0.5, t)))}>End here</Btn>
            <Btn className="sm" disabled={a === null && b === null} onClick={resetTrim}>Reset</Btn>
            <Btn v="primary" className="sm" disabled={!dirty || busy} onClick={() => void saveTrim()}>Save trim</Btn>
          </div>
          <div className="cp-right">
            <Btn onClick={() => void share()}><Share2 size={16} /> Share link</Btn>
            <Btn className="cp-del" onClick={() => setAsk(true)}><Trash2 size={16} /> Delete</Btn>
          </div>
        </div>
      </section>
      {ask && <ConfirmDialog title="Delete this clip?" icon={<Trash2 />} subject={clip.title} confirmLabel="Yes, delete" cancelLabel="No, keep it" onCancel={() => setAsk(false)} onConfirm={() => void remove()}>
        The video file is deleted from this PC. This cannot be undone.</ConfirmDialog>}
    </div>,
    document.body,
  )
}
