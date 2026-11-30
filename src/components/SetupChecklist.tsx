import { useCallback, useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import type { LaunchState, Profile, PublicAccount, SetupStatus, Settings, SystemInfo } from '@shared/types'

interface Row { id: string; title: string; detail: string; done: boolean; required: boolean; action?: { label: string; run: () => void } }

/** "Good to go 4 / 5": what's ready for the selected profile, and a one-click way to fix whatever isn't. */
export function SetupChecklist({ profile, account, state, onSignIn, onOpenProfile }: {
  profile: Profile | null; account: PublicAccount | null; state?: LaunchState
  onSignIn: () => void; onSettings: () => void; onOpenProfile: (id: string) => void
}) {
  const [status, setStatus] = useState<SetupStatus | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [sys, setSys] = useState<SystemInfo | null>(null)
  const [preparing, setPreparing] = useState(false)
  const [open, setOpen] = useState(false)
  const setInstant = (on: boolean) => {
    setSettings(s => (s ? { ...s, instantLaunch: on } : s))
    void window.api.settings.set({ instantLaunch: on }).then(setSettings).catch(() => {})
  }

  const load = useCallback(() => {
    if (!profile) return
    void window.api.setup.status(profile.id).then(setStatus).catch(() => {})
    void window.api.settings.get().then(setSettings).catch(() => {})
  }, [profile?.id, profile?.mcVersion, profile?.loader]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load() }, [load, state?.stage])
  useEffect(() => { void window.api.system().then(setSys).catch(() => {}) }, [])
  // while "Prepare now" is running in the background, look again every few seconds
  useEffect(() => {
    if (!preparing) return
    const t = setInterval(load, 3000)
    const stop = setTimeout(() => setPreparing(false), 180_000)
    return () => { clearInterval(t); clearTimeout(stop) }
  }, [preparing, load])
  useEffect(() => { if (status?.gameReady && status.javaReady) setPreparing(false) }, [status])

  if (!profile) return null
  const ram = profile.ramMb ?? settings?.ramMb ?? 4096
  const total = sys?.totalMemMb ?? 0
  const ramOk = ram >= 2048 && (total === 0 || ram <= total * 0.75)
  const ramDetail = ram < 2048 ? `Only ${(ram / 1024).toFixed(1)} GB. Modded or newer versions need at least 2 GB.` : !ramOk ? `${(ram / 1024).toFixed(1)} GB is more than 75% of your PC's memory, which can slow or crash everything.` : `${(ram / 1024).toFixed(1)} GB for the game.`

  const rows: Row[] = [
    { id: 'account', title: 'Account', required: true, done: !!account, detail: account ? (account.type === 'msa' ? `Signed in as ${account.name}.` : `Playing offline as ${account.name}. Sign in with Microsoft to join online servers.`) : 'Sign in or add an offline name to play.', action: account ? undefined : { label: 'Add account', run: onSignIn } },
    { id: 'java', title: 'Java', required: true, done: !!status?.javaReady, detail: status?.javaReady ? `Java ${status.javaMajor ?? ''} is installed.` : 'Downloads by itself the first time you play. Prepare it now to skip that wait.', action: status && !status.javaReady ? { label: preparing ? 'Preparing…' : 'Prepare now', run: () => { setPreparing(true); void window.api.setup.prepare() } } : undefined },
    { id: 'files', title: 'Game files', required: true, done: !!status?.gameReady, detail: status?.gameReady ? `Minecraft ${profile.mcVersion} is downloaded and ready.` : `Minecraft ${profile.mcVersion} will download the first time. Prepare it now so Play is quick.`, action: status && !status.gameReady ? { label: preparing ? 'Preparing…' : 'Prepare now', run: () => { setPreparing(true); void window.api.setup.prepare() } } : undefined },
    { id: 'ram', title: 'Memory', required: true, done: ramOk, detail: ramDetail, action: ramOk ? undefined : { label: 'Change', run: () => onOpenProfile(profile.id) } },
  ]
  const need = rows.filter(r => r.required)
  const doneCount = need.filter(r => r.done).length
  const allGood = doneCount === need.length
  const shown = open || !allGood ? rows : []

  return (
    <section aria-label="Setup checklist" className="rounded-lg border border-white/[0.14] bg-[#101010]/80 p-4 backdrop-blur-md">
      <div className="flex items-center gap-3">
        <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-white/80">{allGood ? 'Good to go' : 'Getting ready'}</h2>
        <span className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${allGood ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300' : 'border-white/15 bg-white/[0.06] text-white/70'}`}>{doneCount} / {need.length}</span>
        <div className="flex-1" />
        <label className="flex cursor-pointer items-center gap-2" title="Gets everything ready ahead of time (game files, Java, Fabric) so Play only has to start the game. Nothing runs in the background.">
          <span className="text-xs font-semibold uppercase tracking-wider text-white/70">Fast Play</span>
          <button role="switch" aria-checked={!!settings?.instantLaunch} aria-label="Fast Play" disabled={!settings} onClick={() => setInstant(!settings?.instantLaunch)}
            className={`relative h-6 w-11 shrink-0 rounded-full border transition ${settings?.instantLaunch ? 'border-emerald-400/60 bg-emerald-500/40' : 'border-white/20 bg-white/10'}`}>
            <span className={`absolute top-0.5 rounded-full bg-white transition-all ${settings?.instantLaunch ? 'left-[22px]' : 'left-0.5'}`} style={{ width: 18, height: 18 }} />
          </button>
        </label>
        {allGood && <button onClick={() => setOpen(o => !o)} className="text-xs font-semibold text-white/45 hover:text-white">{open ? 'Hide' : 'Show all'}</button>}
      </div>
      {shown.length > 0 && (
        <ul className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
          {shown.map(r => (
            <li key={r.id} className="flex items-center gap-3 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2.5">
              <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border text-xs ${r.done ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-300' : r.required ? 'border-amber-400/50 text-amber-200' : 'border-white/20 text-white/40'}`}>{r.done ? <Check size={14} /> : r.required ? '!' : '+'}</span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-white">{r.title}{!r.required && <span className="ml-2 text-xs font-normal text-white/40">optional</span>}</div>
                <div className="text-xs leading-snug text-white/55">{r.detail}</div>
              </div>
              {r.action && <button disabled={preparing && r.action.label === 'Preparing…'} onClick={r.action.run} className="btn-dark h-8 shrink-0 rounded-lg px-3 text-xs font-semibold">{r.action.label}</button>}
            </li>))}
        </ul>
      )}
    </section>
  )
}
