import { ModelIcon } from './CModel'
import { useMemo } from 'react'
import type { Cosmetic, Pal } from '../lib/cosmetics'

/** 8-column half sprites are mirrored to 16; 16-column sprites are used as drawn. '.' is empty. o outline, a main, b light, c dark, d accent, e glow. */
const H: Record<string, string[]> = {
  cloak: ['........', '...ooooo', '..oaaaaa', '..oabbbb', '..oabbdd', '..oabbbb', '..oaabbb', '..oaaabb', '..ocaaab', '..ocaaaa', '..occaaa', '..ocacaa', '..occcaa', '..oocccc', '...ooooo', '........'],
  'wing-angel': ['........', '..oo....', '.oaao...', 'oabbao..', 'obbbbao.', 'obbbbbao', 'oabbbbbb', '.oabbbbb', '.obabbbb', '..obbabb', '..oabbba', '...oabba', '...ooabb', '....ooab', '.....ooo', '........'],
  'wing-bat': ['o.......', 'oo......', 'obo.....', 'obbo..oo', 'obbboobo', 'obbbbbbo', '.obbbbbb', '.oobbbbb', '..oobbbb', '..o.obbb', '..o..obb', '..o...ob', '..o....o', '........', '........', '........'],
  'wing-fairy': ['..oooo..', '.oaaaao.', 'oabbbbao', 'oabeebbo', 'oabbbbbo', '.oabbbbo', '..oooabo', '....oabo', '...oabbo', '..oabbbo', '..oabbbo', '...oabbo', '....oooo', '........', '........', '........'],
  shield: ['........', '.ooooooo', '.oaaaaaa', '.oabbbbb', '.oabddde', '.oabdeee', '.oabddde', '.oabbbbb', '.oaabbbb', '..oaabbb', '..oaaabb', '...oaaab', '....ooaa', '.....ooo', '........', '........'],
  pet: ['........', '..o.....', '.oao.ooo', '.oaoooaa', '.oaaaaaa', 'oaaeeaaa', 'oaaeoaaa', 'oaaaaaaa', 'oaaaadda', '.oaaaaaa', '.oabbbbb', '.oabbbbb', '..oaaaaa', '..oo.ooo', '........', '........'],
  pack: ['........', '...ooooo', '..oaaaaa', '.oabbbbb', '.oabbbbb', '.oabccdd', '.oabccdd', '.oabbbbb', '.oaabbbb', '.oaaabbb', '.oaaaaaa', '.ocaaaaa', '.ooooooo', '........', '........', '........'],
  'hat-top': ['........', '........', '....oooo', '...oaaaa', '...oaaaa', '...oaaaa', '...oaaaa', '...odddd', '...oaaaa', 'oooooooo', 'obbbbbbb', 'oaaaaaaa', '.ooooooo', '........', '........', '........'],
  'hat-wiz': ['........', '.......o', '......oa', '......oa', '....ooaa', '....oaaa', '...oaaaa', '...oaadd', '..oaaaaa', 'oooooooo', 'obbbbbbb', 'oaaaaaaa', '.ooooooo', '........', '........', '........'],
  'hat-crown': ['........', '........', 'o..o..o.', 'oo.oo.oo', 'oaooaoao', 'oaaaaaaa', 'obbdbbdb', 'oaaaaaaa', 'oooooooo', '........', '........', '........', '........', '........', '........', '........'],
  glasses: ['........', '........', '........', '........', '........', 'oooooo..', 'oeebbboo', 'oebbbbo.', 'obbbbbo.', 'oooooo..', '........', '........', '........', '........', '........', '........'],
  gaunt: ['........', '........', '..oooooo', '..oaaaaa', '..oabbbb', '..oaaaaa', '..ooooo.', '..odddd.', '..oaaaa.', '..oaaaa.', '..oabba.', '..oaaaa.', '..ooooo.', '........', '........', '........'],
  boots: ['........', '........', '........', '..oooooo', '..oaaaaa', '..oabbbb', '..oabbbb', '..oaaaaa', '..oaaaaa', '.oaaaaaa', 'oaaaaaaa', 'obbbbbbb', 'oooooooo', '........', '........', '........'],
  trim: ['........', '..oooooo', '.oaaaaaa', 'oaaddddd', 'oaaaaaaa', 'oabbbbbb', 'oabddddd', 'oabbbbbb', 'oaaaaaaa', 'oaaddddd', 'oaaaaaaa', '.oaaaaaa', '..oooooo', '........', '........', '........']
}
/** Speech-bubble emotes are built from a 12x6 pattern: x feature, d accent, e glow, . fill. */
const EM: Record<string, string[]> = {
  'emote-smile': ['............', '...x....x...', '...x....x...', '............', '..x......x..', '...xxxxxx...'],
  'emote-gg': ['............', '.dddd.dddd..', '.d....d.....', '.d.dd.d.dd..', '.d..d.d..d..', '.dddd.dddd..'],
  'emote-fire': ['.....d......', '....dd..d...', '...ddedd.d..', '..ddeeedd...', '..dddeedd...', '...dddddd...']
}
const bubble = (inner: string[]): string[] => {
  const map = (ch: string) => ch === 'x' ? 'o' : ch === '.' ? 'a' : ch
  const full = ['................', '..oooooooooooo..', '.oaaaaaaaaaaaao.']
  inner.forEach(r => full.push('.o' + r.split('').map(map).join('') + 'o.'))
  full.push('.oaaaaaaaaaaaao.', '..oooooooooooo..', '....oo..........', '...o............')
  while (full.length < 16) full.push('................')
  return full.slice(0, 16)
}

