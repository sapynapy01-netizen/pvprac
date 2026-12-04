import { usePvUser } from './lib/pvauth'
import { startSocial } from './lib/social'
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { BlockedMod, CrashAnalysis, LaunchState, Profile, PublicAccount, Settings as S } from '@shared/types'
import { TopBar } from './components/TopBar'
import { Rail } from './components/Rail'
import type { Page } from './components/TitleBar'
import { isBusy } from './components/PlayButton'
import { Btn, Modal } from './components/N'
import { ConfirmDialog } from './components/ConfirmDialog'
import { Icon } from './components/Icon'
import { Download } from 'lucide-react'
import { Home, useSkin } from './pages/Home'
import { useNews, SHOW_NEWS } from './lib/news'
import { useNocturne } from './lib/prefs'
import { toast, useToast } from './lib/toast'
import { BigTip } from './components/BigTip'
import { setActiveAccount } from './lib/identity'
const Servers = lazy(() => import('./pages/Servers').then(m => ({ default: m.Servers })))
const PvpracSignIn = lazy(() => import('./components/PvpracSignIn').then(m => ({ default: m.PvpracSignIn })))
const Accounts = lazy(() => import('./pages/Accounts').then(m => ({ default: m.Accounts })))
const Social = lazy(() => import('./pages/Social').then(m => ({ default: m.Social })))
const CreateProfile = lazy(() => import('./components/CreateProfile').then(m => ({ default: m.CreateProfile })))
const Profiles = lazy(() => import('./pages/Profiles').then(m => ({ default: m.Profiles })))
const ProfilePage = lazy(() => import('./pages/ProfilePage').then(m => ({ default: m.ProfilePage })))
const Browse = lazy(() => import('./pages/Browse').then(m => ({ default: m.Browse })))
import { CheatNotice } from './components/CheatNotice'
const CrashHelper = lazy(() => import('./components/CrashHelper').then(m => ({ default: m.CrashHelper })))
const SettingsModal = lazy(() => import('./components/SettingsModal').then(m => ({ default: m.SettingsModal })))
const Store = lazy(() => import('./pages/Store').then(m => ({ default: m.Store })))
const Wardrobe = lazy(() => import('./pages/Wardrobe').then(m => ({ default: m.Wardrobe })))
const Practice = lazy(() => import('./pages/ClientPages').then(m => ({ default: m.Practice })))
const PlayerProfile = lazy(() => import('./pages/PlayerProfile').then(m => ({ default: m.PlayerProfile })))
const Rewards = lazy(() => import('./pages/Rewards').then(m => ({ default: m.Rewards })))
const Clips = lazy(() => import('./pages/Clips').then(m => ({ default: m.Clips })))
const InGame = lazy(() => import('./pages/ClientPages').then(m => ({ default: m.InGame })))
const ClientMods = lazy(() => import('./pages/ClientPages').then(m => ({ default: m.ClientMods })))
const HudEditor = lazy(() => import('./pages/ClientPages').then(m => ({ default: m.HudEditor })))

const LAUNCHING = ['account', 'java', 'mods', 'game', 'starting']

