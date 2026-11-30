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
