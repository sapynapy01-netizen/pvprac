import { NSelect } from './NSelect'
import { useEffect, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Cog, Gauge, Info, Monitor, Palette, MemoryStick, Scale, RotateCcw, ShieldCheck, Search } from 'lucide-react'
import type { Settings as S, SystemInfo } from '@shared/types'
import { Toggle } from './ui'
import { useNocturne } from '../lib/prefs'
import { allBanners } from '../lib/banners'
import wordmark from '../assets/wordmark.png'

type Tab = 'general' | 'appearance' | 'performance' | 'java' | 'window' | 'about' | 'legal' | 'reset'
interface Item { id: Tab; label: string; icon: typeof Cog; desc: string; art: number; keys: string }
const NAV: { group: string; items: Item[] }[] = [
  { group: 'LAUNCHER', items: [
    { id: 'general', label: 'General', icon: Cog, art: 1, desc: 'Language, startup and privacy options.', keys: 'language startup tray window discord rpc error reports game folder client open on startup' },
    { id: 'appearance', label: 'Appearance', icon: Palette, art: 5, desc: 'Interface size, motion and your look.', keys: 'ui scale size background darkness animations motion' },
    { id: 'performance', label: 'Performance', icon: Gauge, art: 9, desc: 'How the launcher draws, and how fast the game starts.', keys: 'fast play instant launch renderer gpu fps smooth graphics card updates automatic' }] },
  { group: 'GAME', items: [
    { id: 'java', label: 'Java & Memory', icon: MemoryStick, art: 13, desc: 'Memory, Java runtimes and launch commands.', keys: 'ram memory java runtime arguments jvm flags hook prelaunch wrapper environment variables' },
    { id: 'window', label: 'Game Window', icon: Monitor, art: 3, desc: 'Window size, console and launcher behaviour.', keys: 'fullscreen resolution width height console log minimize close hide launcher' }] },
  { group: 'INFORMATION', items: [
    { id: 'about', label: 'About PvpRac', icon: Info, art: 20, desc: 'Versions, file locations and support tools.', keys: 'version operating system logs debug export support folder' },
    { id: 'legal', label: 'Legal & Data', icon: Scale, art: 15, desc: 'Licenses and launcher data disclosures.', keys: 'licenses open source data privacy mojang' }] },
  { group: 'ADVANCED', items: [
    { id: 'reset', label: 'Reset Settings', icon: RotateCcw, art: 2, desc: 'Restore launcher preferences to their defaults.', keys: 'reset defaults restore' }] }
]
const ALL = NAV.flatMap(g => g.items)
const groupOf = (t: Tab) => NAV.find(g => g.items.some(i => i.id === t))!.group
const art = (n: number) => allBanners[n - 1] ?? ''

const LANGS: [S['language'], string][] = [['en', 'English'], ['ur', 'اردو — Urdu'], ['es', 'Español'], ['fr', 'Français'], ['de', 'Deutsch'], ['pt-BR', 'Português (Brasil)'], ['ru', 'Русский'], ['zh-CN', '简体中文'], ['ja', '日本語'], ['ko', '한국어'], ['ar', 'العربية'], ['hi', 'हिन्दी'], ['tr', 'Türkçe'], ['id', 'Bahasa Indonesia'], ['it', 'Italiano'], ['nl', 'Nederlands'], ['pl', 'Polski'], ['bn', 'বাংলা'], ['fa', 'فارسی'], ['vi', 'Tiếng Việt']]

const base = 'h-9 rounded-lg border border-line bg-[#101013] px-3 text-sm text-mist outline-none focus:border-accent disabled:opacity-40'
const field = base + ' w-full'
const small = base + ' w-20 shrink-0'
const small24 = base + ' w-24 shrink-0'

/** One setting: its name and what it does on the left, the control on the right (or underneath when `wide`). */
function Card({ title, help, children, wide }: { title: string; help?: string; children?: ReactNode; wide?: boolean }) {
  return (
    <div className={`scard${wide ? ' wide' : ''}`}>
      <div className="scard-t"><b>{title}</b>{help && <small>{help}</small>}</div>
      {children && <div className="scard-c">{children}</div>}
    </div>)
}
function Section({ children }: { children: string }) { return <div className="ssec"><span>{children}</span><i /></div> }
function Select<T extends string | number>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return <NSelect aria-label={label} className={field + ' appearance-none pr-8'} value={value} onChange={e => { const o = options.find(([v]) => String(v) === e.target.value); if (o) onChange(o[0]) }}>
    {options.map(([v, l]) => <option key={String(v)} value={String(v)}>{l}</option>)}</NSelect>
}