export default function App() {
  const [page, setPage] = useState<Page>('home')
  const [openId, setOpenId] = useState<string>('')
  const [profileTab, setProfileTab] = useState<'content' | 'worlds' | 'logs' | 'settings'>('content')
  const [settings, setSettings] = useState<S | null>(null)
  const [accounts, setAccounts] = useState<PublicAccount[]>([])
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [states, setStates] = useState<Record<string, LaunchState>>({})
  const [signUp, setSignUp] = useState(false)
  const [wardrobeNav, setWardrobeNav] = useState<{ back: Page } | null>(null)
  useEffect(() => { const f = () => setSignUp(true); window.addEventListener('pvprac:signin', f); return () => window.removeEventListener('pvprac:signin', f) }, [])
  const [createDialog, setCreateDialog] = useState(false)
  const [createVersion, setCreateVersion] = useState('')
  const [bell, setBell] = useState(false)
  const [browseId, setBrowseId] = useState<string | null>(null)
  const [browseSeed, setBrowseSeed] = useState('')
  const [crash, setCrash] = useState<CrashAnalysis | null>(null)
  const message = useToast()
  const [nz] = useNocturne()
  useEffect(() => { document.documentElement.style.setProperty('--tint', String(nz.tint / 100)) }, [nz.tint])

  const refresh = useCallback(async () => {
    const [s, a, p] = await Promise.all([window.api.settings.get(), window.api.accounts.list(), window.api.profiles.list()])
    setSettings(s); setAccounts(a); setProfiles(p)
  }, [])

  const lastStage = useRef<Record<string, string>>({})
  useEffect(() => {
    void refresh()
    return window.api.onGameState(st => {
      const prev = lastStage.current[st.profileId]
      // Sounds and textures keep downloading after the game is already up (or closed): that is not a new launch, so it must not
      // turn "Playing" back into a percentage or stop the launcher's own "game is running" mode.
      if (st.stage === 'assets' && !(prev && LAUNCHING.includes(prev))) return
      lastStage.current[st.profileId] = st.stage
      setStates(m => ({ ...m, [st.profileId]: st }))
      // Play time is saved by the launcher the moment the game closes (whether it closed cleanly or not): show it straight away.
      if (st.stage === 'running' || st.stage === 'idle' || st.stage === 'error') void refresh()
    })
  }, [refresh])
  const [blocked, setBlocked] = useState<{ profile: string; items: BlockedMod[] } | null>(null)
  // A cheat client in a profile's mods folder was switched off (or looked suspicious): tell the player once per set of files.
  const seenBlocked = useRef('')
  useEffect(() => window.api.onModsBlocked(m => {
    const key = m.profileId + '|' + m.items.map(i => i.file + i.disabled).join(',')
    // Something that was just switched off is always shown; a "suspicious" notice is only repeated when the set of files changes.
    const fresh = m.items.some(i => i.disabled)
    if (m.items.length === 0 || (!fresh && seenBlocked.current === key)) return
    seenBlocked.current = key
    setBlocked({ profile: profiles.find(p => p.id === m.profileId)?.name ?? 'Your profile', items: m.items })
  }), [profiles])
  // Look at every profile's mods folder when the launcher opens and each time the window comes back to the front, so the warning
  // appears by itself, without opening the Mods page.
  useEffect(() => {
    let last = 0
    const scan = () => { const t = Date.now(); if (t - last < 2000) return; last = t; void window.api.mods.scanAll().catch(() => undefined) }
    const first = setTimeout(scan, 700)
    const onVis = () => { if (document.visibilityState === 'visible') scan() }
    window.addEventListener('focus', scan); document.addEventListener('visibilitychange', onVis)
    return () => { clearTimeout(first); window.removeEventListener('focus', scan); document.removeEventListener('visibilitychange', onVis) }
  }, [])
  const pvUser = usePvUser()
  // While signed in, friend requests and messages keep arriving in the background (the Social page asks more often).
  useEffect(() => (pvUser ? startSocial(false) : undefined), [pvUser?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => window.api.onGameCrash(a => { if (a.diagnoses.length > 0) setCrash(a) }), [])
  useEffect(() => { const h = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); document.getElementById('global-search')?.focus() } }; addEventListener('keydown', h); return () => removeEventListener('keydown', h) }, [])
  const gameRunning = Object.values(states).some(s => s.stage === 'running')
  useEffect(() => { document.documentElement.classList.toggle('game-running', gameRunning) }, [gameRunning])
  useEffect(() => {
    if (!settings) return
    { const z = settings.uiScale ?? 100; if (z === 100) document.documentElement.style.removeProperty('zoom'); else document.documentElement.style.zoom = String(z / 100) }
    document.documentElement.classList.toggle('no-anim', gameRunning)
    document.documentElement.style.setProperty('--bgsteps', String(Math.max(1, Math.round((settings.backgroundFps ?? 24) * 40))))
  }, [settings?.uiScale, settings?.backgroundFps, gameRunning])

  const { news: newsList } = useNews()
  const latestNews = SHOW_NEWS ? (newsList[0]?.version ?? '') : ''
  const [seenNews, setSeenNews] = useState(() => { try { return localStorage.getItem('pvprac-news-seen') ?? '' } catch { return '' } })
  const openBell = () => { setBell(true); setSeenNews(latestNews); try { localStorage.setItem('pvprac-news-seen', latestNews) } catch { /* ignore */ } }
  const activeAccount = accounts.find(a => a.id === settings?.selectedAccount) ?? null
  const accountSkin = useSkin(activeAccount)
  // Coins, cosmetics and quest progress belong to the signed-in identity: a Microsoft account, or the Discord account linked to an offline one.
  useLayoutEffect(() => { setActiveAccount(activeAccount, accounts) }, [activeAccount, accounts])
  if (!settings) return null
  const account = accounts.find(a => a.id === settings.selectedAccount) ?? null
  const selected = profiles.find(p => p.id === settings.profile)?.id ?? profiles[0]?.id ?? ''
  const update = (patch: Partial<S>) => { setSettings(cur => cur ? { ...cur, ...patch } : cur); void window.api.settings.set(patch) }

  const play = (id: string) => {
    if (!account) { setPage('accounts'); toast('Add a Minecraft account to play'); return }
    if (states[id]?.stage === 'running') { void window.api.game.launchAnother(id); toast('Starting another copy…'); return }   // the Play button becomes "launch another instance" while the game runs
    if (isBusy(states[id])) return
    setStates(m => ({ ...m, [id]: { profileId: id, stage: 'account', label: 'Checking your account', progress: 0.03 } }))
    lastStage.current[id] = 'account'
    void window.api.game.launch(id)
  }
  const openProfile = (id: string, tab: 'content' | 'worlds' | 'settings' = 'content') => { setOpenId(id); setProfileTab(tab); setPage('profile') }
  const current = profiles.find(p => p.id === openId) ?? profiles[0] ?? null
  const newVersion = (v = '') => { setCreateVersion(v); setCreateDialog(true) }
  // Practice, in-game preview, client mods and the HUD editor wait for the real client; they are kept in the code but not reachable.
  const go = (p: Page) => { setWardrobeNav(null); setPage(['practice', 'ingame', 'gamemods', 'hud'].includes(p) ? 'home' : p) }
  // "Skins" on an account card: that account becomes the one in use and the Wardrobe opens on its Skins tab, with a way back.
  const openSkins = async (a: PublicAccount) => {
    if (settings.selectedAccount !== a.id) { await window.api.accounts.select(a.id); await refresh() }
    setWardrobeNav({ back: 'accounts' }); setPage('wardrobe')
  }
  const bigPage = page === 'profile' || page === 'browse' || page === 'servers'
  const wrap = (el: React.ReactNode) => <div className="pagefull"><div className="h-full"><div className="h-full overflow-hidden rounded-[14px] border border-line bg-night">{el}</div></div></div>

  return (
    <div dir={['ur', 'ar', 'fa'].includes(settings.language) ? 'rtl' : 'ltr'}>
      <TopBar page={page} accountName={account?.name ?? ''} skinUrl={accountSkin?.dataUrl} onAccount={() => setPage('accounts')} onSignUp={() => setSignUp(true)} unread={!!latestNews && latestNews !== seenNews} onBell={openBell} />
      <BigTip />
      <UpdateBanner auto={settings.autoUpdate !== false && !gameRunning} />
      <div className="app">
        <Rail page={page} onPage={go} />
        <Suspense fallback={null}>
          {!bigPage && (
            <main className={`pagewrap${page === 'home' ? ' homelock' : ''}`}>
              {page === 'home' && <Home states={states} profiles={profiles} selected={selected} account={account} animate gameRunning={gameRunning} onLaunch={play} onAddAccount={() => setPage('accounts')}
                onOpenProfile={openProfile} onNew={() => newVersion()} onSelect={id => { update({ profile: id }); void window.api.profiles.select(id) }} onAll={() => go('profiles')} onServers={() => go('servers')}
                onMods={() => { setBrowseSeed(''); setBrowseId(selected); go('browse') }} onNews={openBell} onCreateVersion={v => newVersion(v)} ramMb={settings.ramMb} onRam={mb => update({ ramMb: mb })} onChanged={refresh} onProfile={() => go('player')} onSocial={() => go('social')} onRewards={() => go('rewards')} onIngame={() => go('ingame')} />}
              {page === 'profiles' && <Profiles profiles={profiles} states={states} onLaunch={play} onOpen={openProfile} onNew={() => newVersion()} onChanged={refresh} />}
              {page === 'wardrobe' && <Wardrobe key={wardrobeNav ? 'from-accounts' : 'plain'} account={account} initialTab={wardrobeNav ? 'skins' : 'inv'} onBack={wardrobeNav ? () => { const b = wardrobeNav.back; setWardrobeNav(null); setPage(b) } : undefined} />}
              {page === 'store' && <Store account={account} onPage={go} />}
              {page === 'practice' && <Practice />}
              {page === 'rewards' && <Rewards account={account} />}
              {page === 'clips' && <Clips />}
              {page === 'social' && <Social onAccounts={() => go('accounts')} />}
              {page === 'accounts' && <Accounts accounts={accounts} selected={settings.selectedAccount} onChanged={refresh} onSkins={a => void openSkins(a)} />}
              {page === 'player' && <PlayerProfile account={account} profiles={profiles} onPage={go} onOpenProfile={openProfile} />}
              {page === 'ingame' && <InGame profile={profiles.find(p => p.id === selected) ?? null} onPage={go} onOpenWorlds={id => openProfile(id, 'worlds')} />}
              {page === 'gamemods' && <ClientMods onPage={go} />}
              {page === 'hud' && <HudEditor onPage={go} />}
              {page === 'settings' && <SettingsModal inline settings={settings} onChange={update} onClose={() => go('home')} onReset={() => { void window.api.settings.reset().then(setSettings) }} />}
            </main>)}
          {page === 'profile' && current && wrap(<ProfilePage key={current.id} initialTab={profileTab} profile={current} state={states[current.id]} onBack={() => go('profiles')} onLaunch={() => play(current.id)}
            onBrowse={() => { setBrowseSeed(''); setBrowseId(current.id); go('browse') }} onChanged={refresh} />)}
          {page === 'browse' && wrap(<Browse profiles={profiles} profileId={browseId ?? selected} seed={browseSeed} onProfile={setBrowseId} onInstalled={id => openProfile(id, 'content')} />)}
          {page === 'servers' && <div className="pagefull"><Servers /></div>}
        </Suspense>
      </div>
      <Suspense fallback={null}>
        {signUp && <PvpracSignIn accounts={accounts} onClose={() => setSignUp(false)} />}
        {blocked && <CheatNotice profile={blocked.profile} items={blocked.items} onClose={() => setBlocked(null)} />}
        {crash && <CrashHelper analysis={crash} onClose={() => setCrash(null)} onPlayAgain={play} />}
        {createDialog && <CreateProfile initialVersion={createVersion} onClose={() => setCreateDialog(false)} onBrowse={() => { setCreateDialog(false); setBrowseSeed(''); setBrowseId(selected); go('browse') }} onCreated={async p => { setCreateDialog(false); await refresh(); toast('Version created'); openProfile(p.id) }} />}
      </Suspense>
      {bell && <Notifications onClose={() => setBell(false)} onCreate={v => { setBell(false); newVersion(v) }} />}
      <div id="toasts">{message && <div className="toast" role="status">{message}</div>}</div>
    </div>
  )
}

