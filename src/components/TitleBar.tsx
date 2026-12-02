export type Page = 'home' | 'profiles' | 'profile' | 'servers' | 'browse' | 'wardrobe' | 'store' | 'practice' | 'quests' | 'ingame' | 'gamemods' | 'hud' | 'settings'

export const PAGE_NAMES: Record<Page, string> = {
  home: 'Home', profiles: 'Versions', profile: 'Instance', servers: 'Servers', browse: 'Mods & Packs', wardrobe: 'Wardrobe', store: 'Store', practice: 'Practice',
  quests: 'Quests', ingame: 'In-game', gamemods: 'Client mods', hud: 'HUD editor', settings: 'Settings'
}