const pad = (r: string, n: number) => (r + '.'.repeat(n)).slice(0, n)
function grid(sprite: string): string[] {
  if (EM[sprite]) return bubble(EM[sprite])
  if (sprite === 'aura') return auraGrid()
  const half = H[sprite] ?? H.cloak
  const rows = half.map(r => pad(r, 8)); while (rows.length < 16) rows.push('........')
  return rows.slice(0, 16).map(r => r + r.split('').reverse().join(''))
}
/** A ring of dots with a bright head: it rotates, so one frame is enough. */
function auraGrid(): string[] {
  const g = Array.from({ length: 16 }, () => Array(16).fill('.'))
  const n = 14
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2
    const x = Math.round(7.5 + Math.cos(t) * 6.2), y = Math.round(7.5 + Math.sin(t) * 6.2)
    g[y][x] = i % 4 === 0 ? 'e' : i % 2 === 0 ? 'b' : 'a'
  }
  for (const [x, y] of [[7, 7], [8, 7], [7, 8], [8, 8]]) g[y][x] = 'd'
  return g.map(r => r.join(''))
}

const colour = (p: Pal, ch: string) => (p as unknown as Record<string, string>)[ch]

/** One animated cosmetic. `anim` is chosen by the catalogue; reduced-motion users see it still (see CSS). */
/** A real cape texture shown flat (outer side), playing its animation frames. */
function CapeArt({ tex, size, still }: { tex: NonNullable<Cosmetic['tex']>; size: number; still: boolean }) {
  const f = tex.frames, D = f * 32 - 16, h = size * 0.92
  return (
    <span className={`capeart ${still ? 'still' : ''}`} style={{ width: h * 0.625, height: h, backgroundImage: `url(${tex.url})`, backgroundSize: `640% ${f * 200}%`, ['--px' as string]: `${(1 / 54) * 100}%`, ['--p0' as string]: `${(1 / D) * 100}%`, ['--p1' as string]: `${((32 * f + 1) / D) * 100}%`, ['--ms' as string]: `${tex.ms}ms`, ['--n' as string]: f }} />
  )
}

export function CosmeticArt({ item, size = 96, still = false }: { item: Pick<Cosmetic, 'sprite' | 'pal' | 'anim' | 'cat'> & Partial<Pick<Cosmetic, 'tex' | 'model'>>; size?: number; still?: boolean }) {
  const g = useMemo(() => grid(item.sprite), [item.sprite])
  const rects = useMemo(() => {
    const out: { x: number; y: number; f: string; left: boolean }[] = []
    g.forEach((row, y) => row.split('').forEach((ch, x) => { if (ch !== '.') out.push({ x, y, f: colour(item.pal, ch), left: x < 8 }) }))
    return out
  }, [g, item.pal])
  if (item.model) return <span className="cart capewrap" style={{ width: size, height: size }}><ModelIcon id={item.model} size={size} still={still} /></span>
  if (item.tex) return <span className="cart capewrap" style={{ width: size, height: size }}><CapeArt tex={item.tex} size={size} still={still} /></span>
  const two = item.cat === 'wings'
  return (
    <span className={`cart ${still ? 'still' : item.anim} cat-${item.cat}`} style={{ width: size, height: size, ['--glow' as string]: item.pal.b }}>
      <svg viewBox="0 0 16 16" shapeRendering="crispEdges" width={size} height={size} aria-hidden="true">
        {two
          ? (<><g className="half l">{rects.filter(r => r.left).map(r => <rect key={`${r.x}-${r.y}`} x={r.x} y={r.y} width="1" height="1" fill={r.f} />)}</g>
              <g className="half r">{rects.filter(r => !r.left).map(r => <rect key={`${r.x}-${r.y}`} x={r.x} y={r.y} width="1" height="1" fill={r.f} />)}</g></>)
          : rects.map(r => <rect key={`${r.x}-${r.y}`} x={r.x} y={r.y} width="1" height="1" fill={r.f} />)}
      </svg>
      {!still && item.anim === 'sparkle' && <span className="sp"><i /><i /><i /><i /></span>}
      {!still && <span className="shine" />}
    </span>
  )
}
