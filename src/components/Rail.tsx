import { Icon } from './Icon'
import type { Page } from './TitleBar'

const ITEMS: [Page, string, string][] = [
  ['home', 'Home', 'home'], ['profiles', 'Versions', 'versions'], ['servers', 'Servers', 'servers'], ['browse', 'Mods & Packs', 'mods'],
  ['wardrobe', 'Wardrobe', 'skin'], ['practice', 'Practice', 'practice'], ['quests', 'Quests', 'quests'], ['ingame', 'In-game', 'game']
]

export function Rail({ page, onPage }: { page: Page; onPage: (p: Page) => void }) {
  const active: Page = page === 'profile' ? 'profiles' : page === 'gamemods' || page === 'hud' ? 'ingame' : page
  return (
    <nav className="rail" aria-label="Main">
      {ITEMS.map(([id, label, icon]) => (
        <button key={id} type="button" title={label} aria-label={label} className={`nb ${active === id ? 'on' : ''}`} onClick={() => onPage(id)}><Icon name={icon} /></button>))}
      <div className="spacer" />
      <button type="button" title="Settings" aria-label="Settings" className={`nb ${page === 'settings' ? 'on' : ''}`} onClick={() => onPage('settings')}><Icon name="settings" /></button>
    </nav>
  )
}
