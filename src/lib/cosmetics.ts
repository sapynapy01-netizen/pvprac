import capePlain from '../assets/cosmetics/cape-plain.png'
import capeSharp from '../assets/cosmetics/cape-sharp.png'
import capeGlitch from '../assets/cosmetics/cape-glitch.png'
import capeFire from '../assets/cosmetics/cape-fire.png'
/** The cosmetics catalogue: 12 categories x 3 items, each drawn as animated pixel art (see CosmeticArt). */
export type Cat = 'cloaks' | 'wings' | 'auras' | 'shields' | 'pets' | 'back' | 'hats' | 'face' | 'arm' | 'boots' | 'trims' | 'emotes'
export type Rarity = 'common' | 'rare' | 'epic'
export type Anim = 'float' | 'pulse' | 'sparkle' | 'flap'
export interface Pal { o: string; a: string; b: string; c: string; d: string; e: string }
/** Animated texture sheet: frames are stacked vertically, each frame is a 64x32 cape layout. */
export interface Tex { url: string; frames: number; ms: number }
export interface Cosmetic { id: string; cat: Cat; name: string; rarity: Rarity; price: number; anim: Anim; sprite: string; pal: Pal; blurb: string; tex?: Tex; model?: string; credit?: string }

export const CATS: { id: Cat; label: string }[] = [
  { id: 'cloaks', label: 'Cloaks' }, { id: 'wings', label: 'Wings' }, { id: 'auras', label: 'Auras' }, { id: 'shields', label: 'Shields' },
  { id: 'pets', label: 'Pets' }, { id: 'back', label: 'Back' }, { id: 'hats', label: 'Hats' }, { id: 'face', label: 'Face' },
  { id: 'arm', label: 'Arm' }, { id: 'boots', label: 'Boots' }, { id: 'trims', label: 'Trims' }, { id: 'emotes', label: 'Emotes' }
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
const m = (id: string, cat: Cat, name: string, rarity: Rarity, price: number, model: string, blurb: string): Cosmetic => ({ id, cat, name, rarity, price, anim: 'float', sprite: 'pack', pal: P.night, blurb, model, credit: 'Cosmetica community model' })
const ct = (id: string, name: string, rarity: Rarity, price: number, tex: Tex, blurb: string): Cosmetic => ({ id, cat: 'cloaks', name, rarity, price, anim: 'float', sprite: 'cape', pal: P.night, blurb, tex, credit: 'Cosmetica community cape' })

export const COSMETICS: Cosmetic[] = [
  ct('cloak-plain', 'Crimson Spine', 'common', 0, { url: capePlain, frames: 4, ms: 900 }, 'A dark red cape with a white spine.'),
  ct('cloak-matrix', 'Sharpness Cape (Green)', 'rare', 1575, { url: capeSharp, frames: 15, ms: 1500 }, 'Green code rains down the cape.'),
  ct('cloak-glitch', 'Lightning Glitch', 'epic', 3600, { url: capeGlitch, frames: 15, ms: 1500 }, 'A bolt that glitches and tears.'),
  ct('cloak-fire', 'Fire Cape', 'epic', 4200, { url: capeFire, frames: 10, ms: 1000 }, 'A real flame burning on your back.'),
  c('wings-feather', 'wings', 'Feather Wings', 'common', 0, 'flap', 'wing-angel', P.snow, 'Soft white feathers that slowly flap.'),
  c('wings-inferno', 'wings', 'Inferno Wings', 'rare', 3000, 'flap', 'wing-bat', P.ember, 'Spiked wings lit from within.'),
  c('wings-prism', 'wings', 'Prism Fairy Wings', 'epic', 7500, 'sparkle', 'wing-fairy', P.mint, 'Glass-bright wings that throw sparkles.'),
  m('aura-binary', 'auras', 'Binary Aura', 'epic', 4200, 'aura-binary', 'Streams of code circle your body.'),
  m('aura-enchant', 'auras', 'Enchant Aura', 'epic', 3900, 'aura-enchant', 'Enchanting-table glyphs rise around you.'),
  m('aura-soul', 'auras', 'Soul Aura', 'rare', 2400, 'aura-soul', 'Soft soul wisps drift past.'),
  c('shield-oak', 'shields', 'Oak Round Shield', 'common', 0, 'float', 'shield', P.wood, 'A sturdy training shield.'),
  c('shield-obsidian', 'shields', 'Obsidian Aegis', 'rare', 1450, 'pulse', 'shield', P.night, 'Dark glass with a red core.'),
  c('shield-gilded', 'shields', 'Gilded Bulwark', 'epic', 3300, 'sparkle', 'shield', P.gold, 'Polished gold that glitters.'),
  c('pet-slime', 'pets', 'Slime Pal', 'common', 0, 'float', 'pet', P.slime, 'A bouncy little slime.'),
  c('pet-shadow', 'pets', 'Shadow Cub', 'rare', 2250, 'pulse', 'pet', P.night, 'Follows you with glowing eyes.'),
  c('pet-sunny', 'pets', 'Sunny Cub', 'epic', 4800, 'sparkle', 'pet', P.gold, 'A golden cub that shimmers.'),
  m('back-bag2', 'back', 'Traveller Pack', 'common', 0, 'back-bag2', 'Every adventurer starts here.'),
  m('back-bag1', 'back', 'Adventurer Bag', 'rare', 1250, 'back-bag1', 'A roomy bag with a flap and straps.'),
  c('back-star', 'back', 'Starforge Pack', 'epic', 3000, 'sparkle', 'pack', P.void, 'Packed with tiny stars.'),
  m('hat-vampire', 'hats', 'Vampire Hat', 'epic', 3800, 'hat-vampire', 'A tall hat with swept-back flaps.'),
  m('hat-kid', 'hats', 'Hat Kid', 'rare', 1500, 'hat-kid', 'A small top hat with stars.'),
  m('hat-meta', 'hats', 'Metaanie', 'common', 0, 'hat-meta', 'A cosy pointed beanie.'),
  c('face-shades', 'face', 'Pixel Shades', 'common', 0, 'float', 'glasses', P.night, 'Sunglasses, 8-bit style.'),
  c('face-visor', 'face', 'Cyber Visor', 'rare', 1700, 'pulse', 'glasses', P.frost, 'A scanning blue visor.'),
  c('face-neon', 'face', 'Neon Mask', 'epic', 3900, 'sparkle', 'glasses', P.rose, 'Glows in the dark.'),
  m('arm-fire', 'arm', 'Fire Arm', 'common', 0, 'arm-fire', 'Your arm wrapped in flame.'),
  m('arm-flame', 'arm', 'Purple Flame Arm', 'epic', 3600, 'arm-flame', 'An animated purple fire on your arm.'),
  c('arm-magma', 'arm', 'Magma Gauntlet', 'epic', 4100, 'sparkle', 'gaunt', P.ember, 'Cracks of lava in the metal.'),
  c('boots-trail', 'boots', 'Trail Boots', 'common', 0, 'float', 'boots', P.wood, 'Made for walking.'),
  c('boots-frost', 'boots', 'Frost Boots', 'rare', 1350, 'pulse', 'boots', P.frost, 'Leave a faint chill behind.'),
  c('boots-lava', 'boots', 'Lava Treads', 'epic', 3400, 'sparkle', 'boots', P.ember, 'Every step flickers.'),
  c('trim-stripe', 'trims', 'Stripe Trim', 'common', 0, 'float', 'trim', P.snow, 'Clean parallel stripes.'),
  c('trim-rune', 'trims', 'Gold Rune Trim', 'rare', 1900, 'pulse', 'trim', P.gold, 'Runes that glow softly.'),
  c('trim-weave', 'trims', 'Void Weave Trim', 'epic', 4400, 'sparkle', 'trim', P.void, 'Woven from dark thread.'),
  c('emote-smile', 'emotes', 'Smile', 'common', 0, 'float', 'emote-smile', P.gold, 'A friendly bubble.'),
  c('emote-gg', 'emotes', 'GG', 'rare', 1100, 'pulse', 'emote-gg', P.mint, 'Good game, every time.'),
  c('emote-fire', 'emotes', 'Fire Up', 'epic', 2600, 'sparkle', 'emote-fire', P.ember, 'Show you are on fire.')
]
export const byId = (id: string) => COSMETICS.find(x => x.id === id)
