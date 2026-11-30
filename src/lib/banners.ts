import type { CSSProperties } from 'react'
// The 16 launcher banners. Every Minecraft version keeps the same banner (picked by its minor version),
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

/** Small seeded RNG so a version always gets the same picture. */
function rng(seed: number) { let t = seed >>> 0; return () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296 } }
const cache = new Map<string, string>()

/** Original voxel-skyline artwork drawn for one exact version: its own palette, skyline, moon/sun and lit windows.
 *  Generated once per version in a small canvas (no downloads, nothing bundled), then cached. */
function generated(mc: string): string {
  const hit = cache.get(mc); if (hit) return hit
  const R = rng(hash(mc) ^ 0x9e3779b9)
  const minor = /^1\.(\d+)/.exec(mc)?.[1]
  const hue = ((minor ? Number(minor) * 37 : hash(mc)) + Math.floor(R() * 40)) % 360
  const W = 180, H = 67
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const g = c.getContext('2d'); if (!g) return ''
  const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, `hsl(${hue} 55% 9%)`); sky.addColorStop(0.6, `hsl(${hue} 50% 24%)`); sky.addColorStop(1, `hsl(${(hue + 25) % 360} 55% 34%)`)
  g.fillStyle = sky; g.fillRect(0, 0, W, H)
  // sun or moon: a rotated cube with a glow
  const sx = 25 + R() * 130, sy = 8 + R() * 16, sz = 6 + R() * 5
  const glow = g.createRadialGradient(sx, sy, 1, sx, sy, 38); glow.addColorStop(0, `hsla(${(hue + 20) % 360} 90% 75% / .55)`); glow.addColorStop(1, 'transparent'); g.fillStyle = glow; g.fillRect(0, 0, W, H)
  g.save(); g.translate(sx, sy); g.rotate((R() - 0.5) * 0.7); g.fillStyle = `hsl(${(hue + 15) % 360} 80% 88%)`; g.fillRect(-sz / 2, -sz / 2, sz, sz); g.restore()
  // blocky clouds
  g.fillStyle = `hsla(${hue} 30% 70% / .12)`
  for (let i = 0; i < 5; i++) { const cx = R() * W, cy = 4 + R() * 20, cw = 14 + R() * 22; g.fillRect(cx, cy, cw, 2); g.fillRect(cx + 3, cy - 1, cw - 8, 1) }
  // three stepped skyline layers, far to near
  for (let layer = 0; layer < 3; layer++) {
    const base = 30 + layer * 13, light = 20 - layer * 8
    g.fillStyle = `hsl(${hue} ${30 - layer * 6}% ${Math.max(3, light)}%)`
    let x = 0
    while (x < W) {
      const w = 3 + Math.floor(R() * 8), h = 6 + Math.floor(R() * (22 - layer * 3))
      g.fillRect(x, base - h + (R() < 0.3 ? 1 : 0), w, H)
      if (R() < 0.25) g.fillRect(x + 1, base - h - 2, Math.max(1, w - 2), 2) // a step on top
      if (layer === 2 && R() < 0.3) { g.fillStyle = `hsl(${(hue + 160) % 360} 90% 62%)`; g.fillRect(x + 1, base - h + 3 + Math.floor(R() * 5), 1, 3); g.fillStyle = `hsl(${hue} ${30 - layer * 6}% ${Math.max(3, light)}%)` }
      x += w
    }
  }
  const fog = g.createLinearGradient(0, H * 0.55, 0, H); fog.addColorStop(0, 'transparent'); fog.addColorStop(1, 'hsla(0 0% 0% / .55)'); g.fillStyle = fog; g.fillRect(0, 0, W, H)
  const out = document.createElement('canvas'); out.width = 540; out.height = 201
  const o = out.getContext('2d'); if (!o) return ''
  o.imageSmoothingEnabled = false; o.drawImage(c, 0, 0, 540, 201)
  const url = out.toDataURL('image/webp', 0.8)
  cache.set(mc, url); return url
}

/** Each exact version gets its own picture. Base releases (1.21, 1.20, …) use the bundled artwork; every other
 *  release, patch and snapshot gets its own generated skyline, so no two versions share an image. */
export function bannerArt(mc: string): { src: string; style: CSSProperties } {
  const m = /^1\.(\d+)(?:\.(\d+))?$/.exec(mc)
  const isBase = !!m && (m[2] === undefined || m[2] === '0')
  if (isBase && BY_MINOR[Number(m![1])]) {
    const idx = BY_MINOR[Number(m![1])]
    return { src: list[Math.min(list.length - 1, Math.max(0, idx - 1))] ?? '', style: {} }
  }
  return { src: generated(mc), style: {} }
}
