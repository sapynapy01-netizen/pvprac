import { useRef } from 'react'
import type { Profile } from '@shared/types'
import { Icon, Logo } from './Icon'
import { PAGE_NAMES, type Page } from './TitleBar'

/** The Nocturne top bar: brand, current page, global search (Ctrl K), notifications, account, window controls. */
export function TopBar({ page, profiles, accountName, onAccount, onBell, onPage, onOpenProfile, onSearchMods }: {
  page: Page; profiles: Profile[]; accountName: string; onAccount: () => void; onBell: () => void
  onPage: (p: Page) => void; onOpenProfile: (id: string) => void; onSearchMods: (q: string) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const run = (raw: string) => {
    const v = raw.trim().toLowerCase()
    if (!v) return
    const p = profiles.find(x => x.name.toLowerCase().includes(v))
    const route = (Object.entries(PAGE_NAMES) as [Page, string][]).find(([id, n]) => id !== 'profile' && n.toLowerCase().includes(v))
    if (p) onOpenProfile(p.id)
    else if (route) onPage(route[0])
    else onSearchMods(raw.trim())
    if (input.current) input.current.value = ''
  }
  return (
    <header data-tauri-drag-region className="top drag">
      <div data-tauri-drag-region className="brand"><Logo /><span>PvpRac <small>LAUNCHER v{__APP_VERSION__}</small></span></div>
      <span data-tauri-drag-region className="tiny">{PAGE_NAMES[page]}</span>
      <div className="topsearch no-drag">
        <Icon name="search" />
        <input id="global-search" ref={input} placeholder="Search anything" aria-label="Search anything" onKeyDown={e => { if (e.key === 'Enter') run(e.currentTarget.value) }} />
        <span className="key">Ctrl K</span>
      </div>
      <button type="button" className="nb ghost no-drag" title="Notifications" onClick={onBell}>◉</button>
      <button type="button" className="nb nflex no-drag" onClick={onAccount}><Icon name="user" /> {accountName || 'No account'} ▾</button>
      <div className="nflex no-drag" style={{ gap: 0, marginRight: -19 }}>
        <button type="button" className="nb winbtn" aria-label="Minimize" onClick={() => window.api.win.minimize()}><Icon name="min" size={14} /></button>
        <button type="button" className="nb winbtn" aria-label="Maximize" onClick={() => window.api.win.toggleMaximize()}><Icon name="max" size={13} /></button>
        <button type="button" className="nb winbtn close" aria-label="Close" onClick={() => window.api.win.close()}><Icon name="close" size={15} /></button>
      </div>
    </header>
  )
}
