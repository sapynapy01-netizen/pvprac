import { useEffect, useMemo, useState } from 'react'
import { track } from '../lib/quests'
import { Check, X } from 'lucide-react'
import type { ModPlan, ModVersion, PlanDep, Profile } from '@shared/types'

const clean = (e: unknown) => (e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
const fmtDate = (iso: string) => { try { return new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) } catch { return '' } }
const LEVEL: Record<string, string> = {
  danger: 'border-red-400/50 bg-red-500/10 text-red-200',
  warn: 'border-amber-400/45 bg-amber-500/10 text-amber-100',
  info: 'border-white/15 bg-white/[0.05] text-white/70'
}
const LEVEL_TAG: Record<string, string> = { danger: 'Problem', warn: 'Heads up', info: 'Note' }

function Icon({ url, title, size = 36 }: { url: string | null; title: string; size?: number }) {
  return url
    ? <img src={url} alt="" style={{ width: size, height: size }} className="shrink-0 rounded-lg bg-white/5 object-cover" onError={e => { (e.currentTarget as HTMLImageElement).style.visibility = 'hidden' }} />
    : <div style={{ width: size, height: size }} className="grid shrink-0 place-items-center rounded-lg bg-white/10 text-sm font-semibold text-white/60">{title.slice(0, 1).toUpperCase()}</div>
}

function DepRow({ d, on, toggle }: { d: PlanDep; on: boolean; toggle: () => void }) {
  const done = d.status === 'installed'
  return (
    <li className="flex items-center gap-3 rounded-lg border border-line bg-[#17171b] px-3 py-2.5">
      <Icon url={d.icon} title={d.title} size={32} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold text-white">{d.title}{d.optional && <span className="ml-2 text-xs font-normal text-white/40">optional</span>}</div>
        <div className="truncate text-xs text-white/45">{d.note ?? (done ? 'Already added to this profile.' : d.status === 'disabled' ? 'Added, but switched off.' : 'Not in this profile yet.')}</div>
      </div>
      {done
        ? <span className="flex shrink-0 items-center gap-1 rounded-md border border-emerald-400/30 bg-emerald-500/10 px-2 py-1 text-xs font-semibold text-emerald-300"><Check size={13} />Already added</span>
        : <label className="flex shrink-0 cursor-pointer items-center gap-2 rounded-md border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10">
            <input type="checkbox" checked={on} onChange={toggle} />{d.status === 'disabled' ? 'Switch on' : 'Add it'}
          </label>}
    </li>
  )
}

/**
 * Reviews a mod install, upgrade or downgrade before anything changes: required mods (already added or missing),
 * and warnings about what the chosen version could break. With `pickVersion` it first lists the mod's versions.
 * When there is nothing to review (no requirements, no warnings) a plain install just goes through.
 */
