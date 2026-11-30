import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Download, FolderPlus, Layers, Search, SlidersHorizontal, Trash2, X } from 'lucide-react'
import type { BrowseHit, InstalledItem, Profile, ProjectType } from '@shared/types'
import { ProfileIcon } from '../components/ProfileIcon'
import { ModInstallDialog } from '../components/ModInstallDialog'

const TYPES: { id: ProjectType; label: string; singular: string }[] = [
  { id: 'mod', label: 'Mods', singular: 'mods' },
  { id: 'modpack', label: 'Modpacks', singular: 'modpacks' },
  { id: 'resourcepack', label: 'Resource Packs', singular: 'resource packs' },
  { id: 'shader', label: 'Shader Packs', singular: 'shader packs' }
]
const FILTERS: Record<ProjectType, { heading: string; values: string[] }[]> = {
  mod: [{ heading: 'Category', values: ['adventure','cursed','decoration','economy','equipment','food','magic','management','minigame','mobs','optimization','social','storage','technology','transportation','utility'] }],
  modpack: [{ heading: 'Modpack style', values: ['adventure','challenging','combat','kitchen-sink','lightweight','magic','multiplayer','optimization','quests','hardcore','skyblock','technology'] }],
  resourcepack: [
    { heading: 'Resolution', values: ['8x','16x','32x','64x','128x','256x','512x','1024x'] },
    { heading: 'Style', values: ['realistic','simplistic','themed','vanilla-like','modded'] },
    { heading: 'Category', values: ['combat','decoration','environment','gui','items','locale','models','simplistic'] }
  ],
  shader: [
    { heading: 'Style', values: ['realistic','vanilla-like','semi-realistic','fantasy','cartoon','cursed','complementary','reimagined'] },
    { heading: 'Performance', values: ['potato','low','medium','high','extreme'] }
  ]
}
const fmt = (n: number) => n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(n)
const clean = (e: unknown) => (e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')

export function Browse({ profiles, profileId, onProfile, onInstalled, seed = '' }: { profiles: Profile[]; profileId: string; onProfile: (id: string) => void; onInstalled: (id: string) => void; seed?: string }) {
  const profile = profiles.find(p => p.id === profileId) ?? profiles[0]
  const [type, setType] = useState<ProjectType>('mod')
  const [query, setQuery] = useState(seed)
  const [category, setCategory] = useState('')
  const [hits, setHits] = useState<BrowseHit[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [installed, setInstalled] = useState<InstalledItem[]>([])
  const [working, setWorking] = useState<Set<string>>(new Set())
  const [note, setNote] = useState('')
  const [listOpen, setListOpen] = useState(false)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [review, setReview] = useState<BrowseHit | null>(null)
  const seq = useRef(0)
  const noMods = type === 'mod' && profile.loader === 'vanilla'
  const activeFilters = FILTERS[type]
  const installedCount = useMemo(() => installed.filter(i => i.type === type).length, [installed, type])

  const refreshInstalled = useCallback(() => window.api.browse.installed(profile.id).then(setInstalled), [profile.id])
  useEffect(() => { void refreshInstalled() }, [refreshInstalled])

  const run = useCallback(async (offset = 0) => {
    if (noMods) { setHits([]); setTotal(0); return }
    const my = ++seq.current; setLoading(true); setError('')
    try {
      const r = await window.api.browse.search({ query, type, profileId: profile.id, category: category || undefined, offset })
      if (my !== seq.current) return
      setHits(h => (offset ? [...h, ...r.hits] : r.hits)); setTotal(r.total)
    } catch (e) { if (my === seq.current) setError(clean(e)) } finally { if (my === seq.current) setLoading(false) }
  }, [query, type, profile.id, category, noMods])
  useEffect(() => { const t = setTimeout(() => void run(0), query ? 300 : 0); return () => clearTimeout(t) }, [run, query])

  const install = async (ref: string, title: string) => {
    // Mods go through the install helper (required mods, compatibility); other content installs straight away.
    if (type === 'mod') { const h = hits.find(x => x.id === ref); if (h) { setNote(''); setReview(h); return } }
    setWorking(w => new Set(w).add(ref)); setNote('')
    try {
      const done = await window.api.browse.install({ ref, type, profileId: profile.id })
      setNote(type === 'modpack'
        ? `Downloaded ${title} to this profile's Modpacks folder. Open the profile folder to find the .mrpack file.`
        : done.length === 0 ? `${title} is already installed.` : `Installed ${title}${done.length > 1 ? ` and ${done.length - 1} required ${done.length === 2 ? 'dependency' : 'dependencies'}` : ''}.`)
      await refreshInstalled()
    } catch (e) { setNote(clean(e)) } finally { setWorking(w => { const n = new Set(w); n.delete(ref); return n }) }
  }
  const isInstalled = (h: BrowseHit) => installed.some(i => i.id === h.id && i.type === type)
  const uninstall = async (it: InstalledItem) => {
    if (confirmId !== it.id) { setConfirmId(it.id); return }
    setConfirmId(null)
    try { await window.api.browse.remove(profile.id, it.id); setNote(`Removed ${it.title}.`); await refreshInstalled() }
    catch (e) { setNote(clean(e)) }
  }
  const TYPE_LABEL: Record<string, string> = { mod: 'Mod', modpack: 'Modpack', resourcepack: 'Resource pack', shader: 'Shader' }

  const openMods = async () => {
    try { const err = await window.api.profiles.openModsFolder(profile.id); if (err) setNote(err) }
    catch (e) { setNote(clean(e)) }
  }

  return (
    <div className="flex h-full flex-col p-7">
      <div className="flex items-center gap-4">
        <div><h1 className="font-display text-4xl font-semibold">{type === 'shader' ? 'Shader Packs' : TYPES.find(t => t.id === type)!.label}</h1><p className="mt-1 text-xs text-mist/45">Discover content for your Minecraft profile</p></div>
        <div className="flex-1" />
        <button onClick={() => onInstalled(profile.id)} className="btn-dark flex h-9 shrink-0 items-center gap-2 rounded-lg border border-accent/40 px-4 text-sm font-semibold text-white hover:border-accent"><Layers size={17} />Mods Installed{installed.length > 0 && <span className="rounded-md bg-white/15 px-1.5 text-xs">{installed.length}</span>}</button>
        {type === 'mod' && <button onClick={() => void openMods()} className="btn-dark flex h-9 shrink-0 items-center gap-2 rounded-lg border border-accent/40 px-4 text-sm font-semibold text-white hover:border-accent"><FolderPlus size={17} />Add Your Own Mods</button>}
        <div className="relative w-80"><Search size={16} className="absolute left-3.5 top-3.5 text-mist/45" /><input className="btn-dark h-9 w-full rounded-lg pl-10 pr-3 text-sm placeholder:text-mist/40 focus:border-accent" placeholder={`Search ${TYPES.find(t => t.id === type)!.singular}`} value={query} onChange={e => setQuery(e.target.value)} /></div>
      </div>

      <div className="mt-5 grid grid-cols-4 gap-2 rounded-lg border border-line bg-night p-1.5">
        {TYPES.map(t => <button key={t.id} onClick={() => { setType(t.id); setCategory(''); setNote('') }} className={`h-10 rounded-lg text-sm font-semibold transition-colors ${type === t.id ? 'border border-accent/80 bg-accent/20 text-white shadow-inner' : 'border border-transparent text-mist/70 hover:bg-white/[0.04] hover:text-white'}`}>{t.label}</button>)}
      </div>
      {note && <p role="status" className="mt-3 rounded-lg border border-line bg-white/[0.04] px-3 py-2 text-sm text-mist/75">{note}</p>}

      <div className="mt-5 flex min-h-0 flex-1 gap-5">
        <aside className="w-64 shrink-0 overflow-y-auto rounded-lg border border-line bg-night p-4">
          <div className="flex items-center gap-2"><SlidersHorizontal size={17} className="text-accent" /><h2 className="font-display text-xl font-semibold">Filters</h2></div>
          <div className="mt-4 text-xs font-semibold uppercase tracking-wider text-mist/45">Install into</div>
          <span className="btn-dark mt-2 flex items-center gap-2 rounded-lg py-1 pl-2"><ProfileIcon profile={profile} size={22} />
            <select aria-label="Target profile" className="w-full bg-transparent py-1.5 pr-2 text-sm text-mist outline-none" value={profile.id} onChange={e => onProfile(e.target.value)}>
              {profiles.map(p => <option key={p.id} value={p.id} className="bg-night">{p.name}</option>)}
            </select></span>
          <div className="mt-5 text-xs font-semibold uppercase tracking-wider text-mist/45">Game version</div>
          <div className="mt-2 rounded-lg border border-line bg-white/[0.045] px-3 py-2 text-sm">{profile.mcVersion}</div>
          {type === 'mod' && <><div className="mt-5 text-xs font-semibold uppercase tracking-wider text-mist/45">Active mod loader</div><div className="mt-2 rounded-lg border border-line bg-white/[0.045] px-3 py-2 text-sm capitalize">{profile.loader}</div></>}
          {activeFilters.map(group => <section key={group.heading} className="mt-5 border-t border-white/10 pt-4"><h3 className="mb-2 text-sm font-semibold">{group.heading}</h3><div className="flex flex-col gap-1.5">
            {group.values.map(c => <label key={c} className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-1 text-xs capitalize text-mist/75 hover:bg-white/5"><input type="checkbox" checked={category === c} onChange={e => setCategory(e.target.checked ? c : '')} className="accent-[rgb(var(--accent))]" />{c.replaceAll('-', ' ')}</label>)}
          </div></section>)}
          <div className="mt-5 border-t border-white/10 pt-4 text-xs text-mist/45">{installedCount} installed in this category</div>
        </aside>

        <div className="min-w-0 flex-1 overflow-y-auto pr-1">
          <div className="mb-4 flex items-center gap-3"><span className="btn-dark rounded-lg px-3 py-2 text-sm">Relevance</span><span className="btn-dark rounded-lg px-3 py-2 text-sm">20 per page</span><span className="text-xs text-mist/45">{total.toLocaleString()} results</span><div className="flex-1"/><span className="text-xs text-mist/45">{hits.length ? `Showing ${hits.length} of ${total.toLocaleString()}` : ''}</span></div>
          {noMods ? <p className="py-10 text-center text-mist/50">Mods need Fabric. Create a Fabric version, or browse modpacks, resource packs, and shaders.</p>
            : error ? <p role="alert" className="py-6 text-red-400">{error} <button className="underline" onClick={() => void run(0)}>Try again</button></p>
            : <ul className="space-y-3">
                {hits.map(h => (
                  <li key={h.id} className="flex items-center gap-5 rounded-lg border border-line bg-night p-4 transition-colors hover:border-white/20">
                    {h.icon ? <img src={h.icon} alt="" className="h-16 w-16 shrink-0 rounded-lg bg-pond object-cover" /> : <div className="h-16 w-16 shrink-0 rounded-lg bg-pond" />}
                    <div className="min-w-0 flex-1"><div className="truncate font-display text-2xl font-semibold leading-tight">{h.title} <span className="font-sans text-xs font-normal text-mist/45">by {h.author}</span></div><p className="mt-1 line-clamp-2 text-sm text-mist/65">{h.description}</p></div>
                    <div className="flex shrink-0 flex-col items-end gap-2"><button disabled={working.has(h.id) || isInstalled(h)} onClick={() => void install(h.id, h.title)} aria-label={`${type === 'modpack' ? 'Download' : 'Install'} ${h.title}`} className="btn-green flex h-[46px] w-36 items-center justify-center gap-2 rounded-lg text-sm"><Download size={16} />{isInstalled(h) ? 'Downloaded' : working.has(h.id) ? 'Working…' : type === 'modpack' ? 'Download' : 'Install'}</button><span className="flex items-center gap-1 text-xs text-mist/50"><Download size={12}/>{fmt(h.downloads)}</span></div>
                  </li>))}
                {!loading && hits.length === 0 && <li className="py-10 text-center text-mist/50">Nothing found for Minecraft {profile.mcVersion}.</li>}
                {hits.length > 0 && hits.length < total && <li className="py-3 text-center"><button className="btn-dark h-10 rounded-lg px-6 text-sm" onClick={() => void run(hits.length)}>Show more</button></li>}
                {loading && <li className="py-4 text-center text-sm text-mist/45">Loading…</li>}
              </ul>}
        </div>
      </div>
      {review && <ModInstallDialog profile={profile} projectId={review.id} title={review.title} icon={review.icon} onClose={() => setReview(null)} onDone={m => { setReview(null); setNote(m); void refreshInstalled() }} />}
      {listOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-6 backdrop-blur-sm" onClick={() => setListOpen(false)}>
          <div className="flex max-h-[80vh] w-[560px] max-w-full flex-col rounded-lg border border-white/15 bg-[#101013] p-5 shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center gap-3">
              <div className="flex-1"><h2 className="font-display text-2xl font-semibold">Mods Installed</h2><p className="text-xs text-mist/45">{installed.length} item{installed.length === 1 ? '' : 's'} in {profile.name}</p></div>
              <button onClick={() => setListOpen(false)} aria-label="Close" className="btn-dark flex h-9 w-9 items-center justify-center rounded-lg"><X size={16} /></button>
            </div>
            <ul className="mt-4 flex-1 space-y-2 overflow-y-auto pr-1">
              {installed.length === 0 && <li className="rounded-lg border border-line bg-white/[0.04] p-4 text-center text-sm text-mist/50">Nothing installed yet.</li>}
              {installed.map(it => (
                <li key={`${it.type}:${it.id}`} className="flex items-center gap-3 rounded-lg border border-line bg-[#17171b] px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-white">{it.title}</div>
                    <div className="truncate text-xs text-mist/45">{TYPE_LABEL[it.type] ?? it.type}{it.version ? ` · ${it.version}` : ''}{it.dep ? ' · dependency' : ''}{it.manual ? ' · added by you' : ''}</div>
                  </div>
                  <button onClick={() => void uninstall(it)} onBlur={() => setConfirmId(null)} aria-label={`Uninstall ${it.title}`}
                    className={`flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition ${confirmId === it.id ? 'border-red-400 bg-red-500/80 text-white' : 'border-white/15 bg-white/[0.07] text-white/80 hover:border-red-400 hover:text-red-300'}`}>
                    <Trash2 size={15} />{confirmId === it.id ? 'Confirm' : ''}
                  </button>
                </li>))}
            </ul>
            {note && <p className="mt-3 text-xs text-mist/60">{note}</p>}
          </div>
        </div>
      )}
    </div>
  )
}
