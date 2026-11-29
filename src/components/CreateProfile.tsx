import { useEffect, useMemo, useState } from 'react'
import { Check, Search, X, Layers3, Sparkles, Box } from 'lucide-react'
import type { McVersionInfo, Profile } from '@shared/types'
import { ghostBtn, inputCls, Toggle } from './ui'
import profileBackground from '../assets/profile-crimson-bg.jpg'

const clean = (e: unknown) => (e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')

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
  const date = (t: string) => { const d = new Date(t); return isNaN(+d) ? '' : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) }
  useEffect(() => { if (info && !info.fabric) setLoader('vanilla') }, [info])

  const create = async () => {
    setBusy(true); setError('')
    try { onCreated(await window.api.profiles.create({ name: name.trim() || `${loader === 'fabric' ? 'Fabric' : 'Vanilla'} ${version}`, mcVersion: version, loader })) }
    catch (e) { setError(clean(e)); setBusy(false) }
  }
  const seg = (v: 'vanilla' | 'fabric', label: string, desc: string, disabled = false) => (
    <button key={v} type="button" disabled={disabled} onClick={() => setLoader(v)}
      className={`flex w-[210px] flex-col items-start gap-0.5 rounded-xl border px-4 py-3 text-left transition-all disabled:cursor-not-allowed disabled:opacity-30 ${loader === v ? 'border-red-500/70 bg-red-950/45 text-white' : 'border-white/10 bg-white/[.03] text-white/70 hover:border-white/25'}`}>
      <span className="flex items-center gap-2 text-sm font-bold">{loader === v && <Check size={14} className="text-red-400" />}{label}</span>
      <span className="text-[11px] font-normal text-white/45">{desc}</span>
    </button>
  )


  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-black/75 p-4 backdrop-blur-md" onClick={onClose}>
      <div role="dialog" aria-label="New profile" aria-modal="true" className="flex max-h-[min(780px,94vh)] w-[min(760px,96vw)] flex-col overflow-hidden rounded-2xl border border-white/[0.13] bg-[#101010] shadow-[0_28px_100px_rgba(0,0,0,.8)]" onClick={e => e.stopPropagation()}>
        <div className="relative isolate min-h-[154px] shrink-0 overflow-hidden border-b border-white/10">
          <img src={profileBackground} alt="" className="absolute inset-0 -z-20 h-full w-full object-cover object-center" />
          <div className="absolute inset-0 -z-10 bg-gradient-to-r from-black via-black/75 to-black/25" />
          <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#101010] via-transparent to-black/10" />
          <div className="flex items-start justify-between px-7 pt-6">
            <div>
              <div className="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.28em] text-red-400"><Sparkles size={12} /> PvpRac launcher</div>
              <h2 className="font-display text-2xl font-bold tracking-wide text-white">Create a profile</h2>
              <p className="mt-1 text-sm text-white/55">A fresh world starts with the right version.</p>
            </div>
            <button aria-label="Close" onClick={onClose} className="rounded-lg border border-white/15 bg-black/35 p-2 text-white/65 transition hover:border-white/30 hover:bg-black/60 hover:text-white"><X size={17} /></button>
          </div>
          <div className="absolute bottom-0 left-7 right-7 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.18em] text-white/40"><span className="h-px w-7 bg-red-500/80" /> New installation</div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden px-7 pb-5 pt-5">
          <div>
            <label className="mb-2 block text-[11px] font-semibold uppercase tracking-[.16em] text-white/45">Profile name <span className="font-normal normal-case tracking-normal text-white/25">· optional</span></label>
            <input className="w-full rounded-lg border border-white/10 bg-[#080808] px-4 py-3 text-sm text-white placeholder:text-white/25 transition focus:border-red-500/60 focus:outline-none focus:ring-2 focus:ring-red-500/10" placeholder="e.g. Survival, PvP, Modded…" maxLength={32} value={name} onChange={e => setName(e.target.value)} />
          </div>

          <div className="flex items-end gap-3">
            <div className="min-w-0 flex-1">
              <label className="mb-2 block text-[11px] font-semibold uppercase tracking-[.16em] text-white/45">Minecraft version</label>
              <div className="relative"><Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/35" /><input className="w-full rounded-lg border border-white/10 bg-[#080808] py-3 pl-10 pr-3 text-sm text-white placeholder:text-white/25 transition focus:border-red-500/60 focus:outline-none" placeholder="Search versions, like 1.8.9" value={query} onChange={e => setQuery(e.target.value)} /></div>
            </div>
            <label className="flex h-[43px] shrink-0 items-center gap-2 rounded-lg border border-white/10 bg-white/[.035] px-3 text-xs text-white/65">Snapshots <Toggle on={snapshots} onChange={setSnapshots} label="Show snapshots" /></label>
          </div>

          {quick.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-[10px] font-bold uppercase tracking-[.17em] text-white/35">Popular</span>
              {quick.map(id => (
                <button key={id} type="button" onClick={() => { setVersion(id); setQuery(id) }}
                  className={`rounded-full border px-3 py-1 font-semibold transition ${version === id ? 'border-red-500/60 bg-red-950/50 text-white' : 'border-white/10 bg-white/[.04] text-white/60 hover:border-white/25 hover:text-white'}`}>
                  {id}{id === latest ? ' · latest' : ''}
                </button>))}
            </div>)}

          <div className="flex min-h-[150px] flex-1 flex-col overflow-hidden rounded-xl border border-white/10 bg-[#090909]">
            <div className="flex items-center justify-between border-b border-white/[.07] px-4 py-2.5 text-[10px] font-bold uppercase tracking-[.17em] text-white/35"><span>Available versions</span><span>{shown.length} listed</span></div>
            <div className="min-h-0 flex-1 overflow-y-auto p-1.5" role="listbox" aria-label="Minecraft versions">
              {loadError ? <div className="p-4 text-sm text-red-300">{loadError} <button className="ml-2 underline" onClick={load}>Try again</button></div>
                : !versions ? <div className="p-5 text-sm text-white/40">Loading versions…</div>
                : shown.length === 0 ? <div className="p-5 text-sm text-white/40">No versions match your search.</div>
                : shown.map(v => (
                  <button key={v.id} type="button" role="option" aria-selected={v.id === version} onClick={() => setVersion(v.id)}
                    className={`group flex w-full items-center justify-between rounded-lg px-3.5 py-2.5 text-left text-sm transition ${v.id === version ? 'bg-red-950/45 text-white ring-1 ring-inset ring-red-500/45' : 'text-white/65 hover:bg-white/[.055] hover:text-white'}`}>
                    <span className="flex items-center gap-2.5"><span className={`grid h-7 w-7 place-items-center rounded-md ${v.id === version ? 'bg-red-500/15 text-red-300' : 'bg-white/[.05] text-white/30'}`}><Box size={14} /></span><span className="font-semibold">{v.id}{v.type === 'snapshot' && <span className="ml-2 text-[10px] font-normal text-white/35">SNAPSHOT</span>}</span></span>
                    <span className="flex items-center gap-2 text-[10px] uppercase tracking-wider text-white/30">{v.id === latest && <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-bold text-emerald-300">Latest</span>}{v.type === 'snapshot' && <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-bold text-amber-300">Snapshot</span>}<span className="hidden normal-case tracking-normal text-white/30 sm:inline">{date(v.releaseTime)}</span>{v.fabric ? 'Fabric ready' : 'Vanilla'}{v.id === version && <Check size={15} className="text-red-400" />}</span>
                  </button>))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><label className="mb-2 block text-[11px] font-semibold uppercase tracking-[.16em] text-white/45">Installation type</label><div className="flex gap-2">{seg('vanilla', 'Vanilla', 'Plain Minecraft, no mods.')}{seg('fabric', 'Fabric', info && !info.fabric ? 'Not available for this version.' : 'Lets you install mods.', !info?.fabric)}</div></div>
            <div className="flex items-center gap-2 rounded-lg border border-white/[.07] bg-white/[.025] px-3 py-2.5 text-xs text-white/40"><Layers3 size={15} className="text-red-400/80" /><span>{info ? `Minecraft ${info.id}` : 'Select a version'}</span></div>
          </div>
          {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
          <div className="flex items-center justify-between border-t border-white/[.08] pt-4">
            <p className="text-[11px] text-white/30">Your existing profiles won’t be changed.</p>
            <div className="flex gap-2"><button className={ghostBtn} onClick={onClose}>Cancel</button><button disabled={!version || busy} onClick={create} className="rounded-lg border border-red-400/40 bg-gradient-to-b from-[#a52a30] to-[#74191f] px-5 py-2.5 text-sm font-bold text-white shadow-[0_5px_18px_rgba(130,20,28,.22)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45">{busy ? 'Creating…' : 'Create profile'}</button></div>
          </div>
        </div>
      </div>
    </div>
  )
}