export function ModInstallDialog({ profile, projectId, title, icon, pickVersion = false, onClose, onDone }: {
  profile: Profile; projectId: string; title: string; icon?: string | null; pickVersion?: boolean
  onClose: () => void; onDone: (message: string) => void
}) {
  const [versions, setVersions] = useState<ModVersion[] | null>(null)
  const [installedId, setInstalledId] = useState<string | null>(null)
  const [versionId, setVersionId] = useState<string | undefined>(undefined)
  const [plan, setPlan] = useState<ModPlan | null>(null)
  const [add, setAdd] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState('')
  const [showAll, setShowAll] = useState(false)

  // 1) the version list (only when the player is choosing a version)
  useEffect(() => {
    if (!pickVersion) return
    let live = true
    void Promise.all([window.api.browse.versions({ ref: projectId, profileId: profile.id }), window.api.browse.installed(profile.id)])
      .then(([v, inst]) => { if (!live) return; setVersions(v); setInstalledId(inst.find(i => i.id === projectId)?.version ?? null) })
      .catch(e => live && setErr(clean(e)))
    return () => { live = false }
  }, [pickVersion, projectId, profile.id])

  // 2) the review of one version (or of the newest, for a plain install)
  const review = async (vid?: string) => {
    setLoading(true); setErr(''); setVersionId(vid)
    try {
      const p = await window.api.browse.plan({ ref: projectId, profileId: profile.id, versionId: vid })
      setPlan(p)
      setAdd(new Set(p.deps.filter(d => d.status !== 'installed' && !d.optional).map(d => d.id)))
      if (!pickVersion && !p.needsReview) { await install(p, new Set(), vid); return }
    } catch (e) { setErr(clean(e)) } finally { setLoading(false) }
  }
  useEffect(() => { if (!pickVersion) void review() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const install = async (p: ModPlan, chosen: Set<string>, vid?: string) => {
    setBusy(true); setErr('')
    try {
      const deps = p.deps.filter(d => chosen.has(d.id) && d.status === 'missing').map(d => d.id)
      const enable = p.deps.filter(d => chosen.has(d.id) && d.status === 'disabled').map(d => d.id)
      const done = await window.api.browse.install({ ref: projectId, type: 'mod', profileId: profile.id, versionId: vid ?? p.version.id, deps, enable })
      track('mod')
      const extra = done.length - 1
      onDone(`${p.direction === 'downgrade' ? 'Downgraded' : p.direction === 'upgrade' ? 'Upgraded' : 'Installed'} ${p.project.title} ${p.version.number}${extra > 0 ? ` and added ${extra} required mod${extra === 1 ? '' : 's'}` : ''}${enable.length ? `, switched on ${enable.length}` : ''}.`)
    } catch (e) { setErr(clean(e)); setBusy(false) }
  }

  const required = plan?.deps.filter(d => !d.optional) ?? []
  const optional = plan?.deps.filter(d => d.optional) ?? []
  const have = required.filter(d => d.status === 'installed')
  const need = required.filter(d => d.status !== 'installed')
  const skippedNeeded = need.filter(d => !add.has(d.id))
  const danger = plan?.warnings.some(w => w.level === 'danger') ?? false
  const verb = !plan ? 'Install' : plan.direction === 'downgrade' ? 'Downgrade' : plan.direction === 'upgrade' ? 'Upgrade' : plan.direction === 'same' ? 'Reinstall' : 'Install'
  const toggle = (id: string) => setAdd(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const shownVersions = useMemo(() => (versions ?? []).filter(v => showAll || v.type === 'release'), [versions, showAll])
  const summary = useMemo(() => {
    if (required.length === 0) return ''
    if (need.length === 0) return required.length === 1 ? `${required[0].title} is required and is already added.` : 'Everything this mod needs is already added to this profile.'
    const addedNames = have.map(d => d.title)
    const lead = have.length ? `${addedNames.join(' and ')} ${have.length === 1 ? 'is' : 'are'} already added. ` : ''
    return `${lead}You only need to add ${need.map(d => d.title).join(' and ')}.`
  }, [required.length, need.length, have.length]) // eslint-disable-line react-hooks/exhaustive-deps

  const showList = pickVersion && !plan && !loading
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 p-6 backdrop-blur-sm" onClick={() => !busy && onClose()}>
      <div role="dialog" aria-label={`${verb} ${title}`} className="flex max-h-[86vh] w-[620px] max-w-full flex-col rounded-lg border border-white/15 bg-[#101013] p-5 shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-3">
          <Icon url={plan?.project.icon ?? icon ?? null} title={title} size={44} />
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-display text-2xl font-semibold">{plan ? `${verb} ${plan.project.title}` : pickVersion ? `Versions of ${title}` : `Checking ${title}`}</h2>
            <p className="truncate text-xs text-white/45">{profile.name} · Minecraft {profile.mcVersion} · {profile.loader}</p>
          </div>
          <button onClick={onClose} disabled={busy} aria-label="Close" className="btn-dark flex h-9 w-9 items-center justify-center rounded-lg"><X size={16} /></button>
        </div>

        {err && <p role="alert" className="mt-4 rounded-lg border border-red-400/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">{err}</p>}
        {(loading || (pickVersion && !versions && !err)) && <p className="py-10 text-center text-sm text-white/50">{pickVersion && !plan && !versions ? 'Loading versions…' : 'Checking what this needs…'}</p>}

        {/* version list */}
        {showList && versions && (
          <div className="mt-4 flex min-h-0 flex-1 flex-col">
            <div className="mb-2 flex items-center text-xs text-white/50">
              <span className="flex-1">{installedId ? `Installed: ${installedId}. ` : ''}Only versions that match Minecraft {profile.mcVersion} are listed.</span>
              <label className="flex cursor-pointer items-center gap-1.5"><input type="checkbox" checked={showAll} onChange={e => setShowAll(e.target.checked)} />Show beta and alpha</label>
            </div>
            <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
              {shownVersions.length === 0 && <li className="rounded-lg border border-line bg-white/[0.04] p-4 text-center text-sm text-white/50">No other versions for this Minecraft version.</li>}
              {shownVersions.map((v, i) => {
                const current = v.number === installedId
                return (
                  <li key={v.id}>
                    <button onClick={() => void review(v.id)} className="flex w-full items-center gap-3 rounded-lg border border-line bg-[#17171b] px-3 py-2.5 text-left transition hover:border-white/30">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-white">{v.number}{i === 0 && <span className="ml-2 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-emerald-300">Newest</span>}{current && <span className="ml-2 rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-white/80">Installed</span>}</div>
                        <div className="truncate text-xs text-white/45">{v.name} · {fmtDate(v.date)}</div>
                      </div>
                      <span className={`shrink-0 rounded-md border px-2 py-0.5 text-xs capitalize ${v.type === 'release' ? 'border-emerald-400/25 bg-emerald-500/10 text-emerald-300' : 'border-amber-400/30 bg-amber-500/10 text-amber-200'}`}>{v.type}</span>
                    </button>
                  </li>)
              })}
            </ul>
          </div>
        )}

        {/* review */}
        {plan && !loading && (
          <div className="mt-4 min-h-0 flex-1 overflow-y-auto pr-1">
            <div className="flex items-center gap-3 rounded-lg border border-line bg-white/[0.04] px-3 py-2.5 text-sm">
              <div className="min-w-0 flex-1">
                <div className="font-semibold">{plan.installed ? <>{plan.installed.version || 'Current'} <span className="text-white/40">→</span> {plan.version.number}</> : plan.version.number}</div>
                <div className="truncate text-xs text-white/45">{plan.version.name} · {fmtDate(plan.version.date)}{plan.version.file ? ` · ${plan.version.file}` : ''}</div>
              </div>
              <span className="rounded-md border border-white/15 bg-white/[0.06] px-2 py-0.5 text-xs capitalize text-white/70">{plan.version.type}</span>
            </div>

            {plan.warnings.length > 0 && (
              <ul className="mt-3 space-y-2">
                {plan.warnings.map((w, i) => <li key={i} className={`rounded-lg border px-3 py-2 text-sm ${LEVEL[w.level]}`}><span className="mr-2 text-[10px] font-semibold uppercase tracking-wide opacity-80">{LEVEL_TAG[w.level]}</span>{w.text}</li>)}
              </ul>
            )}

            {required.length > 0 && (
              <section className="mt-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-white/50">Required mods</h3>
                <p className="mt-1 text-sm text-white/70">{summary}</p>
                <ul className="mt-2 space-y-2">{required.map(d => <DepRow key={d.id} d={d} on={add.has(d.id)} toggle={() => toggle(d.id)} />)}</ul>
                {skippedNeeded.length > 0 && <p className="mt-2 rounded-lg border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-100">Without {skippedNeeded.map(d => d.title).join(' and ')} this mod will most likely stop the game from starting.</p>}
              </section>
            )}
            {optional.length > 0 && (
              <section className="mt-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-white/50">Optional extras</h3>
                <ul className="mt-2 space-y-2">{optional.map(d => <DepRow key={d.id} d={d} on={add.has(d.id)} toggle={() => toggle(d.id)} />)}</ul>
              </section>
            )}
            {required.length === 0 && optional.length === 0 && plan.warnings.length === 0 && <p className="mt-4 text-sm text-white/60">This mod doesn't need any other mods.</p>}
          </div>
        )}

        <div className="mt-4 flex items-center justify-end gap-2">
          {plan && pickVersion && <button disabled={busy} onClick={() => { setPlan(null); setErr('') }} className="btn-dark h-10 rounded-lg px-4 text-sm">Back</button>}
          <button disabled={busy} onClick={onClose} className="btn-dark h-10 rounded-lg px-4 text-sm">Cancel</button>
          {plan && (
            <button disabled={busy || plan.direction === 'same'} onClick={() => void install(plan, add, versionId)}
              className={`h-10 rounded-lg px-5 text-sm font-semibold text-white disabled:opacity-50 ${danger ? 'border border-red-400/60 bg-red-600 hover:bg-red-500' : 'btn-green'}`}>
              {busy ? 'Working…' : plan.direction === 'same' ? 'Already installed' : `${danger ? `${verb} anyway` : verb}${add.size > 0 ? ` + ${add.size} mod${add.size === 1 ? '' : 's'}` : ''}`}
            </button>)}
        </div>
      </div>
    </div>
  )
}
