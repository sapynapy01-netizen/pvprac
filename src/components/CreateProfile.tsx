import { useEffect, useMemo, useState } from 'react'
import { Box, Check, Layers3, Search, X } from 'lucide-react'
import type { McVersionInfo, Profile } from '@shared/types'
import { ghostBtn, Toggle } from './ui'
import bgImg from '../assets/bg.webp'

const clean = (e: unknown) => (e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
const fmtDate = (t: string) => { const d = new Date(t); return isNaN(+d) ? '' : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) }

/** A steady colour per version, so every version keeps its own banner between runs. */
function hue(id: string) {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 360
  return h
}
function banner(id: string): React.CSSProperties {
  const h = hue(id)
  return {
    backgroundImage:
      `radial-gradient(120% 140% at 12% 0%, hsl(${h} 42% 26% / .95) 0%, transparent 60%),` +
      `radial-gradient(110% 150% at 95% 100%, hsl(${(h + 48) % 360} 38% 20% / .9) 0%, transparent 62%),` +
      `linear-gradient(140deg, rgba(10,12,16,.6), rgba(6,7,10,.92)), url(${bgImg})`,
    backgroundSize: 'cover',
    backgroundPosition: 'center'
  }
}

export function CreateProfile({ onClose, onCreated }: { onClose: () => void; onCreated: (p: Profile) => void }) {
  const [versions, setVersions] = useState<McVersionInfo[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [query, setQuery] = useState('')
  const [snapshots, setSnapshots] = useState(false)
  const [version, setVersion] = useState('')
  const [loader, setLoader] = useState<'vanilla' | 'fabric'>('vanilla')
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = () => { setLoadError(''); window.api.versions().then(r => { setVersions(r.versions); setVersion(v => v || r.versions.find(x => x.type === 'release')?.id || '') }).catch(e => setLoadError(clean(e))) }
  useEffect(() => {
    const off = window.api.onVersionsUpdated(r => { setVersions(r.versions); setVersion(v => v || r.versions.find(x => x.type === 'release')?.id || '') })
    load()
    return off
  }, [])

  const shown = useMemo(() => (versions ?? []).filter(v => (snapshots || v.type === 'release') && v.id.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 120), [versions, snapshots, query])
  const info = versions?.find(v => v.id === version)
  const latest = versions?.find(v => v.type === 'release')?.id
  const quick = useMemo(() => {
    const ids = [latest, '1.21.1', '1.20.1', '1.8.9'].filter((x, i, a): x is string => !!x && a.indexOf(x) === i)
    return ids.filter(id => versions?.some(v => v.id === id))
  }, [versions, latest])
  useEffect(() => { if (info && !info.fabric) setLoader('vanilla') }, [info])

  const create = async () => {
    setBusy(true); setError('')
    try { onCreated(await window.api.profiles.create({ name: name.trim() || `${loader === 'fabric' ? 'Fabric' : 'Vanilla'} ${version}`, mcVersion: version, loader })) }
    catch (e) { setError(clean(e)); setBusy(false) }
  }

  const label = 'mb-2 block text-[11px] font-semibold uppercase tracking-[.16em] text-white/45'
  const field = 'w-full rounded-lg border border-white/10 bg-black/45 px-4 py-3 text-sm text-white placeholder:text-white/25 transition focus:border-white/35 focus:outline-none focus:ring-2 focus:ring-white/10'
  const seg = (v: 'vanilla' | 'fabric', title: string, desc: string, disabled = false) => (
    <button key={v} type="button" disabled={disabled} onClick={() => setLoader(v)}
      className={`flex w-[216px] flex-col items-start gap-0.5 rounded-xl border px-4 py-3 text-left transition-all disabled:cursor-not-allowed disabled:opacity-30 ${loader === v ? 'border-white/40 bg-white/[.12] text-white shadow-[inset_0_1px_rgba(255,255,255,.12)]' : 'border-white/10 bg-white/[.03] text-white/70 hover:border-white/25 hover:bg-white/[.06]'}`}>
      <span className="flex items-center gap-2 text-sm font-bold">{loader === v && <Check size={14} className="text-white" />}{title}</span>
      <span className="text-[11px] font-normal text-white/45">{desc}</span>
    </button>
  )

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-black/80 p-4 backdrop-blur-md" onClick={onClose}>
      <div role="dialog" aria-label="New profile" aria-modal="true"
        className="flex max-h-[min(860px,94vh)] w-[min(820px,96vw)] flex-col overflow-hidden rounded-2xl border border-white/[.13] bg-[#0b0c0e] shadow-[0_30px_110px_rgba(0,0,0,.85)]"
        onClick={e => e.stopPropagation()}>

        {/* ---------- hero ---------- */}
        <div className="relative isolate min-h-[150px] shrink-0 overflow-hidden border-b border-white/10">
          <img src={bgImg} alt="" className="absolute inset-0 -z-20 h-full w-full object-cover object-center" />
          <div className="absolute inset-0 -z-10 bg-black/70" />
          <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#0b0c0e] via-black/45 to-transparent" />
          <div className="flex items-start justify-between px-7 pt-6">
            <div>
              <div className="mb-2 text-[10px] font-bold uppercase tracking-[.28em] text-white/45">PvpRac Launcher</div>
              <h2 className="font-display text-2xl font-bold tracking-wide text-white">Create a profile</h2>
              <p className="mt-1 text-sm text-white/55">A fresh world starts with the right version.</p>
            </div>
            <button aria-label="Close" onClick={onClose} className="rounded-lg border border-white/15 bg-black/40 p-2 text-white/65 transition hover:border-white/35 hover:bg-black/70 hover:text-white"><X size={17} /></button>
          </div>
          <div className="absolute bottom-0 left-7 right-7 flex items-center gap-2 pb-1 text-[10px] font-semibold uppercase tracking-[.18em] text-white/35"><span className="h-px w-7 bg-white/40" /> New installation</div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-7 pb-5 pt-5">
          {/* ---------- selected version banner ---------- */}
          <div className="relative overflow-hidden rounded-xl border border-white/12" style={banner(version || 'minecraft')}>
            <div className="flex items-end justify-between gap-4 px-5 py-6">
              <div className="min-w-0">
                <div className="font-display text-4xl font-bold leading-none tracking-tight text-white drop-shadow-[0_2px_10px_rgba(0,0,0,.8)]">{version || '-'}</div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                  {version === latest && <span className="rounded bg-white/15 px-2 py-0.5 text-white">Latest release</span>}
                  {info?.type === 'snapshot' && <span className="rounded bg-amber-400/15 px-2 py-0.5 text-amber-200">Snapshot</span>}
                  <span className="rounded bg-white/10 px-2 py-0.5 text-white/70">{loader === 'fabric' ? 'Fabric' : 'Vanilla'}</span>
                  {info && <span className="text-white/45">{fmtDate(info.releaseTime)}</span>}
                </div>
              </div>
              <Layers3 size={34} className="shrink-0 text-white/25" />
            </div>
          </div>

          <div>
            <label className={label} htmlFor="pname">Profile name <span className="font-normal normal-case tracking-normal text-white/25">· optional</span></label>
            <input id="pname" className={field} placeholder="e.g. Survival, PvP, Modded…" maxLength={32} value={name} onChange={e => setName(e.target.value)} />
          </div>

          <div className="flex items-end gap-3">
            <div className="min-w-0 flex-1">
              <label className={label} htmlFor="vsearch">Minecraft version</label>
              <div className="relative">
                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/35" />
                <input id="vsearch" className={field + ' pl-10'} placeholder="Search versions, like 1.8.9" value={query} onChange={e => setQuery(e.target.value)} />
              </div>
            </div>
            <label className="flex h-[46px] shrink-0 items-center gap-2 rounded-lg border border-white/10 bg-white/[.035] px-3 text-xs text-white/65">Snapshots <Toggle on={snapshots} onChange={setSnapshots} label="Show snapshots" /></label>
          </div>

          {quick.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-[10px] font-bold uppercase tracking-[.17em] text-white/35">Popular</span>
              {quick.map(id => (
                <button key={id} type="button" onClick={() => { setVersion(id); setQuery('') }}
                  className={`rounded-full border px-3 py-1 font-semibold transition ${version === id ? 'border-white/40 bg-white/[.14] text-white' : 'border-white/10 bg-white/[.04] text-white/60 hover:border-white/25 hover:text-white'}`}>
                  {id}{id === latest ? ' · latest' : ''}
                </button>))}
            </div>)}

          <div className="flex h-[216px] flex-col overflow-hidden rounded-xl border border-white/10 bg-black/40">
            <div className="flex items-center justify-between border-b border-white/[.07] px-4 py-2.5 text-[10px] font-bold uppercase tracking-[.17em] text-white/35"><span>Available versions</span><span>{shown.length} listed</span></div>
            <div className="min-h-0 flex-1 overflow-y-auto p-1.5" role="listbox" aria-label="Minecraft versions">
              {loadError ? <div className="p-4 text-sm text-rose-300">{loadError} <button className="ml-2 underline" onClick={load}>Try again</button></div>
                : !versions ? <div className="p-5 text-sm text-white/40">Loading versions…</div>
                  : shown.length === 0 ? <div className="p-5 text-sm text-white/40">No versions match your search.</div>
                    : shown.map(v => (
                      <button key={v.id} type="button" role="option" aria-selected={v.id === version} onClick={() => setVersion(v.id)}
                        className={`group flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm transition ${v.id === version ? 'bg-white/[.13] text-white ring-1 ring-inset ring-white/25' : 'text-white/65 hover:bg-white/[.055] hover:text-white'}`}>
                        <span className="flex min-w-0 items-center gap-3">
                          <span className="h-9 w-14 shrink-0 rounded-md border border-white/10" style={banner(v.id)} />
                          <span className="flex min-w-0 flex-col">
                            <span className="truncate font-semibold">{v.id}</span>
                            <span className="truncate text-[11px] text-white/35">{fmtDate(v.releaseTime)}</span>
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-2 text-[10px] font-semibold uppercase tracking-wider text-white/30">
                          {v.id === latest && <span className="rounded bg-white/12 px-1.5 py-0.5 text-white/80">Latest</span>}
                          {v.type === 'snapshot' && <span className="rounded bg-amber-400/15 px-1.5 py-0.5 text-amber-200">Snapshot</span>}
                          {v.fabric ? 'Fabric ready' : 'Vanilla'}
                          {v.id === version && <Check size={15} className="text-white" />}
                        </span>
                      </button>))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className={label}>Installation type</span>
              <div className="flex gap-2">
                {seg('vanilla', 'Vanilla', 'Plain Minecraft, no mods.')}
                {seg('fabric', 'Fabric', info && !info.fabric ? 'Not available for this version.' : 'Lets you install mods.', !info?.fabric)}
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-white/[.07] bg-white/[.025] px-3 py-2.5 text-xs text-white/40">
              <Box size={15} className="text-white/45" /><span>{info ? `Minecraft ${info.id}` : 'Select a version'}</span>
            </div>
          </div>

          {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
        </div>

        <div className="flex shrink-0 items-center justify-between border-t border-white/[.08] px-7 py-4">
          <p className="text-[11px] text-white/30">Your existing profiles won’t be changed.</p>
          <div className="flex gap-2">
            <button className={ghostBtn} onClick={onClose}>Cancel</button>
            <button disabled={!version || busy} onClick={create} className="btn-green rounded-lg px-6">{busy ? 'Creating…' : 'Create profile'}</button>
          </div>
        </div>
      </div>
    </div>
  )
}
