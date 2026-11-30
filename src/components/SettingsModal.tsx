import { useEffect, useState, type ReactNode } from 'react'
import { Cog, Gauge, Info, Monitor, Palette, X, MemoryStick, Scale, RotateCcw, ShieldCheck } from 'lucide-react'
import type { Settings as S, SystemInfo } from '@shared/types'
import logo from '../assets/logo.png'
import { Toggle, InfoTip } from './ui'
import { ACCENTS } from '../lib/accent'

type Tab = 'general' | 'appearance' | 'performance' | 'java' | 'window' | 'about' | 'legal' | 'reset'
const NAV: { group: string; items: { id: Tab; label: string; icon: typeof Cog; desc: string; danger?: boolean }[] }[] = [
  { group: 'LAUNCHER', items: [
    { id: 'general', label: 'General', icon: Cog, desc: 'Language, startup and privacy options.' },
    { id: 'appearance', label: 'Appearance', icon: Palette, desc: 'Interface size, motion and your look.' },
    { id: 'performance', label: 'Performance', icon: Gauge, desc: 'How the launcher draws and how hard it works in the background.' }] },
  { group: 'GAME', items: [
    { id: 'java', label: 'Java & Memory', icon: MemoryStick, desc: 'Memory, Java runtimes and launch commands.' },
    { id: 'window', label: 'Game Window', icon: Monitor, desc: 'How the game window opens, and what the launcher does while you play.' }] },
  { group: 'INFORMATION', items: [
    { id: 'about', label: 'About PvpRac', icon: Info, desc: 'Versions, file locations and support tools.' },
    { id: 'legal', label: 'Legal & Data', icon: Scale, desc: 'Licenses and launcher data disclosures.' }] },
  { group: 'ADVANCED', items: [{ id: 'reset', label: 'Reset Settings', icon: RotateCcw, desc: 'Restore launcher preferences to their defaults.' }] }
]

const field = 'h-9 w-full rounded-lg border border-line bg-[#0e110c] px-3 text-sm text-mist outline-none focus:border-accent disabled:opacity-40'
function Card({ title, help, children, wide }: { title: string; help?: string; children?: ReactNode; wide?: boolean }) {
  return (
    <div className={`settings-card rounded-xl p-4 ${wide ? 'col-span-2' : ''}`}>
      <div className="flex items-center justify-between gap-3"><div className="flex items-center text-[14px] font-bold tracking-[.01em]">{title}{help && <InfoTip text={help} />}</div>{!wide && children}</div>
      {wide && <div className="mt-2.5">{children}</div>}
    </div>)
}
function Section({ children }: { children: string }) { return <div className="col-span-2 mt-1 flex items-center gap-3 text-[11px] font-bold tracking-widest text-mist/40">{children}<span className="h-px flex-1 bg-line" /></div> }
function Select<T extends string | number>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return <select aria-label={label} className={field + ' appearance-none pr-8'} value={value} onChange={e => { const o = options.find(([v]) => String(v) === e.target.value); if (o) onChange(o[0]) }}>
    {options.map(([v, l]) => <option key={String(v)} value={String(v)}>{l}</option>)}</select>
}