/** Mojang's latest releases and snapshots, with a shortcut to create a version from a release. */
function Notifications({ onClose, onCreate }: { onClose: () => void; onCreate: (v: string) => void }) {
  const { news } = useNews()
  const items = news.filter(n => n.type === 'release').slice(0, 2).concat(news.filter(n => n.type !== 'release').slice(0, 3))
  return (
    <Modal title="Notifications" subtitle="The latest from Minecraft." icon={<Icon name="bell" />} onClose={onClose} footer={<Btn className="big" onClick={onClose}>Close</Btn>}>
      {items.length === 0 && <div className="panel"><h3>Nothing new</h3><small>Latest Minecraft updates show up here when you are online.</small></div>}
      <div className="nstack">
        {items.map(n => (
          <div key={n.version} className="panel nflex" style={{ alignItems: 'flex-start' }}>
            <img src={n.image} alt="" style={{ width: 56, height: 56, borderRadius: 6, objectFit: 'cover', flex: 'none' }} />
            <div className="spacer" style={{ minWidth: 0 }}>
              <h3>{n.title.replace(/^Minecraft:? (Java Edition )?/, '')}</h3>
              <small>{n.text.replace(/\s*\[\.\.\.\]\s*$/, '')}</small>
              {n.type === 'release' && <div style={{ marginTop: 6 }}><Btn className="sm" onClick={() => onCreate(n.version)}>Create this version</Btn></div>}
            </div>
          </div>))}
      </div>
    </Modal>
  )
}

