import { useState } from 'react'
import { Icon } from './Icon'
import type { Page } from './TitleBar'

const ITEMS: [Page, string, string][] = [
  ['home', 'Home', 'home'], ['profiles', 'Versions', 'versions'], ['servers', 'Servers', 'servers'], ['browse', 'Mods & Packs', 'mods'],
  ['wardrobe', 'Wardrobe', 'skin']
]

export function Rail({ page, onPage }: { page: Page; onPage: (p: Page) => void }) {
  const active: Page = page === 'profile' ? 'profiles' : page === 'gamemods' || page === 'hud' ? 'ingame' : page
  // The label shows on hover, and disappears the moment the icon is pressed (until the pointer leaves and comes back).
  const [off, setOff] = useState<string | null>(null)
  const props = (id: Page, label: string) => ({
    'data-tip': label, 'aria-label': label, 'data-off': off === id ? '' : undefined,
    className: `nb ${active === id ? 'on' : ''}`,
    onClick: () => { setOff(id); onPage(id); (document.activeElement as HTMLElement | null)?.blur?.() },
    onMouseLeave: () => setOff(o => o === id ? null : o)
  })
  return (
    <nav className="rail" aria-label="Main">
      {ITEMS.map(([id, label, icon]) => <button key={id} type="button" {...props(id, label)}><Icon name={icon} /></button>)}
      <div className="spacer" />
      <button type="button" {...props('settings', 'Settings')}><Icon name="settings" /></button>
    </nav>
  )
}