export function SettingsModal({ settings, onChange, onClose, onReset }: { settings: S; onChange: (p: Partial<S>) => void; onClose: () => void; onReset: () => void }) {
  const [tab, setTab] = useState<Tab>('general')
  const [sys, setSys] = useState<SystemInfo | null>(null)
  const [q, setQ] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [license, setLicense] = useState(false)
  useEffect(() => { void window.api.system().then(setSys) }, [])
  useEffect(() => { const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); addEventListener('keydown', h); return () => removeEventListener('keydown', h) }, [onClose])
  if (!sys) return null
  const all = NAV.flatMap(g => g.items)
  const cur = all.find(i => i.id === tab)!
  const ur = settings.language === 'ur'
  const tr: Record<string, string> = ur ? { 'General':'عمومی','Appearance':'ظاہری شکل','Performance':'کارکردگی','Java & Memory':'جاوا اور میموری','Game Window':'گیم ونڈو','About PvpRac':'PvpRac کے بارے میں','Legal & Data':'قانونی معلومات اور ڈیٹا','Reset Settings':'ترتیبات ری سیٹ کریں','Language':'زبان','Open on Startup':'کمپیوٹر کے ساتھ کھولیں','Startup behavior':'آغاز کا طریقہ','Discord RPC':'Discord سرگرمی','Send Error Reports':'خرابی کی رپورٹس بھیجیں','Game folder':'گیم فولڈر','Launcher preferences':'لانچر کی ترتیبات' } : {}
  const label = (value: string) => tr[value] ?? value
  const maxRam = Math.max(2048, Math.min(16384, Math.floor((sys.totalMemMb * 0.75) / 512) * 512))
  const num = (v: string, fb: number) => Math.max(0, parseInt(v, 10) || fb)
  const runtimes = [['j8', 'java8', 'Java 8', 'Used for Minecraft 1.16 and older.'], ['j17', 'java17', 'Java 17', 'Used for Minecraft 1.17 to 1.20.4.'], ['j21', 'java21', 'Java 21', 'Used for Minecraft 1.20.5 to 1.21.x.'], ['j25', 'java25', 'Java 25', 'Used for the newest Minecraft versions that require Java 25.']] as const
  const hit = (t: Tab) => !q || (all.find(i => i.id === t)!.label + ' ' + all.find(i => i.id === t)!.desc).toLowerCase().includes(q.toLowerCase())

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-black/70 backdrop-blur-sm" onClick={onClose}>
      <div role="dialog" aria-label="Settings" className="relative flex h-[min(790px,94vh)] w-[min(1160px,97vw)] flex-col border-2 border-line bg-[#101310] shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-3 border-b-2 border-line bg-white/[0.025] px-6 py-4">
          <img src={logo} alt="" className="h-9 w-9" style={{ imageRendering: 'pixelated' }} /><h2 className="font-display text-[26px] font-bold tracking-tight">{ur ? 'PvpRac ترتیبات' : 'PvpRac Settings'}</h2>
          <div className="flex-1" /><button aria-label="Close settings" onClick={onClose} className="btn-dark grid h-11 w-11 place-items-center rounded-lg"><X size={18} /></button>
        </div>
        <div className="flex min-h-0 flex-1">
          <nav className="flex w-60 shrink-0 flex-col overflow-y-auto border-r-2 border-line bg-[#0e110c] p-4">
            <input className={field + ' mb-3'} placeholder={ur ? 'ترتیبات تلاش کریں' : 'Search settings'} aria-label={ur ? 'ترتیبات تلاش کریں' : 'Search settings'} value={q} onChange={e => setQ(e.target.value)} />
            {NAV.map(g => (
              <div key={g.group} className="mb-3"><div className="mb-1.5 px-2 text-[11px] font-bold tracking-widest text-mist/40">{g.group}</div>
                {g.items.filter(i => hit(i.id)).map(i => (
                  <button key={i.id} onClick={() => setTab(i.id)} className={`mb-1 flex w-full items-center gap-2.5 settings-nav-item rounded-lg border px-3 py-2.5 text-left text-sm font-semibold ${tab === i.id ? 'border-accent bg-accent text-accent-ink' : 'border-transparent hover:bg-white/5 ' + (i.danger ? 'text-red-400' : 'text-mist/75')}`}>
                    <i.icon size={18} className={tab === i.id ? 'text-accent-ink' : 'text-mist/50'} />{label(i.label)}</button>))}
              </div>))}
            <div className="mt-auto space-y-2 pt-2"><div className="px-1 text-xs text-mist/40">PvpRac Launcher {sys.appVersion}</div>
              <button onClick={() => window.api.openLogs()} className="btn-dark h-11 w-full rounded-lg text-sm">Changelog / Logs</button>
              <button onClick={() => window.api.openLogs()} className="btn-green h-11 w-full rounded-lg text-sm">Export Debug</button></div>
          </nav>
          <section className="min-w-0 flex-1 overflow-y-auto p-7">
            <div className="mb-5 flex items-center justify-between gap-4"><div><div className="mb-1 text-[10px] font-bold uppercase tracking-[.22em] text-mist/55">P V P R A C  /  SETTINGS</div><h3 className="font-display text-3xl font-bold tracking-tight">{label(cur.label)}</h3></div><div className="rounded-lg border-2 border-line bg-white/[0.035] px-3 py-2 text-xs text-white/45">{label("Launcher preferences")}</div></div>
            <p className="border-b border-white/10 pb-5 text-sm leading-relaxed text-mist/60">{cur.desc}</p>
            <div className="mt-6 grid grid-cols-2 gap-4">
              {tab === 'general' && (<>
                <Section>{ur ? 'زبان اور آغاز' : 'LANGUAGE & STARTUP'}</Section>
                <Card title={settings.language === 'ur' ? 'زبان' : 'Language'} help={ur ? "لانچر کی زبان منتخب کریں۔" : "Choose the launcher display language."} wide><select aria-label="Language" className={field} value={settings.language ?? 'en'} onChange={e => onChange({ language: e.target.value as S['language'] })}>
                    <option value="en">English</option><option value="ur">اردو — Urdu</option><option value="es">Español</option><option value="fr">Français</option><option value="de">Deutsch</option><option value="pt-BR">Português (Brasil)</option><option value="ru">Русский</option><option value="zh-CN">简体中文</option><option value="ja">日本語</option><option value="ko">한국어</option><option value="ar">العربية</option><option value="hi">हिन्दी</option><option value="tr">Türkçe</option><option value="id">Bahasa Indonesia</option><option value="it">Italiano</option><option value="nl">Nederlands</option><option value="pl">Polski</option><option value="bn">বাংলা</option><option value="fa">فارسی</option><option value="vi">Tiếng Việt</option>
                  </select></Card>
                <Card title={label("PvPrac Client")} help="The built-in PvPrac client (modules, HUD, performance) for Fabric 1.21.1 profiles. It is part of the launcher and never appears in your mods folder."><Toggle label="PvPrac client" on={settings.fpsMods} onChange={v => onChange({ fpsMods: v })} /></Card>
                <Card title={label("Open on Startup")} help="Starts the launcher when you sign in to your computer."><Toggle label={ur ? "کمپیوٹر کے ساتھ کھولیں" : "Open on startup"} on={settings.openOnStartup} onChange={v => onChange({ openOnStartup: v })} /></Card>
                <Card title={label("Startup behavior")} help="Whether the launcher starts hidden in the system tray or shows its window when it opens on startup." wide>
                  <Select label="Startup behavior" value={settings.startupMode} onChange={v => onChange({ startupMode: v })} options={[['tray', 'System tray'], ['window', 'Show window']]} /></Card>
                <Section>{ur ? 'رازداری اور انضمام' : 'PRIVACY & INTEGRATIONS'}</Section>
                <Card title={label("Discord RPC")} help="Shows PvpRac activity on your Discord profile when Discord is running and the PvpRac Discord application ID is configured in the build."><Toggle label={label("Discord RPC")} on={settings.discordRpc} onChange={v => onChange({ discordRpc: v })} /></Card>
                <Card title={label("Send Error Reports")} help="Automatically sends anonymous crash and error reports to help fix bugs. Off by default."><Toggle label={ur ? "خرابی کی رپورٹس بھیجیں" : "Send error reports"} on={settings.sendErrorReports} onChange={v => onChange({ sendErrorReports: v })} /></Card>
                <Card title={label("Game folder")} help={settings.gameDir} wide>
                  <div className="flex gap-2"><button className="btn-dark h-11 rounded-lg px-4 text-sm" onClick={async () => { const d = await window.api.pickDirectory(); if (d) onChange({ gameDir: d }) }}>Change</button>
                    <button className="btn-dark h-11 rounded-lg px-4 text-sm" onClick={() => window.api.openPath(settings.gameDir)}>Open</button></div></Card></>)}
              {tab === 'appearance' && (<>
                <Section>INTERFACE</Section>
                <Card title="Accent color" help="The color of buttons and highlights across the launcher." wide>
                  <div className="flex flex-wrap gap-3">{ACCENTS.map(([name, hex]) => {
                    const on = (settings.accent ?? '').toLowerCase() === hex.toLowerCase() || (!ACCENTS.some(([, h]) => h.toLowerCase() === (settings.accent ?? '').toLowerCase()) && hex === ACCENTS[0][1])
                    return <button key={hex} onClick={() => onChange({ accent: hex })} aria-label={name} aria-pressed={on} className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-bold transition ${on ? 'border-white/60 bg-white/10 text-white' : 'border-line text-white/60 hover:border-white/30'}`}>
                      <span className="h-5 w-5 rounded-md border border-white/30" style={{ background: hex }} />{name}</button>
                  })}</div></Card>
                <Card title="UI Scale" help="Make controls smaller to fit more on screen. 100 is the default size for your window." wide>
                  <div className="flex items-center gap-4"><input className={field + ' w-20'} inputMode="numeric" aria-label="UI scale value" value={settings.uiScale} onChange={e => onChange({ uiScale: Math.min(100, Math.max(50, num(e.target.value, 100))) })} />
                    <input type="range" aria-label="UI scale" className="flex-1" min={50} max={100} step={5} value={settings.uiScale} onChange={e => onChange({ uiScale: +e.target.value })} /></div></Card>
                <Card title="Animations" help="Turns launcher motion on or off, including the moving banner. Turn off to save battery." wide><Toggle label="Animations" on={settings.animations} onChange={v => onChange({ animations: v, bgMode: v ? 'smooth' : 'off' })} /></Card></>)}
              {tab === 'performance' && (<>
                <Section>LAUNCHER RENDERING</Section>
                <Card title="Graphics Renderer" help="Automatic lets the launcher pick. Choose Software if the launcher flickers or looks broken. Takes effect after a restart." wide>
                  <Select label="Graphics renderer" value={settings.graphicsRenderer} onChange={v => onChange({ graphicsRenderer: v })} options={[['auto', 'Automatic'], ['gpu', 'GPU'], ['software', 'Software']]} /></Card>
                <Card title="Background FPS" help="Frame rate of the launcher's animated background. Lower uses less CPU and battery." wide>
                  <Select label="Background FPS" value={settings.backgroundFps} onChange={v => onChange({ backgroundFps: v })} options={[[15, '15 FPS'], [24, '24 FPS'], [30, '30 FPS'], [60, '60 FPS']]} /></Card>
                <Card title="Smooth performance" help="Tuned Java garbage-collection flags for steadier frame times and fewer stutters. Recommended on." wide><Toggle label="Smooth performance" on={settings.performanceFlags} onChange={v => onChange({ performanceFlags: v })} /></Card>
                <Card title="Use fast graphics card" help="Windows laptops with two GPUs: makes Minecraft use the high-performance one. Recommended on." wide><Toggle label="Use fast graphics card" on={settings.highPerfGpu ?? true} onChange={v => onChange({ highPerfGpu: v })} /></Card>
                <Card title="Automatic updates" help="Installs new launcher versions by itself when you open the launcher, then restarts it. Recommended on." wide><Toggle label="Automatic updates" on={settings.autoUpdate ?? true} onChange={v => onChange({ autoUpdate: v })} /></Card></>)}
              {tab === 'java' && (<>
                <Section>MEMORY</Section>
                <Card title="Memory Allocation" help="How much RAM the game may use, in MB. 4096 suits most players; too much can cause lag." wide>
                  <div className="flex items-center gap-4"><input className={field + ' w-24'} inputMode="numeric" aria-label="Memory MB" value={settings.ramMb} onChange={e => onChange({ ramMb: Math.min(maxRam, Math.max(512, num(e.target.value, 4096))) })} />
                    <input type="range" aria-label="Memory" className="flex-1" min={2048} max={maxRam} step={512} value={Math.min(Math.max(settings.ramMb, 2048), maxRam)} onChange={e => onChange({ ramMb: +e.target.value })} /></div>
                  <div className="mt-1 text-xs text-mist/40">{(settings.ramMb / 1024).toFixed(1)} GB of {(sys.totalMemMb / 1024).toFixed(0)} GB installed</div></Card>
                <Section>JAVA RUNTIMES</Section>
                {runtimes.map(([k, f, name, help]) => (
                  <Card key={k} title={name} help={help + ' Leave off to use the Java the launcher downloads for you.'} wide>
                    <div className="flex items-center gap-3"><Toggle label={`Use custom ${name}`} on={settings.javaOverride[k]} onChange={v => onChange({ javaOverride: { ...settings.javaOverride, [k]: v } })} />
                      <input className={field} spellCheck={false} placeholder="Path to java / javaw" value={settings[f]} onChange={e => onChange({ [f]: e.target.value } as Partial<S>)} />
                      <button className="btn-dark h-11 shrink-0 rounded-lg px-4 text-sm" onClick={async () => { const d = await window.api.pickDirectory(); if (d) onChange({ [f]: d } as Partial<S>) }}>Browse</button></div></Card>))}
                <Section>LAUNCH COMMANDS</Section>
                <Card title="Java Arguments" help="Extra JVM flags separated by spaces. Leave empty unless you know you need them." wide>
                  <input className={field} spellCheck={false} placeholder="-XX:+UseG1GC" value={settings.jvmArgs} onChange={e => onChange({ jvmArgs: e.target.value })} /></Card>
                <Card title="Prelaunch Hook" help="A command that runs before the game starts."><input className={field} spellCheck={false} value={settings.prelaunchHook} onChange={e => onChange({ prelaunchHook: e.target.value })} /></Card>
                <Card title="Post Exit Hook" help="A command that runs after the game closes."><input className={field} spellCheck={false} value={settings.postExitHook} onChange={e => onChange({ postExitHook: e.target.value })} /></Card>
                <Card title="Wrapper Hook" help="A program that wraps the Java command, for example a profiler or gamemoderun."><input className={field} spellCheck={false} value={settings.wrapperHook} onChange={e => onChange({ wrapperHook: e.target.value })} /></Card>
                <Card title="Environment Variables" help="Extra environment variables for the game as KEY=VALUE, separated by semicolons."><input className={field} spellCheck={false} placeholder="KEY=VALUE;KEY2=VALUE" value={settings.envVars} onChange={e => onChange({ envVars: e.target.value })} /></Card></>)}
              {tab === 'window' && (<>
                <Section>GAME WINDOW</Section>
                <Card title="Fullscreen" help="Opens the game in fullscreen."><Toggle label="Fullscreen" on={settings.fullscreen} onChange={v => onChange({ fullscreen: v })} /></Card>
                <Card title="Resolution" help="Width and height of the game window. Default is 854 × 480."><div className="flex items-center gap-2 text-sm">
                  <input className={field + ' w-20'} inputMode="numeric" aria-label="Width" value={settings.width} disabled={settings.fullscreen} onChange={e => onChange({ width: num(e.target.value, 854) })} /><span className="text-mist/50">×</span>
                  <input className={field + ' w-20'} inputMode="numeric" aria-label="Height" value={settings.height} disabled={settings.fullscreen} onChange={e => onChange({ height: num(e.target.value, 480) })} /></div></Card>
                <Card title="Open Game Console on Launch" help="Shows the live game log window when you press Play, and on which screen." wide>
                  <Select label="Game console" value={settings.consoleOnLaunch} onChange={v => onChange({ consoleOnLaunch: v, showGameLog: v !== 'off' })} options={[['off', 'Off'], ['primary', 'Primary Screen'], ['secondary', 'Secondary Screen']]} /></Card>
                <Section>WHILE YOU PLAY</Section>
                <Card title="When a Game Starts" help="What the launcher does once the game window opens. It comes back when you quit the game." wide>
                  <Select label="When a game starts" value={settings.onGameStart} onChange={v => onChange({ onGameStart: v, closeOnLaunch: v === 'close' })} options={[['keep', 'Keep the launcher open'], ['minimize', 'Minimize the launcher'], ['close', 'Hide the launcher']]} /></Card></>)}
              {tab === 'about' && (<>
                <Section>VERSION</Section>
                <Card title="PvpRac Launcher"><span className="text-sm text-mist/80">{sys.appVersion}</span></Card>
                <Card title="Operating System"><span className="text-sm text-mist/80">{sys.platform}</span></Card>
                <Card title="Default game folder" help="Where the launcher stores game files by default."><span className="max-w-[260px] truncate text-xs text-mist/60">{sys.defaultGameDir}</span></Card>
                <Section>SUPPORT</Section>
                <Card title="Logs" help="Opens the folder with launcher and game logs."><button className="btn-dark h-11 rounded-lg px-4 text-sm" onClick={() => window.api.openLogs()}>Open</button></Card>
                <Card title="Export Debug" help="Opens the logs folder so you can share them when asking for help."><button className="btn-dark h-11 rounded-lg px-4 text-sm" onClick={() => window.api.openLogs()}>Export Debug</button></Card></>)}
              {tab === 'legal' && (<>
                <Section>DISCLOSURES</Section>
                <Card title="Licenses" help="Open-source licenses for software used by the launcher."><button className="btn-dark h-11 rounded-lg px-4 text-sm" onClick={() => setLicense(v => !v)}>{license ? 'Hide' : 'Open'}</button></Card>
                <Card title="Data" help="The launcher stores settings and accounts only on this computer. Error reports are sent only if you turn them on."><span className="text-xs text-mist/60">Stored locally</span></Card>
                {license && <div className="col-span-2 rounded-lg border border-line bg-[#0e1218] p-3 text-xs leading-relaxed text-mist/70">PvpRac is built with Electron, React, Tailwind CSS and Lucide icons, all under the MIT license. Minecraft is a trademark of Mojang Studios; PvpRac is not affiliated with Mojang or Microsoft. Java runtimes are Eclipse Temurin (GPLv2 with Classpath Exception).</div>}</>)}
              {tab === 'reset' && (<>
                <Section>RESTORE DEFAULTS</Section>
                <div className="col-span-2 rounded-2xl border-2 border-line bg-gradient-to-br from-[#191c22] to-[#101216] p-6">
                  <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-red-400/20 bg-red-500/10 text-red-300"><RotateCcw size={23}/></div>
                  <h4 className="font-display text-xl font-bold">Reset launcher settings</h4>
                  <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/55">Restore PvpRac preferences to their default values. Your Microsoft/offline accounts, installed game versions, profiles, worlds, mods, and screenshots will remain untouched.</p>
                  <div className="mt-5 flex flex-wrap items-center gap-3"><button className="h-11 rounded-lg border border-red-400/35 bg-red-950/55 px-5 text-sm font-bold text-red-200 transition hover:bg-red-900/65" onClick={() => setConfirm(true)}>Reset settings</button><span className="text-xs text-white/35">This only changes launcher preferences.</span></div>
                </div>
                <div className="col-span-2 flex items-start gap-3 rounded-xl border border-emerald-400/15 bg-emerald-400/[0.045] p-4"><ShieldCheck size={19} className="mt-0.5 shrink-0 text-emerald-300/75"/><p className="text-sm leading-relaxed text-white/55"><strong className="text-white/75">Your game data is safe.</strong> Resetting settings does not delete Minecraft installations, save files, resource packs, or account credentials.</p></div>
              </>)}
            </div>
          </section>
        </div>
        {confirm && <div className="absolute inset-0 z-[80] grid place-items-center rounded-2xl bg-black/75 p-5 backdrop-blur-sm" onClick={() => setConfirm(false)}>
          <div role="alertdialog" aria-modal="true" aria-labelledby="reset-title" className="w-full max-w-[460px] rounded-2xl border border-red-400/25 bg-[#15171c] p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-red-500/10 text-red-300"><RotateCcw size={22}/></div>
            <h3 id="reset-title" className="font-display text-2xl font-bold">Reset all settings?</h3>
            <p className="mt-2 text-sm leading-relaxed text-white/55">PvpRac will restore launcher preferences to their defaults. Accounts, profiles, installed versions, worlds, and mods will not be deleted.</p>
            <div className="mt-6 flex justify-end gap-2"><button className="btn-dark rounded-lg px-4 text-sm" onClick={() => setConfirm(false)}>Keep my settings</button><button className="h-11 rounded-lg border border-red-400/35 bg-red-700 px-4 text-sm font-bold text-white hover:bg-red-600" onClick={() => { onReset(); setConfirm(false) }}>Yes, reset settings</button></div>
          </div>
        </div>}
      </div>
    </div>)
}
