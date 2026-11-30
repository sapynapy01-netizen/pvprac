import { Minus, Square, X } from 'lucide-react'

export type Page = 'home' | 'profiles' | 'servers' | 'browse' | 'settings' | 'profile'

export function TitleBar() {
  const btn = 'no-drag grid h-8 w-11 place-items-center text-mist/60 transition-colors hover:bg-white/10 hover:text-mist'
  return (
    <div data-tauri-drag-region className="drag absolute inset-x-0 top-0 z-30 flex h-9 items-center justify-between">
      <span data-tauri-drag-region className="pl-[88px] text-xs font-semibold tracking-wide text-mist/55">PvpRac Launcher <span className="text-mist/35">v{__APP_VERSION__}</span></span>
      <div className="flex">
        <button className={btn} aria-label="Minimize" onClick={() => window.api.win.minimize()}><Minus size={14} /></button>
        <button className={btn} aria-label="Maximize" onClick={() => window.api.win.toggleMaximize()}><Square size={11} /></button>
        <button className={btn + ' hover:!bg-red-600 hover:!text-white'} aria-label="Close" onClick={() => window.api.win.close()}><X size={15} /></button>
      </div>
    </div>
  )
}
