/** The cosmetics catalogue: glasses and emotes, each drawn as animated pixel art (see CosmeticArt). */
export type Cat = 'cloaks' | 'wings' | 'auras' | 'shields' | 'pets' | 'back' | 'hats' | 'face' | 'arm' | 'boots' | 'trims' | 'emotes'
export type Rarity = 'common' | 'rare' | 'epic'
export type Anim = 'float' | 'pulse' | 'sparkle' | 'flap'
export interface Pal { o: string; a: string; b: string; c: string; d: string; e: string }
export interface Cosmetic { id: string; cat: Cat; name: string; rarity: Rarity; price: number; anim: Anim; sprite: string; pal: Pal; blurb: string }

export const CATS: { id: Cat; label: string }[] = [
  { id: 'face', label: 'Glasses' }, { id: 'emotes', label: 'Emotes' }
]
export const RARITY: Record<Rarity, { label: string; color: string }> = {
  common: { label: 'Starter', color: '#5b8bd9' }, rare: { label: 'Rare', color: '#9a6bd8' }, epic: { label: 'Epic', color: '#e0508f' }
}

const P = {
  ember: { o: '#2a0d0d', a: '#c0392b', b: '#ff6b4a', c: '#7d1f1a', d: '#ffd166', e: '#fff1c9' },
  frost: { o: '#0c2233', a: '#2e86c1', b: '#7fd8ff', c: '#1b4f72', d: '#e8fbff', e: '#ffffff' },
  void: { o: '#150a26', a: '#6c3bd1', b: '#a77bff', c: '#3a1a7a', d: '#ff5fd2', e: '#f3e6ff' },
  gold: { o: '#3a2a07', a: '#d4a017', b: '#ffd75e', c: '#8a6410', d: '#ff7a1a', e: '#fff7d6' },
  slime: { o: '#0f2a12', a: '#3fae49', b: '#8be08f', c: '#23662b', d: '#ffe28a', e: '#ffffff' },
  snow: { o: '#2b2f3a', a: '#d9dde8', b: '#ffffff', c: '#9aa3b8', d: '#ffd166', e: '#ffffff' },
  night: { o: '#08080c', a: '#2b2b36', b: '#4b4b5e', c: '#15151c', d: '#ff4d63', e: '#d9d9e6' },
  wood: { o: '#2b1a0c', a: '#8a5a2b', b: '#b9833f', c: '#5a3a1a', d: '#d9b26a', e: '#f3dcae' },
  mint: { o: '#0b2b25', a: '#1fa88a', b: '#6af0cf', c: '#0f6654', d: '#fff27a', e: '#ffffff' },
  rose: { o: '#2e0a1c', a: '#d6457f', b: '#ff8fb8', c: '#8a1f4d', d: '#ffe08a', e: '#fff0f6' }
}
const c = (id: string, cat: Cat, name: string, rarity: Rarity, price: number, anim: Anim, sprite: string, pal: Pal, blurb: string): Cosmetic => ({ id, cat, name, rarity, price, anim, sprite, pal, blurb })

export const COSMETICS: Cosmetic[] = [
  c('face-shades', 'face', 'Pixel Shades', 'common', 0, 'float', 'glasses', P.night, 'Sunglasses, 8-bit style.'),
  c('face-visor', 'face', 'Cyber Visor', 'rare', 1700, 'pulse', 'glasses', P.frost, 'A scanning blue visor.'),
  c('face-neon', 'face', 'Neon Mask', 'epic', 3900, 'sparkle', 'glasses', P.rose, 'Glows in the dark.'),
  c('emote-smile', 'emotes', 'Smile', 'common', 0, 'float', 'emote-smile', P.gold, 'A friendly bubble.'),
  c('emote-gg', 'emotes', 'GG', 'rare', 1100, 'pulse', 'emote-gg', P.mint, 'Good game, every time.'),
  c('emote-fire', 'emotes', 'Fire Up', 'epic', 2600, 'sparkle', 'emote-fire', P.ember, 'Show you are on fire.')
]
export const byId = (id: string) => COSMETICS.find(x => x.id === id)