function UpdateBanner({ auto }: { auto: boolean }) {
  const [u, setU] = useState<{ version?: string; url?: string } | null>(null)
  const [ask, setAsk] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const opened = useRef(true)   // the first check after the launcher opens installs on its own; later ones ask first
  const known = useRef('')
  const [boot, setBoot] = useState(false)   // true only for the check made as the launcher opens
  const install = async () => { setBusy(true); setErr(''); try { await window.api.installUpdate() } catch (e) { setBusy(false); setErr((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')) } }
  const check = () => { const first = opened.current; void window.api.checkUpdate().then(r => {
    if (!r.available || !r.version || known.current === r.version) return
    known.current = r.version; setU(r); if (first) setBoot(true); else setAsk(true)
  }).catch(() => {}) }
  useEffect(() => {
    const t = setTimeout(() => { check(); opened.current = false }, 2500)
    const iv = setInterval(check, 10 * 60_000)
    window.addEventListener('pvprac:check-update', check)
    return () => { clearTimeout(t); clearInterval(iv); window.removeEventListener('pvprac:check-update', check) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // Opening PvpRac when an update exists installs it right away, with no question (each version only once, so a bad release cannot loop).
  useEffect(() => {
    if (!u || !auto || !boot || busy || err || ask) return
    try { if (localStorage.getItem('pvprac-auto-tried') === u.version) return; localStorage.setItem('pvprac-auto-tried', u.version ?? '') } catch { /* ignore */ }
    void install()
  }, [u, auto, boot, ask]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      {ask && !busy && u && (
        <ConfirmDialog title="A new PvpRac update is ready" icon={<Download size={26} />} confirmLabel="Yes, update now" cancelLabel="No, later"
          onCancel={() => setAsk(false)} onConfirm={() => { setAsk(false); void install() }}>
          <p>Version {u.version} is available. Do you want to update PvpRac right now? The launcher restarts when it is done. If you say no, it updates by itself the next time you open PvpRac.</p>
        </ConfirmDialog>)}
      {u && !ask && (
        <div className="toast" style={{ bottom: 'auto', top: 60, right: 22, display: 'flex', alignItems: 'center', gap: 12 }}>
          <b>{busy ? 'Updating' : 'Update available'}</b><span className="muted">v{u.version}</span>
          {busy ? <span className="muted">Downloading, the launcher will restart…</span> : <Btn v="primary" className="sm" onClick={() => void install()}>Update now</Btn>}
          {err && <span style={{ color: '#ff8fa0', maxWidth: 240 }} title={err}>{err.slice(0, 60)}</span>}
          {!busy && <Btn v="ghost" className="sm" aria-label="Dismiss" onClick={() => setU(null)}>×</Btn>}
        </div>)}
    </>
  )
}