/** Settings. It opens on a wall of banner tiles (one per category, with a live summary of what is set). A category opens as a page with its own banner. */
export function SettingsModal({ settings, onChange, onClose, onReset, inline = false }: { settings: S; onChange: (p: Partial<S>) => void; onClose: () => void; onReset: () => void; inline?: boolean }) {
  const [tab, setTab] = useState<Tab | null>(null)
  const [sys, setSys] = useState<SystemInfo | null>(null)
  const [q, setQ] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [license, setLicense] = useState(false)
  useEffect(() => { void window.api.system().then(setSys) }, [])
  useEffect(() => { if (inline) return; const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); addEventListener('keydown', h); return () => removeEventListener('keydown', h) }, [onClose, inline])
  useEffect(() => { document.querySelector('.pagewrap')?.scrollTo({ top: 0 }) }, [tab])
  if (!sys) return null
  const cur = tab ? ALL.find(i => i.id === tab)! : null
  const ur = settings.language === 'ur'
  const tr: Record<string, string> = ur ? { 'General':'عمومی','Appearance':'ظاہری شکل','Performance':'کارکردگی','Java & Memory':'جاوا اور میموری','Game Window':'گیم ونڈو','About PvpRac':'PvpRac کے بارے میں','Legal & Data':'قانونی معلومات اور ڈیٹا','Reset Settings':'ترتیبات ری سیٹ کریں','Language':'زبان','Open on Startup':'کمپیوٹر کے ساتھ کھولیں','Startup behavior':'آغاز کا طریقہ','Discord RPC':'Discord سرگرمی','Send Error Reports':'خرابی کی رپورٹس بھیجیں','Game folder':'گیم فولڈر','Launcher preferences':'لانچر کی ترتیبات' } : {}
  const label = (value: string) => tr[value] ?? value
  const maxRam = Math.max(2048, Math.min(16384, Math.floor((sys.totalMemMb * 0.75) / 512) * 512))
  const num = (v: string, fb: number) => Math.max(0, parseInt(v, 10) || fb)
  const runtimes = [['j8', 'java8', 'Java 8', 'Used for Minecraft 1.16 and older.'], ['j17', 'java17', 'Java 17', 'Used for Minecraft 1.17 to 1.20.4.'], ['j21', 'java21', 'Java 21', 'Used for Minecraft 1.20.5 to 1.21.x.'], ['j25', 'java25', 'Java 25', 'Used for the newest Minecraft versions that require Java 25.']] as const
  const hit = (i: Item) => !q.trim() || (i.label + ' ' + i.desc + ' ' + i.keys).toLowerCase().includes(q.trim().toLowerCase())
  const matches = ALL.filter(hit)

  // What each tile shows underneath its name: the current state, so most things can be checked without opening them.
  const gb = (settings.ramMb / 1024).toFixed(1)
  const summary: Record<Tab, string> = {
    general: `${LANGS.find(([c]) => c === (settings.language ?? 'en'))?.[1] ?? 'English'} · ${settings.startupMode === 'tray' ? 'starts in the tray' : 'starts with the window'}`,
    appearance: `Interface ${settings.uiScale}% · animations ${settings.animations ? 'on' : 'off'}`,
    performance: `Fast Play ${settings.instantLaunch !== false ? 'on' : 'off'} · ${settings.backgroundFps} FPS background`,
    java: `${gb} GB memory · ${settings.jvmArgs.trim() ? 'custom arguments' : 'default arguments'}`,
    window: settings.fullscreen ? 'Fullscreen' : `${settings.width} × ${settings.height} window`,
    about: `Version ${sys.appVersion}`,
    legal: 'Licenses and data on this PC',
    reset: 'Restore the defaults'
  }

  const body = !cur ? (
    <>
      <header className="sethome">
        <div className="sethome-t">
          <h1 className="wtitle">{ur ? 'PvpRac ترتیبات' : <><img className="wmark-h" src={wordmark} alt="PvpRac" draggable={false} /> Settings</>}</h1>
          <p>{label('Launcher preferences')} · PvpRac Launcher {sys.appVersion}</p>
        </div>
        <label className="searchbox"><Search size={16} /><input aria-label={ur ? 'ترتیبات تلاش کریں' : 'Search settings'} placeholder={ur ? 'ترتیبات تلاش کریں' : 'Search settings'} value={q} onChange={e => setQ(e.target.value)} /></label>
      </header>
      {matches.length === 0 && <p className="setempty">Nothing matches “{q}”. Try a word like memory, language or fullscreen.</p>}
      {(() => {
        const group = (g: typeof NAV[number]) => {
          const items = g.items.filter(hit)
          if (!items.length) return null
          return (
            <section key={g.group} className="setgroup" aria-label={g.group}>
              <h2 className="setgrp">{g.group}</h2>
              <div className="setcards">
                {items.map(i => (
                  <button key={i.id} type="button" className="setcard" aria-label={label(i.label)} onClick={() => setTab(i.id)}>
                    <span className="setart" style={{ backgroundImage: `url(${art(i.art)})` }} />
                    <span className="setico"><i.icon size={22} /></span>
                    <span className="setinfo"><b>{label(i.label)}</b><small>{i.desc}</small><em>{summary[i.id]}</em></span>
                    <ArrowRight size={18} className="setgo" />
                  </button>))}
              </div>
            </section>)
        }
        return <>{group(NAV[0])}<div className="setrest">{NAV.slice(1).map(group)}</div></>
      })()}
      <footer className="setfoot">
        <span>PvpRac Launcher {sys.appVersion}</span>
        <button type="button" className="nb" onClick={() => window.api.openLogs()}>Changelog / Logs</button>
        <button type="button" className="nb" onClick={() => window.api.openLogs()}>Export Debug</button>
      </footer>
    </>
  ) : (
    <>
      <header className="sethero" style={{ backgroundImage: `url(${art(cur.art)})` }}>
        <button type="button" className="nb setback" onClick={() => setTab(null)}><ArrowLeft size={16} /> {ur ? 'تمام ترتیبات' : 'All settings'}</button>
        <div className="sethero-t">
          <span className="setico big"><cur.icon size={26} /></span>
          <div><small>SETTINGS / {groupOf(cur.id)}</small><h1>{label(cur.label)}</h1><p>{cur.desc}</p></div>
        </div>
      </header>
      <div className="setchips" role="tablist" aria-label="Settings categories">
        {ALL.map(i => <button key={i.id} type="button" role="tab" aria-selected={tab === i.id} className={`setchip${tab === i.id ? ' on' : ''}`} onClick={() => setTab(i.id)}><i.icon size={15} />{label(i.label)}</button>)}
      </div>
      <div className="setbody">
        {tab === 'general' && (<>
          <Section>{ur ? 'زبان اور آغاز' : 'LANGUAGE & STARTUP'}</Section>
          <Card title={label('Language')} help={ur ? 'لانچر کی زبان منتخب کریں۔' : 'Choose the launcher display language.'} wide>
            <NSelect aria-label="Language" className={field} value={settings.language ?? 'en'} onChange={e => onChange({ language: e.target.value as S['language'] })}>
              {LANGS.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
            </NSelect></Card>
          <Card title="PvPrac Client" help="The built-in PvPrac client (modules, HUD, performance) for Fabric 1.21.1 profiles. It is part of the launcher and never appears in your mods folder."><Toggle label="PvPrac client" on={settings.fpsMods} onChange={v => onChange({ fpsMods: v })} /></Card>
          <Card title={label('Open on Startup')} help="Starts the launcher when you sign in to your computer."><Toggle label={ur ? 'کمپیوٹر کے ساتھ کھولیں' : 'Open on startup'} on={settings.openOnStartup} onChange={v => onChange({ openOnStartup: v })} /></Card>
          <Card title={label('Startup behavior')} help="Whether the launcher starts hidden in the system tray or shows its window when it opens on startup." wide>
            <Select label="Startup behavior" value={settings.startupMode} onChange={v => onChange({ startupMode: v })} options={[['tray', 'System tray'], ['window', 'Show window']]} /></Card>
          <Section>{ur ? 'رازداری اور انضمام' : 'PRIVACY & INTEGRATIONS'}</Section>
          <Card title={label('Discord RPC')} help="Shows PvpRac activity on your Discord profile when Discord is running."><Toggle label={label('Discord RPC')} on={settings.discordRpc} onChange={v => onChange({ discordRpc: v })} /></Card>
          <Card title={label('Send Error Reports')} help="Automatically sends anonymous crash and error reports to help fix bugs. Off by default."><Toggle label={ur ? 'خرابی کی رپورٹس بھیجیں' : 'Send error reports'} on={settings.sendErrorReports} onChange={v => onChange({ sendErrorReports: v })} /></Card>
          <Card title={label('Game folder')} help={settings.gameDir} wide>
            <div className="flex gap-2"><button className="nb" onClick={async () => { const d = await window.api.pickDirectory(); if (d) onChange({ gameDir: d }) }}>Change</button>
              <button className="nb" onClick={() => window.api.openPath(settings.gameDir)}>Open</button></div></Card></>)}

        {tab === 'appearance' && (<>
          <Section>INTERFACE</Section>
          <Card title="UI Scale" help="Make controls smaller to fit more on screen. 100 is the default size for your window." wide>
            <div className="flex items-center gap-4"><input className={small} inputMode="numeric" aria-label="UI scale value" value={settings.uiScale} onChange={e => onChange({ uiScale: Math.min(100, Math.max(50, num(e.target.value, 100))) })} />
              <input type="range" aria-label="UI scale" className="flex-1" min={50} max={100} step={5} value={settings.uiScale} onChange={e => onChange({ uiScale: +e.target.value })} /></div></Card>
          <Card title="Background darkness" help="Black overlay on top of the background artwork. Lower it to see more of the image, raise it for readability." wide><TintSlider /></Card>
          <Card title="Animations" help="Turns launcher motion on or off, including the moving banner. Turn off to save battery."><Toggle label="Animations" on={settings.animations} onChange={v => onChange({ animations: v, bgMode: v ? 'smooth' : 'off' })} /></Card></>)}

        {tab === 'performance' && (<>
          <Section>LAUNCH SPEED</Section>
          <Card title="Fast Play" help="Gets the selected version ready in the background (files, Java and the loader), so Play starts as quickly as possible. Recommended on."><Toggle label="Fast Play" on={settings.instantLaunch !== false} onChange={v => onChange({ instantLaunch: v })} /></Card>
          <Card title="Smooth performance" help="Tuned Java garbage-collection flags for steadier frame times and fewer stutters. Recommended on."><Toggle label="Smooth performance" on={settings.performanceFlags} onChange={v => onChange({ performanceFlags: v })} /></Card>
          <Card title="Use fast graphics card" help="Windows laptops with two GPUs: makes Minecraft use the high-performance one. Recommended on."><Toggle label="Use fast graphics card" on={settings.highPerfGpu ?? true} onChange={v => onChange({ highPerfGpu: v })} /></Card>
          <Card title="Automatic updates" help="Installs new launcher versions by itself when you open the launcher, then restarts it. Recommended on."><Toggle label="Automatic updates" on={settings.autoUpdate ?? true} onChange={v => onChange({ autoUpdate: v })} /></Card>
          <Section>MOD SAFETY</Section>
          <Card title="Double-check odd mods with Modrinth" help="When a mod looks odd but is not clearly a cheat client, the launcher asks Modrinth whether that exact file is a published mod. Only the file's hash is sent, never its name or your mod list. Cheat clients are switched off either way. Recommended on."><Toggle label="Double-check odd mods with Modrinth" on={settings.modrinthCheck !== false} onChange={v => onChange({ modrinthCheck: v })} /></Card>
          <Section>LAUNCHER RENDERING</Section>
          <Card title="Graphics Renderer" help="Automatic lets the launcher pick. Choose Software if the launcher flickers or looks broken. Takes effect after a restart." wide>
            <Select label="Graphics renderer" value={settings.graphicsRenderer} onChange={v => onChange({ graphicsRenderer: v })} options={[['auto', 'Automatic'], ['gpu', 'GPU'], ['software', 'Software']]} /></Card>
          <Card title="Background FPS" help="Frame rate of the launcher's animated background. Lower uses less CPU and battery. The launcher also pauses its animations while the game is running." wide>
            <Select label="Background FPS" value={settings.backgroundFps} onChange={v => onChange({ backgroundFps: v })} options={[[15, '15 FPS'], [24, '24 FPS'], [30, '30 FPS'], [60, '60 FPS']]} /></Card></>)}

        {tab === 'java' && (<>
          <Section>MEMORY</Section>
          <Card title="Memory Allocation" help="How much RAM the game may use, in MB. 4096 suits most players; too much can cause lag." wide>
            <div className="flex items-center gap-4"><input className={small24} inputMode="numeric" aria-label="Memory MB" value={settings.ramMb} onChange={e => onChange({ ramMb: Math.min(maxRam, Math.max(512, num(e.target.value, 4096))) })} />
              <input type="range" aria-label="Memory" className="flex-1" min={2048} max={maxRam} step={512} value={Math.min(Math.max(settings.ramMb, 2048), maxRam)} onChange={e => onChange({ ramMb: +e.target.value })} /></div>
            <div className="mt-2 text-xs text-mist/50">{gb} GB of {(sys.totalMemMb / 1024).toFixed(0)} GB installed</div></Card>
          <Section>JAVA RUNTIMES</Section>
          {runtimes.map(([k, f, name, help]) => (
            <Card key={k} title={name} help={help + ' Leave off to use the Java the launcher downloads for you.'} wide>
              <div className="flex items-center gap-3"><Toggle label={`Use custom ${name}`} on={settings.javaOverride[k]} onChange={v => onChange({ javaOverride: { ...settings.javaOverride, [k]: v } })} />
                <input className={field} spellCheck={false} placeholder="Path to java / javaw" value={settings[f]} onChange={e => onChange({ [f]: e.target.value } as Partial<S>)} />
                <button className="nb shrink-0" onClick={async () => { const d = await window.api.pickDirectory(); if (d) onChange({ [f]: d } as Partial<S>) }}>Browse</button></div></Card>))}
          <Section>LAUNCH COMMANDS</Section>
          <Card title="Java Arguments" help="Extra JVM flags separated by spaces. Leave empty unless you know you need them." wide>
            <input className={field} spellCheck={false} placeholder="-XX:+UseG1GC" value={settings.jvmArgs} onChange={e => onChange({ jvmArgs: e.target.value })} /></Card>
          <Card title="Prelaunch Hook" help="A command that runs before the game starts." wide><input className={field} spellCheck={false} value={settings.prelaunchHook} onChange={e => onChange({ prelaunchHook: e.target.value })} /></Card>
          <Card title="Post Exit Hook" help="A command that runs after the game closes." wide><input className={field} spellCheck={false} value={settings.postExitHook} onChange={e => onChange({ postExitHook: e.target.value })} /></Card>
          <Card title="Wrapper Hook" help="A program that wraps the Java command, for example a profiler or gamemoderun." wide><input className={field} spellCheck={false} value={settings.wrapperHook} onChange={e => onChange({ wrapperHook: e.target.value })} /></Card>
          <Card title="Environment Variables" help="Extra environment variables for the game as KEY=VALUE, separated by semicolons." wide><input className={field} spellCheck={false} placeholder="KEY=VALUE;KEY2=VALUE" value={settings.envVars} onChange={e => onChange({ envVars: e.target.value })} /></Card></>)}

        {tab === 'window' && (<>
          <Section>GAME WINDOW</Section>
          <Card title="Fullscreen" help="Opens the game in fullscreen."><Toggle label="Fullscreen" on={settings.fullscreen} onChange={v => onChange({ fullscreen: v })} /></Card>
          <Card title="Resolution" help="Width and height of the game window. Default is 854 × 480."><div className="flex items-center gap-2 text-sm">
            <input className={small} inputMode="numeric" aria-label="Width" value={settings.width} disabled={settings.fullscreen} onChange={e => onChange({ width: num(e.target.value, 854) })} /><span className="text-mist/50">×</span>
            <input className={small} inputMode="numeric" aria-label="Height" value={settings.height} disabled={settings.fullscreen} onChange={e => onChange({ height: num(e.target.value, 480) })} /></div></Card>
          <Card title="Open Game Console on Launch" help="Shows the live game log window when you press Play, and on which screen." wide>
            <Select label="Game console" value={settings.consoleOnLaunch} onChange={v => onChange({ consoleOnLaunch: v, showGameLog: v !== 'off' })} options={[['off', 'Off'], ['primary', 'Primary Screen'], ['secondary', 'Secondary Screen']]} /></Card>
          <Section>WHILE YOU PLAY</Section>
          <Card title="When a Game Starts" help="What the launcher does once the game window opens. It comes back when you quit the game." wide>
            <Select label="When a game starts" value={settings.onGameStart} onChange={v => onChange({ onGameStart: v, closeOnLaunch: v === 'close' })} options={[['keep', 'Keep the launcher open'], ['minimize', 'Minimize the launcher'], ['close', 'Hide the launcher']]} /></Card></>)}

        {tab === 'about' && (<>
          <Section>VERSION</Section>
          <Card title="PvpRac Launcher"><span className="sval">{sys.appVersion}</span></Card>
          <Card title="Operating System"><span className="sval">{sys.platform}</span></Card>
          <Card title="Default game folder" help="Where the launcher stores game files by default."><span className="sval small">{sys.defaultGameDir}</span></Card>
          <Section>SUPPORT</Section>
          <Card title="Logs" help="Opens the folder with launcher and game logs."><button className="nb" onClick={() => window.api.openLogs()}>Open</button></Card>
          <Card title="Export Debug" help="Opens the logs folder so you can share them when asking for help."><button className="nb" onClick={() => window.api.openLogs()}>Export Debug</button></Card></>)}

        {tab === 'legal' && (<>
          <Section>DISCLOSURES</Section>
          <Card title="Licenses" help="Open-source licenses for software used by the launcher."><button className="nb" onClick={() => setLicense(v => !v)}>{license ? 'Hide' : 'Open'}</button></Card>
          <Card title="Data" help="The launcher stores settings and accounts only on this computer. Error reports are sent only if you turn them on."><span className="sval small">Stored locally</span></Card>
          {license && <div className="slicense">PvpRac is built with Tauri, React, Tailwind CSS and Lucide icons, all under open-source licenses. Minecraft is a trademark of Mojang Studios; PvpRac is not affiliated with Mojang or Microsoft. Java runtimes are Eclipse Temurin (GPLv2 with Classpath Exception).</div>}</>)}

        {tab === 'reset' && (<>
          <Section>RESTORE DEFAULTS</Section>
          <div className="sreset">
            <span className="setico big"><RotateCcw size={24} /></span>
            <div>
              <h4>Reset launcher settings</h4>
              <p>Restore PvpRac preferences to their default values. Your Microsoft/offline accounts, installed game versions, profiles, worlds, mods, and screenshots will remain untouched.</p>
              <div className="mt-4 flex flex-wrap items-center gap-3"><button className="h-9 rounded-lg border border-red-400/35 bg-red-950/55 px-5 text-sm font-semibold text-red-200 transition hover:bg-red-900/65" onClick={() => setConfirm(true)}>Reset settings</button><span className="text-xs text-white/40">This only changes launcher preferences.</span></div>
            </div>
          </div>
          <div className="ssafe"><ShieldCheck size={19} /><p><strong>Your game data is safe.</strong> Resetting settings does not delete Minecraft installations, save files, resource packs, or account credentials.</p></div></>)}
      </div>
    </>
  )

  return (
    <div className={inline ? 'page setpg' : 'fixed inset-0 z-40 grid place-items-center bg-black/70 backdrop-blur-sm'} onClick={inline ? undefined : onClose}>
      <div role={inline ? undefined : 'dialog'} aria-label="Settings" className={inline ? 'relative' : 'setpg relative h-[min(790px,94vh)] w-[min(1160px,97vw)] overflow-y-auto rounded-[10px] border border-line bg-[#141414] p-6 shadow-2xl'} onClick={e => e.stopPropagation()}>
        {body}
        {confirm && <div className="fixed inset-0 z-[80] grid place-items-center bg-black/75 p-5 backdrop-blur-sm" onClick={() => setConfirm(false)}>
          <div role="alertdialog" aria-modal="true" aria-labelledby="reset-title" className="w-full max-w-[460px] rounded-lg border border-red-400/25 bg-[#15171c] p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="mb-4 flex h-10 w-12 items-center justify-center rounded-lg bg-red-500/10 text-red-300"><RotateCcw size={22} /></div>
            <h3 id="reset-title" className="font-display text-2xl font-semibold">Reset all settings?</h3>
            <p className="mt-2 text-sm leading-relaxed text-white/55">PvpRac will restore launcher preferences to their defaults. Accounts, profiles, installed versions, worlds, and mods will not be deleted.</p>
            <div className="mt-6 flex justify-end gap-2"><button className="nb" onClick={() => setConfirm(false)}>Keep my settings</button><button className="h-9 rounded-lg border border-red-400/35 bg-red-700 px-4 text-sm font-semibold text-white hover:bg-red-600" onClick={() => { onReset(); setConfirm(false) }}>Yes, reset settings</button></div>
          </div>
        </div>}
      </div>
    </div>)
}

function TintSlider() {
  const [n, setN] = useNocturne()
  return <div className="flex items-center gap-4"><input type="range" aria-label="Background darkness" className="flex-1" min={0} max={90} step={5} value={n.tint} onChange={e => setN({ tint: +e.target.value })} /><span className="w-10 text-right text-sm">{n.tint}%</span></div>
}
