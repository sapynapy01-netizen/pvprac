import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Check, ChevronDown, Layers, Search, X } from 'lucide-react'
import type { AnyWorld, McVersionInfo, Profile } from '@shared/types'
import { bannerFor } from '../lib/banners'
import { supportedVersion } from '../lib/versions'
import { Toggle } from './ui'
import { useNews } from '../lib/news'

const clean = (e: unknown) => (e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
const fmtDate = (t: string) => { const d = new Date(t); return isNaN(+d) ? '' : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) }
const fmtSize = (n: number) => n >= 1073741824 ? `${(n / 1073741824).toFixed(1)} GB` : n >= 1048576 ? `${Math.max(1, Math.round(n / 1048576))} MB` : `${Math.max(1, Math.round(n / 1024))} KB`
const worldKey = (w: AnyWorld) => `${w.profileId}::${w.name}`
/** Minecraft colour codes (§6 and friends) in world folder names are just noise in a list. */
const plain = (s: string) => s.replace(/§./g, '')

export function CreateProfile({ initialVersion = '', onClose, onCreated }: { initialVersion?: string; onClose: () => void; onCreated: (p: Profile) => void }) {
  const { art } = useNews()
  const [step, setStep] = useState<1 | 2>(1)
  const [versions, setVersions] = useState<McVersionInfo[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [query, setQuery] = useState('')
  const [snapshots, setSnapshots] = useState(false)
  const [listOpen, setListOpen] = useState(false)
  const [version, setVersion] = useState(initialVersion)
  const [loader, setLoader] = useState<'vanilla' | 'fabric'>('vanilla')
  const [name, setName] = useState('')
  const [worlds, setWorlds] = useState<AnyWorld[]>([])
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const apply = (list: McVersionInfo[]) => { const ok = list.filter(supportedVersion); setVersions(ok); setVersion(v => v || ok.find(x => x.type === 'release')?.id || '') }
  const load = () => { setLoadError(''); window.api.versions().then(r => apply(r.versions)).catch(e => setLoadError(clean(e))) }
  useEffect(() => {
    const off = window.api.onVersionsUpdated(r => apply(r.versions))
    load()
    void window.api.profiles.allWorlds().then(setWorlds).catch(() => setWorlds([]))
    return off
  }, [])
  useEffect(() => { const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); addEventListener('keydown', h); return () => removeEventListener('keydown', h) }, [onClose])

  const info = versions?.find(v => v.id === version)
  const latest = versions?.find(v => v.type === 'release')?.id
  const shown = useMemo(() => (versions ?? []).filter(v => (snapshots || v.type === 'release' || v.id === version) && (loader === 'vanilla' || v.fabric) && v.id.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 150), [versions, snapshots, query, loader, version])
  useEffect(() => { if (info && !info.fabric) setLoader('vanilla') }, [info])
  useEffect(() => { if (loader === 'fabric' && info && !info.fabric) setLoader('vanilla') }, [loader, info])

  const toggle = (w: AnyWorld) => setPicked(s => { const n = new Set(s); const k = worldKey(w); if (n.has(k)) n.delete(k); else n.add(k); return n })
  const finalName = name.trim() || `${loader === 'fabric' ? 'Fabric' : 'Vanilla'} ${version}`

  const create = async () => {
    setBusy(true); setError('')
    try {
      const p = await window.api.profiles.create({ name: finalName.slice(0, 32), mcVersion: version, loader })
      const picks = worlds.filter(w => picked.has(worldKey(w))).map(w => ({ profileId: w.profileId, name: w.name }))
      if (picks.length) { try { await window.api.profiles.copyWorlds(p.id, picks) } catch (e) { setError(`Version created, but worlds could not be copied: ${clean(e)}`); setBusy(false); onCreated(p); return } }
      onCreated(p)
    } catch (e) { setError(clean(e)); setBusy(false); setStep(1) }
  }
  const next = () => { if (worlds.length > 0) setStep(2); else void create() }

  const seg = (v: 'vanilla' | 'fabric', title: string, disabled = false) => (
    <button key={v} type="button" disabled={disabled} data-on={loader === v} onClick={() => setLoader(v)} className="tab-px disabled:cursor-not-allowed disabled:opacity-30">{title}</button>)

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-black/75 p-4 backdrop-blur-sm" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={step === 1 ? 'Choose a version' : 'Copy worlds'}
        className="flex max-h-[min(700px,94vh)] w-[min(840px,96vw)] flex-col rounded-2xl border border-line bg-[#101310] shadow-[0_30px_100px_rgba(0,0,0,.85)]" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b-2 border-line px-6 py-4">
          <h2 className="flex items-center gap-3 font-display text-2xl font-bold">{step === 1 ? <Layers size={24} className="text-accent" /> : <GlobeIcon />}{step === 1 ? 'Choose a Version' : 'Copy Worlds'}</h2>
          <button aria-label="Close" onClick={onClose} className="btn-dark h-10 w-10 !min-h-0 !px-0"><X size={17} /></button>
        </div>

        {step === 1 ? (
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 py-5">
            <div className="flex items-center gap-2">{seg('vanilla', 'Vanilla')}{seg('fabric', 'Fabric', !info?.fabric)}
              <span className="ml-2 text-xs text-white/40">{loader === 'fabric' ? 'Lets you install mods.' : 'Plain Minecraft, no mods.'}</span></div>

            <div className="relative h-[200px] shrink-0 overflow-hidden rounded-2xl border border-line">
              <img src={bannerFor(version || '1.21')} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent" />
              {version && art(version) && <img src={art(version)} alt="" draggable={false} className="absolute bottom-4 right-5 h-[120px] w-[120px] rounded-2xl border-2 border-white/30 object-cover shadow-2xl" />}
              <div className="absolute bottom-4 left-5">
                <div className="font-display text-5xl font-bold leading-none text-white drop-shadow-[0_3px_0_rgba(0,0,0,.6)]">{version || '-'}</div>
                <div className="mt-2 flex items-center gap-2 text-xs font-bold">
                  {version && version === latest && <span className="rounded-md bg-accent px-2 py-0.5 text-accent-ink">Latest release</span>}
                  {info?.type === 'snapshot' && <span className="bg-amber-400 px-2 py-0.5 text-black">Snapshot</span>}
                  {info && <span className="text-white/70">{fmtDate(info.releaseTime)}</span>}
                </div>
              </div>
            </div>

            <div>
              <button type="button" onClick={() => setListOpen(o => !o)} aria-expanded={listOpen} className="flex h-12 w-full items-center justify-between border-2 border-line bg-black/30 px-4 text-left font-semibold transition hover:border-accent/60">
                <span>Other versions</span><ChevronDown size={18} className={`text-white/60 transition-transform ${listOpen ? 'rotate-180' : ''}`} />
              </button>
              {listOpen && (
                <div className="mt-2 flex h-[260px] flex-col border-2 border-line bg-black/40">
                  <div className="flex items-center gap-3 border-b-2 border-line p-2">
                    <div className="relative min-w-0 flex-1"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/35" />
                      <input autoFocus className="h-9 w-full border-2 border-line bg-black/40 pl-9 pr-3 text-sm placeholder:text-white/30 focus:border-accent focus:outline-none" placeholder="Search, like 1.8.9" value={query} onChange={e => setQuery(e.target.value)} /></div>
                    <label className="flex items-center gap-2 text-xs text-white/60">Snapshots <Toggle on={snapshots} onChange={setSnapshots} label="Show snapshots" /></label>
                  </div>
                  <div className="min-h-0 flex-1 overflow-y-auto p-1.5" role="listbox" aria-label="Minecraft versions">
                    {loadError ? <div className="p-4 text-sm text-rose-300">{loadError} <button className="ml-2 underline" onClick={load}>Try again</button></div>
                      : !versions ? <div className="p-5 text-sm text-white/40">Loading versions…</div>
                        : shown.length === 0 ? <div className="p-5 text-sm text-white/40">No versions match your search.</div>
                          : shown.map(v => (
                            <button key={v.id} type="button" role="option" aria-selected={v.id === version} onClick={() => { setVersion(v.id); setListOpen(false); setQuery('') }}
                              className={`flex w-full items-center gap-3 border-2 px-2 py-1.5 text-left text-sm transition ${v.id === version ? 'border-accent/70 bg-accent/10 text-white' : 'border-transparent text-white/70 hover:bg-white/[.05] hover:text-white'}`}>
                              <span className="min-w-0 flex-1 px-1"><span className="block truncate font-display font-bold">{v.id}</span><span className="block text-[11px] text-white/35">{fmtDate(v.releaseTime)}</span></span>
                              {v.id === latest && <span className="bg-accent px-1.5 py-0.5 text-[10px] font-bold uppercase text-accent-ink">Latest</span>}
                              {v.type === 'snapshot' && <span className="bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-200">Snapshot</span>}
                              {v.id === version && <Check size={16} className="text-accent" />}
                            </button>))}
                  </div>
                </div>)}
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-[.16em] text-white/45" htmlFor="pname">Name <span className="font-normal normal-case tracking-normal text-white/25">· optional</span></label>
              <input id="pname" className="h-11 w-full border-2 border-line bg-black/30 px-4 text-sm placeholder:text-white/25 focus:border-accent focus:outline-none" placeholder={finalName} maxLength={32} value={name} onChange={e => setName(e.target.value)} />
            </div>
            {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
            <p className="mb-3 text-sm text-white/50">Pick worlds from your other versions to copy into <span className="font-bold text-white/80">{finalName}</span>. Copies are separate, so the originals stay untouched.</p>
            <div className="flex flex-col gap-2">
              {worlds.map(w => {
                const on = picked.has(worldKey(w))
                return (
                  <button key={worldKey(w)} type="button" role="checkbox" aria-checked={on} onClick={() => toggle(w)}
                    className={`flex items-center gap-3 border-2 bg-[#171b14] px-3 py-2.5 text-left transition ${on ? 'border-accent/80' : 'border-line hover:border-[#47513c]'}`}>
                    <span className={`grid h-5 w-5 shrink-0 place-items-center border-2 ${on ? 'border-accent bg-accent text-accent-ink' : 'border-white/30'}`}>{on && <Check size={13} strokeWidth={3} />}</span>
                    {w.icon ? <img src={w.icon} alt="" className="h-10 w-10 shrink-0 object-cover" style={{ imageRendering: 'pixelated' }} /> : <img src={bannerFor(w.mcVersion)} alt="" className="h-10 w-10 shrink-0 object-cover" />}
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">{plain(w.name)}<span className="font-normal text-white/45"> - {w.profileName} · {w.mcVersion}</span></span>
                    <span className="shrink-0 text-sm text-white/55">{fmtSize(w.size)}</span>
                  </button>)
              })}
            </div>
            {error && <p role="alert" className="mt-3 text-sm text-rose-300">{error}</p>}
          </div>
        )}

        <div className="flex items-center justify-between border-t-2 border-line px-6 py-4">
          {step === 1
            ? <button className="btn-gray h-11 px-5" onClick={onClose}><ArrowLeft size={16} />Cancel</button>
            : <button className="btn-gray h-11 px-5" onClick={() => setStep(1)} disabled={busy}><ArrowLeft size={16} />Back</button>}
          {step === 1
            ? <button disabled={!version || busy} onClick={next} className="btn-green h-11 min-w-[150px] px-7">{worlds.length > 0 ? 'Next' : busy ? 'Creating…' : 'Create version'}</button>
            : <button disabled={busy} onClick={() => void create()} className="btn-green h-11 min-w-[170px] px-7">{busy ? 'Creating…' : picked.size ? `Create + copy ${picked.size}` : 'Create version'}</button>}
        </div>
      </div>
    </div>
  )
}

function GlobeIcon() {
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-accent"><circle cx="12" cy="12" r="10" /><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20" /></svg>
}
