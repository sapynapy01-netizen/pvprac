import { useSyncExternalStore } from 'react'
import { COSMETICS, byId, type Cat } from './cosmetics'
import { claimLegacy, getActive, moveLegacy, onMigrate, subscribeIdentity } from './identity'

/** Coins, owned items and the equipped loadout of ONE identity (a Microsoft account, or the Discord account linked to an offline account).
 *  An offline account that has not linked Discord has nothing: `getStore()` returns an empty, read-only state for it.
 *  Stored on this device only until PvpRac has a server. */
export interface StoreState { coins: number; owned: string[]; equipped: Partial<Record<Cat, string>> }
const keyFor = (id: string) => `pvprac-store-v2:${id}`
const FREE = COSMETICS.filter(c => c.price === 0).map(c => c.id)
const LOCKED: StoreState = { coins: 0, owned: [], equipped: {} }
const cache = new Map<string, StoreState>()
const subs = new Set<() => void>()

/** Drops anything that is no longer in the catalogue (the old Glasses) and anything equipped that is not owned. */
function clean(s: Partial<StoreState>): StoreState {
  const owned = Array.from(new Set([...FREE, ...(Array.isArray(s.owned) ? s.owned : []).filter(id => byId(String(id)))]))
  const equipped = Object.fromEntries(Object.entries(s.equipped ?? {}).filter(([, id]) => byId(String(id)) && owned.includes(String(id)))) as StoreState['equipped']
  return { coins: Math.max(0, Math.floor(Number(s.coins) || 0)), owned, equipped }
}

function load(id: string): StoreState {
  const hit = cache.get(id); if (hit) return hit
  let s: StoreState | null = null
  try {
    const raw = localStorage.getItem(keyFor(id))
    if (raw) s = clean(JSON.parse(raw) as Partial<StoreState>)
    else if (claimLegacy(id)) {
      const old = localStorage.getItem('pvprac-store-v1')
      if (old) s = clean(JSON.parse(old) as Partial<StoreState>)   // what the player had before accounts owned their items
    }
  } catch { /* unreadable: start fresh */ }
  const out = s ?? { coins: 0, owned: [...FREE], equipped: {} }
  cache.set(id, out)
  return out
}
function commit(next: StoreState) {
  const id = getActive().key; if (!id) return
  cache.set(id, next)
  try { localStorage.setItem(keyFor(id), JSON.stringify(next)) } catch { /* storage unavailable */ }
  subs.forEach(f => f())
}

/** Moves everything saved under `from` to `to` (coins add up, items are combined) and clears `from`. */
function migrate(from: string, to: string) {
  if (from === to) return
  const a = load(from)
  const hadTo = !!localStorage.getItem(keyFor(to)) || cache.has(to)
  const b = hadTo ? load(to) : null
  const merged = b ? clean({ coins: a.coins + b.coins, owned: [...a.owned, ...b.owned], equipped: { ...a.equipped, ...b.equipped } }) : a
  cache.set(to, merged)
  try { localStorage.setItem(keyFor(to), JSON.stringify(merged)); localStorage.removeItem(keyFor(from)) } catch { /* storage unavailable */ }
  cache.delete(from); moveLegacy(from, to)
}
onMigrate(migrate)

export const getStore = (): StoreState => { const id = getActive().key; return id ? load(id) : LOCKED }
function subscribe(f: () => void) { subs.add(f); const off = subscribeIdentity(f); return () => { subs.delete(f); off() } }
export const useStore = (): StoreState => useSyncExternalStore(subscribe, getStore)

export function buy(id: string): 'ok' | 'owned' | 'coins' | 'missing' | 'locked' {
  const st = getStore(); if (!getActive().key) return 'locked'
  const it = byId(id); if (!it) return 'missing'
  if (st.owned.includes(id)) return 'owned'
  if (st.coins < it.price) return 'coins'
  commit({ ...st, coins: st.coins - it.price, owned: [...st.owned, id] }); return 'ok'
}
/** Quest rewards and the daily reward. */
export const addCoins = (n: number) => { if (n > 0 && getActive().key) commit({ ...getStore(), coins: getStore().coins + Math.floor(n) }) }
export const saveEquipped = (equipped: StoreState['equipped']) => { if (getActive().key) commit({ ...getStore(), equipped }) }
export const timeLeft = () => { const d = new Date(); const end = new Date(d.getFullYear(), d.getMonth() + 1, 1); const ms = end.getTime() - d.getTime(); return { d: Math.floor(ms / 86400000), h: Math.floor(ms / 3600000) % 24 } }
