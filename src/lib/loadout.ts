import { useEffect, useState } from 'react'
import { COSMETICS, byId, type Cat } from './cosmetics'

/** Coins, owned items and the equipped loadout. Stored on this device only until PvpRac has a server. */
export interface StoreState { coins: number; owned: string[]; equipped: Partial<Record<Cat, string>> }
const KEY = 'pvprac-store-v1'
const START: StoreState = { coins: 2500, owned: COSMETICS.map(c => c.id), equipped: {} }
let state: StoreState = load()
const subs = new Set<() => void>()

function load(): StoreState {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as StoreState | null
    if (s && Array.isArray(s.owned)) {
      // Items that were removed from the catalogue (the old Glasses category) are dropped from saved data.
      const equipped = Object.fromEntries(Object.entries(s.equipped ?? {}).filter(([, id]) => byId(String(id)))) as StoreState['equipped']
      return { ...START, ...s, equipped, owned: Array.from(new Set([...START.owned, ...s.owned.filter(id => byId(id))])) }
    }
  } catch { /* ignore */ }
  return { ...START }
}
function commit(next: StoreState) { state = next; try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* storage unavailable */ } subs.forEach(f => f()) }

export const getStore = () => state
export function useStore(): StoreState { const [, tick] = useState(0); useEffect(() => { const f = () => tick(n => n + 1); subs.add(f); return () => { subs.delete(f) } }, []); return state }
export function buy(id: string): 'ok' | 'owned' | 'coins' | 'missing' {
  const it = byId(id); if (!it) return 'missing'
  if (state.owned.includes(id)) return 'owned'
  if (state.coins < it.price) return 'coins'
  commit({ ...state, coins: state.coins - it.price, owned: [...state.owned, id] }); return 'ok'
}
/** Quest rewards and the daily reward. */
export const addCoins = (n: number) => { if (n > 0) commit({ ...state, coins: state.coins + Math.floor(n) }) }
export const saveEquipped = (equipped: StoreState['equipped']) => commit({ ...state, equipped })
export const timeLeft = () => { const d = new Date(); const end = new Date(d.getFullYear(), d.getMonth() + 1, 1); const ms = end.getTime() - d.getTime(); return { d: Math.floor(ms / 86400000), h: Math.floor(ms / 3600000) % 24 } }
