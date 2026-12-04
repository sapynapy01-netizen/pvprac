import card from '../assets/accounts/card.webp'
import online from '../assets/accounts/mode-online.webp'
import offline from '../assets/accounts/mode-offline.webp'

export const modeArt = { online, offline }
function hash(s: string) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h }

/** The picture behind every account card; each account looks at a slightly different part of it. */
export function accountBanner(): string { return card }
export function accountCrop(seed: string): string { const h = hash(seed.toLowerCase()); return `${10 + (h % 80)}% ${20 + ((h >> 8) % 60)}%` }

const KEY = 'pvprac-acc-added-v1'
/** The day each account was first seen by this launcher (the card says "Added 12/4/2026"). */
export function addedOn(ids: string[]): Record<string, string> {
  let map: Record<string, string> = {}
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as unknown; if (v && typeof v === 'object') map = v as Record<string, string> } catch { /* ignore */ }
  let changed = false
  for (const id of ids) if (!map[id]) { map[id] = new Date().toISOString(); changed = true }
  if (changed) { try { localStorage.setItem(KEY, JSON.stringify(map)) } catch { /* storage unavailable */ } }
  return map
}
