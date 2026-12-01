import type { CSSProperties } from 'react'
// The launcher banners. Every Minecraft version keeps the same banner (picked by its minor version),
// so the Versions page, Home and the picker all look consistent.
const files = import.meta.glob('../assets/banners/b*.webp', { eager: true, import: 'default' }) as Record<string, string>
const list = Object.keys(files).sort().map(k => files[k])

// minor version -> banner number (1-based). 1.21 gets the Trial Chambers art, 1.20 the raid art, and so on.
const BY_MINOR: Record<number, number> = { 8: 6, 9: 3, 10: 2, 11: 9, 12: 4, 13: 5, 14: 1, 15: 7, 16: 12, 17: 10, 18: 15, 19: 14, 20: 11, 21: 13 }
const SPARE = [17, 18, 19, 20, 8, 16]

function hash(id: string) { let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h }

export function bannerFor(mc: string): string {
  const m = /^1\.(\d+)/.exec(mc)
  const n = m ? BY_MINOR[Number(m[1])] : undefined
  const idx = n ?? SPARE[hash(mc) % SPARE.length]
  return list[Math.min(list.length - 1, Math.max(0, idx - 1))] ?? ''
}
export const allBanners = list

/** Every exact version gets artwork from the bundled Minecraft banners. Base releases keep their signature picture; patches and
 *  snapshots take a picture chosen by their exact version string with their own crop, so neighbours look different. */
export function bannerArt(mc: string): { src: string; style: CSSProperties; pos: string } {
  const m = /^1\.(\d+)(?:\.(\d+))?$/.exec(mc)
  const isBase = !!m && (m[2] === undefined || m[2] === '0')
  if (isBase && BY_MINOR[Number(m![1])]) {
    const idx = BY_MINOR[Number(m![1])]
    return { src: list[Math.min(list.length - 1, Math.max(0, idx - 1))] ?? '', style: {}, pos: 'center' }
  }
  const h = hash(mc)
  const x = 15 + (h % 71), y = 20 + ((h >>> 8) % 61)
  const pos = `${x}% ${y}%`
  return { src: list[(h >>> 4) % Math.max(1, list.length)] ?? '', style: { objectPosition: pos }, pos }
}
