import { useEffect, useState, useSyncExternalStore } from 'react'
import { addCoins } from './loadout'
import { getActive, onMigrate, subscribeIdentity } from './identity'

/** The daily reward of ONE identity (a Microsoft account, or the Discord account linked to an offline account).
 *  It can be taken once every 24 hours, counted from the moment it was taken (not from midnight). Taking it again within 48 hours keeps the
 *  streak going; waiting longer starts it over. The amount grows with the streak and stops at MAX_REWARD from day MAX_DAY on.
 *  Coins are added on this device only, like the rest of the store, until PvpRac has a server. */
export const COOLDOWN_MS = 24 * 3600_000
const KEEP_MS = 48 * 3600_000
export const MAX_REWARD = 40
export const MIN_REWARD = 20
export const MAX_DAY = 15
/** Coins for streak day `n` (1 = first day): 20 on day 1, rising to 40 on day 15, and 40 for ever after. */
export const rewardFor = (n: number) => Math.min(MAX_REWARD, MIN_REWARD + Math.round((Math.max(1, n) - 1) * (MAX_REWARD - MIN_REWARD) / (MAX_DAY - 1)))

interface RState { streak: number; lastClaimAt: number }
const keyFor = (id: string) => `pvprac-rewards-v1:${id}`
const oldKey = (id: string) => `pvprac-quests-v2:${id}`   // 0.9.6 and older kept the daily reward together with the quests
const fresh = (): RState => ({ streak: 0, lastClaimAt: 0 })
const LOCKED: RState = fresh()
const cache = new Map<string, RState>()
const subs = new Set<() => void>()

function load(id: string): RState {
  const hit = cache.get(id); if (hit) return hit
  let s: RState | null = null
  try {
    const raw = localStorage.getItem(keyFor(id))
    if (raw) { const p = JSON.parse(raw) as Partial<RState>; s = { streak: Math.max(0, Number(p.streak) || 0), lastClaimAt: Math.max(0, Number(p.lastClaimAt) || 0) } }
    else {
      // Carry over the streak of the old calendar-day reward: it counts as taken at the start of the day it was taken on.
      const o = localStorage.getItem(oldKey(id))
      if (o) {
        const p = JSON.parse(o) as { streak?: number; lastDaily?: string }
        const t = p.lastDaily ? new Date(`${p.lastDaily}T00:00:00`).getTime() : 0
        if (t > 0 && Number(p.streak) > 0) s = { streak: Number(p.streak), lastClaimAt: t }
      }
    }
  } catch { /* unreadable: start fresh */ }
  const out = s ?? fresh(); cache.set(id, out); return out
}
function put(id: string, next: RState) {
  cache.set(id, next)
  try { localStorage.setItem(keyFor(id), JSON.stringify(next)) } catch { /* storage unavailable */ }
  subs.forEach(f => f())
}
function migrate(from: string, to: string) {
  if (from === to) return
  const a = load(from), b = load(to)
  const keep = b.lastClaimAt > a.lastClaimAt || (b.lastClaimAt === a.lastClaimAt && b.streak >= a.streak) ? b : a
  put(to, { ...keep })
  cache.delete(from)
  try { localStorage.removeItem(keyFor(from)); localStorage.removeItem(oldKey(from)) } catch { /* storage unavailable */ }
}
onMigrate(migrate)
function subscribe(f: () => void) { subs.add(f); const off = subscribeIdentity(f); return () => { subs.delete(f); off() } }
const cur = (): RState => { const id = getActive().key; return id ? load(id) : LOCKED }
/** The reward state of the signed-in identity. The same object until something changes. */
export const useRewards = (): RState => useSyncExternalStore(subscribe, cur)

export interface Reward {
  /** True when the reward can be taken now. */
  ready: boolean
  /** Milliseconds until it can be taken (0 when ready). */
  waitMs: number
  /** The streak that is still alive (0 when it was missed). */
  streak: number
  /** The streak day the next claim is. */
  day: number
  /** Coins the next claim gives. */
  coins: number
}
export function rewardStatus(s: RState, now = Date.now()): Reward {
  const since = now - s.lastClaimAt
  const alive = s.lastClaimAt > 0 && since >= 0 && since < KEEP_MS
  const streak = alive ? s.streak : 0
  const ready = s.lastClaimAt === 0 || since >= COOLDOWN_MS
  const waitMs = ready ? 0 : since < 0 ? COOLDOWN_MS : COOLDOWN_MS - since   // a clock that was turned back must not shorten the wait
  const day = streak + 1
  return { ready, waitMs, streak, day, coins: rewardFor(day) }
}

/** Takes the reward if 24 hours have passed. Returns the coins added (0 when it is not time yet or nobody is unlocked). */
export function claimDaily(): number {
  const id = getActive().key; if (!id) return 0
  const r = rewardStatus(load(id))
  if (!r.ready) return 0
  put(id, { streak: r.day, lastClaimAt: Date.now() }); addCoins(r.coins)
  return r.coins
}

/** "13h 05m" / "4m 09s": the wait until the next reward. */
export function fmtWait(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000))
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m ${String(sec).padStart(2, '0')}s`
}

/** Re-reads the clock every second, but only while there is something counting down. */
export function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) { setNow(Date.now()); return }
    setNow(Date.now())
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [active])
  return now
}
