import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import type { CrashAnalysis, LaunchState, Profile, PublicAccount, Settings as S } from '@shared/types'
import { TitleBar } from './components/TitleBar'
import { Rail } from './components/Rail'
import type { Page } from './components/TitleBar'
const Servers = lazy(() => import('./pages/Servers').then(m => ({ default: m.Servers })))
const AccountDialog = lazy(() => import('./components/AccountDialog').then(m => ({ default: m.AccountDialog })))
const CreateProfile = lazy(() => import('./components/CreateProfile').then(m => ({ default: m.CreateProfile })))
import { isBusy } from './components/PlayButton'
import { Home } from './pages/Home'
const Profiles = lazy(() => import('./pages/Profiles').then(m => ({ default: m.Profiles })))
const ProfilePage = lazy(() => import('./pages/ProfilePage').then(m => ({ default: m.ProfilePage })))
const Browse = lazy(() => import('./pages/Browse').then(m => ({ default: m.Browse })))
const CommandPalette = lazy(() => import('./components/CommandPalette').then(m => ({ default: m.CommandPalette })))
const CrashHelper = lazy(() => import('./components/CrashHelper').then(m => ({ default: m.CrashHelper })))
const SettingsModal = lazy(() => import('./components/SettingsModal').then(m => ({ default: m.SettingsModal })))
import { BigTip } from './components/BigTip'
import { applyAccent } from './lib/accent'

export default function App() {
  const [page, setPage] = useState<Page>('home')
  const [openId, setOpenId] = useState<string>('')
  const [profileTab, setProfileTab] = useState<'content' | 'worlds' | 'logs' | 'settings'>('content')
  const [settings, setSettings] = useState<S | null>(null)
  const [accounts, setAccounts] = useState<PublicAccount[]>([])
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [states, setStates] = useState<Record<string, LaunchState>>({})
  const [accountDialog, setAccountDialog] = useState(false)
  const [createDialog, setCreateDialog] = useState(false)
  const [createVersion, setCreateVersion] = useState('')
  const [palette, setPalette] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [browseId, setBrowseId] = useState<string | null>(null)
  const [crash, setCrash] = useState<CrashAnalysis | null>(null)

  const refresh = useCallback(async () => {
    const [s, a, p] = await Promise.all([window.api.settings.get(), window.api.accounts.list(), window.api.profiles.list()])
    setSettings(s); setAccounts(a); setProfiles(p)
  }, [])

  useEffect(() => {
    void refresh()
    return window.api.onGameState(st => {
      setStates(m => ({ ...m, [st.profileId]: st }))
      if (st.stage === 'running' || st.stage === 'idle') void refresh()
    })
  }, [refresh])
  useEffect(() => window.api.onGameCrash(a => { if (a.diagnoses.length > 0) setCrash(a) }), [])
  useEffect(() => { applyAccent(settings?.accent ?? '#5FBF3A') }, [settings?.accent])
  useEffect(() => { const h = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette(o => !o) } }; addEventListener('keydown', h); return () => removeEventListener('keydown', h) }, [])
  const gameRunning = Object.values(states).some(s => s.stage === 'running')
  useEffect(() => { document.documentElement.classList.toggle('game-running', gameRunning) }, [gameRunning])
  useEffect(() => {
    if (!settings) return
    { const z = settings.uiScale ?? 100; if (z === 100) document.documentElement.style.removeProperty('zoom'); else document.documentElement.style.zoom = String(z / 100) }
    document.documentElement.classList.toggle('no-anim', settings.animations === false || gameRunning)
    document.documentElement.style.setProperty('--bgsteps', String(Math.max(1, Math.round((settings.backgroundFps ?? 24) * 40))))
  }, [settings?.uiScale, settings?.animations, settings?.backgroundFps, gameRunning])

  if (!settings) return null
  const account = accounts.find(a => a.id === settings.selectedAccount) ?? null
  const selected = profiles.find(p => p.id === settings.profile)?.id ?? profiles[0]?.id ?? ''
  const update = (patch: Partial<S>) => { setSettings({ ...settings, ...patch }); void window.api.settings.set(patch) }

  const play = (id: string) => {
    if (!account) { setAccountDialog(true); return }
    if (isBusy(states[id])) return
    setStates(m => ({ ...m, [id]: { profileId: id, stage: 'account', label: 'Checking your account', progress: 0.03 } }))
    void window.api.game.launch(id)
  }
  const openProfile = (id: string, tab: 'content' | 'settings' = 'content') => { setOpenId(id); setProfileTab(tab); setPage('profile') }
  const current = profiles.find(p => p.id === openId) ?? profiles[0] ?? null
  const selectAccount = async (id: string) => { await window.api.accounts.select(id); await refresh() }

  return (
    <div dir={['ur', 'ar', 'fa'].includes(settings.language) ? 'rtl' : 'ltr'} className="app-bg relative flex h-full overflow-hidden bg-pond">
      <TitleBar />
      <BigTip />
      <UpdateBanner auto={settings.autoUpdate !== false && !gameRunning} />
      <Rail page={page} language={settings.language ?? 'en'} onPage={setPage} onSettings={() => setSettingsOpen(true)} />
      <Suspense fallback={null}>
      <main className="min-w-0 flex-1">
        {page === 'home' && <Home states={states} profiles={profiles} selected={selected} account={account} accounts={accounts} animate={settings.bgMode !== 'off' && settings.animations !== false} onLaunch={play} onAddAccount={() => setAccountDialog(true)} onSelectAccount={id => void selectAccount(id)}
          onOpenProfile={openProfile} onSettings={() => setSettingsOpen(true)} onNew={() => { setCreateVersion(''); setCreateDialog(true) }} onNewWith={v => { setCreateVersion(v); setCreateDialog(true) }} onSelect={id => { update({ profile: id }); void window.api.profiles.select(id) }} onAll={() => setPage('profiles')} onServers={() => setPage('servers')} onMods={() => { setBrowseId(selected); setPage('browse') }} />}
        {page === 'profiles' && <Panel><Profiles profiles={profiles} states={states} onLaunch={play} onOpen={openProfile} onNew={() => { setCreateVersion(''); setCreateDialog(true) }} /></Panel>}
        {page === 'profile' && current && <Panel><ProfilePage key={current.id} initialTab={profileTab} profile={current} state={states[current.id]} onBack={() => setPage('profiles')} onLaunch={() => play(current.id)}
          onBrowse={() => { setBrowseId(current.id); setPage('browse') }} onChanged={refresh} /></Panel>}
        {page === 'browse' && <Panel><Browse profiles={profiles} profileId={browseId ?? selected} onProfile={setBrowseId} onInstalled={id => openProfile(id, 'content')} /></Panel>}
        {page === 'servers' && <Servers />}
      </main>
      {settingsOpen && <SettingsModal settings={settings} onChange={update} onClose={() => setSettingsOpen(false)} onReset={() => { void window.api.settings.reset().then(setSettings) }} />}
      {accountDialog && <AccountDialog accounts={accounts} selected={settings.selectedAccount} onClose={() => setAccountDialog(false)} onChanged={refresh} />}
      {palette && <CommandPalette profiles={profiles} onClose={() => setPalette(false)} onPage={pg => { setPage(pg); setPalette(false) }} onSettings={() => { setPalette(false); setSettingsOpen(true) }} onNew={() => { setPalette(false); setCreateVersion(''); setCreateDialog(true) }} onPlay={id => { setPalette(false); play(id) }} />}
      {crash && <CrashHelper analysis={crash} onClose={() => setCrash(null)} onPlayAgain={play} />}
      {createDialog && <CreateProfile initialVersion={createVersion} onClose={() => setCreateDialog(false)} onCreated={async p => { setCreateDialog(false); await refresh(); openProfile(p.id) }} />}
      </Suspense>
    </div>
  )
}

