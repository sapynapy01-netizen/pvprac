import type { CSSProperties } from 'react'
// The launcher banners. Every Minecraft version keeps the same banner (picked by its minor version),
// so the Versions page, Home and the picker all look consistent.
const files = import.meta.glob('../assets/banners/b*.webp', { eager: true, import: 'default' }) as Record<string, string>
const list = Object.keys(files).sort().map(k => files[k])

// minor version -> banner number (1-based). Banner 2 (the desk by the window) is the Home background, so no version uses it. 1.21 gets the Trial Chambers art, 1.20 the raid art, and so on.
const BY_MINOR: Record<number, number> = { 8: 6, 9: 3, 10: 18, 11: 9, 12: 4, 13: 5, 14: 1, 15: 7, 16: 12, 17: 10, 18: 15, 19: 14, 20: 11, 21: 13 }
const SPARE = [17, 19, 20, 16, 8, 5, 21, 4]

function hash(id: string) { let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h }

export function bannerFor(mc: string): string {
  const m = /^1\.(\d+)/.exec(mc)
  const n = m ? BY_MINOR[Number(m[1])] : undefined
  const idx = n ?? SPARE[hash(mc) % SPARE.length]
  return list[Math.min(list.length - 1, Math.max(0, idx - 1))] ?? ''
}
export const allBanners = list

/** Which game generation a version string belongs to (release "1.21.4", pre-release "1.21.4-rc1", snapshot "24w14a", new scheme "26.1"). */
function minorOf(mc: string): number | null {
  const rel = /^1\.(\d+)/.exec(mc); if (rel) return Number(rel[1])
  const snap = /^(\d\d)w\d+/.exec(mc)
  if (snap) { const y = Number(snap[1]); return y <= 21 ? 18 : y === 22 ? 19 : y === 23 ? 20 : 21 }
  return null
}

export type BannerSpec = { src: string; style: CSSProperties; base: boolean }

/** Artwork for one exact version. The picture always belongs to the right game generation (1.18 → Deep Dark, 1.19 → The Wild,
 *  1.21 → Trial Chambers…). Base releases show it uncropped; every other release, patch, pre-release and snapshot gets the same
 *  family art with its own crop, zoom, colour grade and light glow, derived from the exact version string, so no two versions match. */
export function bannerSpec(mc: string): BannerSpec {
  const minor = minorOf(mc)
  const idx = minor !== null && BY_MINOR[minor] ? BY_MINOR[minor] : SPARE[hash(mc) % SPARE.length]
  const src = list[Math.min(list.length - 1, Math.max(0, idx - 1))] ?? ''
  const m = /^1\.(\d+)(?:\.(\d+))?$/.exec(mc)
  if (!!m && (m[2] === undefined || m[2] === '0')) return { src, base: true, style: { backgroundImage: `url(${src})`, backgroundSize: 'cover', backgroundPosition: 'center' } }
  const h = hash(mc) >>> 0, h2 = hash(mc + '#') >>> 0
  const zoom = 135 + (h % 75), x = 8 + (h2 % 85), y = 10 + ((h2 >>> 8) % 80)
  const hue = ((h >>> 5) % 50) - 25, sat = 100 + ((h >>> 11) % 35), br = 94 + ((h >>> 17) % 14)
  const gx = 10 + ((h2 >>> 4) % 80), gy = 5 + ((h2 >>> 12) % 60), gh = (h >>> 3) % 360
  return {
    src, base: false,
    style: {
      backgroundImage: `radial-gradient(circle at ${gx}% ${gy}%, hsl(${gh} 90% 62% / .30), transparent 46%), url(${src})`,
      backgroundSize: `auto, ${zoom}%`, backgroundPosition: `center, ${x}% ${y}%`,
      filter: `hue-rotate(${hue}deg) saturate(${sat}%) brightness(${br}%)`
    }
  }
}
