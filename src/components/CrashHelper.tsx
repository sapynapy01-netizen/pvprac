import { useState } from 'react'
import { Check, FolderOpen, X } from 'lucide-react'
import type { CrashAnalysis, CrashDiagnosis } from '@shared/types'

const clean = (e: unknown) => (e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
const SEV: Record<string, string> = { high: 'border-red-400/40 bg-red-500/10 text-red-200', medium: 'border-amber-400/40 bg-amber-500/10 text-amber-100', low: 'border-white/15 bg-white/[0.05] text-white/70' }
const SEV_LABEL: Record<string, string> = { high: 'Likely cause', medium: 'Possible cause', low: 'Note' }

function Diagnosis({ d, profileId, onApplied }: { d: CrashDiagnosis; profileId: string; onApplied: () => void }) {
  const [choice, setChoice] = useState(() => d.fixes.find(f => f.recommended)?.id ?? d.fixes[0]?.id ?? '')
  const [self, setSelf] = useState(false)
  const [evidence, setEvidence] = useState(false)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState('')
  const [err, setErr] = useState('')

  const apply = async () => {
    const fix = d.fixes.find(f => f.id === choice)
    if (!fix) return
    setBusy(true); setErr(''); setResult('')
    try { const r = await window.api.crash.apply(profileId, fix); setResult(r.message); onApplied() }
    catch (e) { setErr(clean(e)) } finally { setBusy(false) }
  }
  const many = d.fixes.length > 1
  const picked = d.fixes.find(f => f.id === choice)

  return (
    <article className="rounded-lg border border-white/12 bg-[#171717] p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-lg font-semibold leading-tight text-white">{d.title}</h3>
          <p className="mt-1 text-sm leading-relaxed text-white/70">{d.summary}</p>
        </div>
        <span className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${SEV[d.severity] ?? SEV.low}`}>{SEV_LABEL[d.severity] ?? 'Note'}</span>
      </div>

      {d.evidence.length > 0 && (
        <div className="mt-2">
          <button onClick={() => setEvidence(e => !e)} className="text-xs text-white/45 underline-offset-2 hover:text-white hover:underline">{evidence ? 'Hide' : 'Show'} what I found in the log</button>
          {evidence && <pre className="mt-1.5 max-h-32 select-text overflow-auto whitespace-pre-wrap rounded-lg border border-line bg-black/40 p-2 text-[11px] leading-relaxed text-white/70">{d.evidence.join('\n')}</pre>}
        </div>
      )}

      {result ? (
        <p role="status" className="mt-3 flex items-start gap-2 rounded-lg border border-emerald-400/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200"><Check size={16} className="mt-0.5 shrink-0" />{result}</p>
      ) : (
        <>
          {d.fixes.length > 0 && !self && (
            <div className="mt-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-white/45">{many ? 'Choose a fix' : 'Fix'}</div>
              <ul className="mt-2 space-y-1.5">
                {d.fixes.map(f => (
                  <li key={f.id}>
                    <label className={`flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 transition ${choice === f.id ? 'border-white/40 bg-white/[0.09]' : 'border-white/10 bg-white/[0.03] hover:border-white/25'}`}>
                      {many && <input type="radio" name={`fix-${d.id}`} className="mt-1" checked={choice === f.id} onChange={() => setChoice(f.id)} />}
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-white">{f.label}{f.recommended && <span className="ml-2 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-emerald-300">Recommended</span>}</span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-white/55">{f.detail}</span>
                      </span>
                    </label>
                  </li>))}
              </ul>
            </div>
          )}
          {err && <p role="alert" className="mt-2 rounded-lg border border-red-400/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">{err}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {d.fixes.length > 0 && !self && <button disabled={busy || !picked} onClick={() => void apply()} className="btn-green h-10 rounded-lg px-4 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Fixing…' : many ? 'Apply selected fix' : 'Fix it for me'}</button>}
            <button onClick={() => setSelf(s => !s)} className="btn-dark h-10 rounded-lg px-4 text-sm">{self ? (d.fixes.length > 0 ? 'Back to automatic fixes' : 'Hide steps') : "I'll fix it myself"}</button>
          </div>
          {(self || d.fixes.length === 0) && d.manual.length > 0 && (
            <ol className="mt-3 list-decimal space-y-1.5 rounded-lg border border-line bg-white/[0.04] py-3 pl-8 pr-3 text-sm text-white/75">
              {d.manual.map((m, i) => <li key={i}>{m}</li>)}
            </ol>
          )}
        </>
      )}
    </article>
  )
}

/** Shown when the game crashes (or when the player asks from the Logs tab). Nothing is changed until a fix is chosen. */
export function CrashHelper({ analysis, onClose, onPlayAgain }: { analysis: CrashAnalysis; onClose: () => void; onPlayAgain: (profileId: string) => void }) {
  const [changed, setChanged] = useState(false)
  const none = analysis.diagnoses.length === 0
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-6 backdrop-blur-sm" onClick={onClose}>
      <div role="dialog" aria-label="Crash helper" className="flex max-h-[88vh] w-[680px] max-w-full flex-col rounded-lg border border-white/15 bg-[#0f0f0f] p-5 shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold uppercase tracking-wider text-white/45">Crash helper</div>
            <h2 className="truncate font-display text-2xl font-semibold">{none ? 'No problems found' : analysis.crashed ? `${analysis.profileName} crashed` : `Problems found in ${analysis.profileName}`}</h2>
          </div>
          <button onClick={onClose} aria-label="Close" className="btn-dark flex h-9 w-9 items-center justify-center rounded-lg"><X size={16} /></button>
        </div>
        {!none && <p className="mt-1 text-sm text-white/55">I read the game log{analysis.report ? ' and the crash report' : ''}. Pick a fix, or do it yourself. Nothing changes until you press a button.</p>}
        <div className="mt-4 min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
          {none && <p className="rounded-lg border border-line bg-white/[0.04] p-4 text-sm text-white/65">The latest log doesn't show anything wrong. If the game still misbehaves, use Upload and copy link in the Logs tab to share the log.</p>}
          {analysis.diagnoses.map(d => <Diagnosis key={d.id} d={d} profileId={analysis.profileId} onApplied={() => setChanged(true)} />)}
        </div>
        <div className="mt-4 flex items-center justify-end gap-2">
          {analysis.report && <button onClick={() => void window.api.openPath(analysis.report as string)} className="btn-dark flex h-10 items-center gap-2 rounded-lg px-4 text-sm"><FolderOpen size={15} />Open crash report</button>}
          <div className="flex-1" />
          <button onClick={onClose} className="btn-dark h-10 rounded-lg px-4 text-sm">Close</button>
          <button onClick={() => { onPlayAgain(analysis.profileId); onClose() }} className="btn-green h-10 rounded-lg px-5 text-sm font-semibold text-white">{changed ? 'Play again' : 'Try again'}</button>
        </div>
      </div>
    </div>
  )
}