function Panel({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative h-full p-4 pt-10">
      <div className="h-full overflow-hidden border-2 border-line bg-night/90 shadow-2xl">{children}</div>
    </div>)
}

function UpdateBanner({ auto }: { auto: boolean }) {
  const [u, setU] = useState<{ version?: string; url?: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const install = async () => { setBusy(true); setErr(''); try { await window.api.installUpdate() } catch (e) { setBusy(false); setErr((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')) } }
  useEffect(() => { const t = setTimeout(() => { void window.api.checkUpdate().then(r => r.available && setU(r)).catch(() => {}) }, 2500); return () => clearTimeout(t) }, [])
  // Auto-install each version only once: if the version numbers inside a release were not raised, this stops an update loop.
  useEffect(() => {
    if (!u || !auto || busy || err) return
    try { if (localStorage.getItem('pvprac-auto-tried') === u.version) return; localStorage.setItem('pvprac-auto-tried', u.version ?? '') } catch { /* ignore */ }
    void install()
  }, [u, auto]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!u) return null
  return (
    <div className="absolute left-1/2 top-3 z-50 flex -translate-x-1/2 items-center gap-3 border-2 border-accent/60 bg-[#0c1109]/95 px-4 py-2 text-sm shadow-xl">
      <span className="font-semibold text-accent">{busy ? 'Updating' : 'Update available'}</span><span className="text-white/60">v{u.version}</span>
      {busy ? <span className="text-white/50">Downloading, the launcher will restart…</span>
        : <button className="btn-green !min-h-0 h-7 px-3 text-xs" onClick={() => void install()}>Update now</button>}
      {err && <span className="max-w-[260px] truncate text-xs text-red-300" title={err}>{err}</span>}
      {!busy && <button aria-label="Dismiss" className="text-white/40 hover:text-white" onClick={() => setU(null)}>×</button>}
    </div>
  )
}
