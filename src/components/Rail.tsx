import { useState } from 'react'
import { House, LayoutGrid, Server, Box, Shirt, Settings, ShoppingBag, Gift, Clapperboard, Users, UserRound } from 'lucide-react'
import { badgeCount, useSocial } from '../lib/social'
import type { ComponentType } from 'react'
import type { Page } from './TitleBar'

type Ico = ComponentType<{ size?: number; strokeWidth?: number }>
// One icon family, one size, one stroke weight: the rail reads as a balanced set.
const ITEMS: [Page, string, Ico][] = [
  ['home', 'Home', House], ['profiles', 'Versions', LayoutGrid], ['servers', 'Servers', Server], ['browse', 'Mods & Packs', Box],
  ['wardrobe', 'Wardrobe', Shirt], ['store', 'Store', ShoppingBag], ['clips', 'Clips', Clapperboard], ['rewards', 'Rewards', Gift], ['social', 'Social', Users], ['accounts', 'Accounts', UserRound]
]

export function Rail({ page, onPage }: { page: Page; onPage: (p: Page) => void }) {
  const active: Page = page === 'profile' ? 'profiles' : page === 'player' ? 'home' : page === 'gamemods' || page === 'hud' ? 'ingame' : page
  // The label shows on hover, and disappears the moment the icon is pressed (until the pointer leaves and comes back).
  const badge = badgeCount(useSocial())
  const [off, setOff] = useState<string | null>(null)
  const props = (id: Page, label: string) => ({
    'aria-label': label,
    className: `nb ${active === id ? 'on' : ''}`,
    onClick: () => { setOff(id); onPage(id); (document.activeElement as HTMLElement | null)?.blur?.() },
    onMouseLeave: () => setOff(o => o === id ? null : o)
  })
  return (
    <nav className="rail" aria-label="Main">
      {ITEMS.map(([id, label, Ico]) => <button key={id} type="button" {...props(id, label)}><Ico size={24} strokeWidth={1.6} />{id === 'social' && badge > 0 && <i className="rail-badge" aria-label={`${badge} new`}>{badge > 9 ? '9+' : badge}</i>}</button>)}
      <div className="spacer" />
      <button type="button" {...props('settings', 'Settings')}><Settings size={24} strokeWidth={1.6} /></button>
    </nav>
  )
}
