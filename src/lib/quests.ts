import { useSyncExternalStore } from 'react'
import { addCoins } from './loadout'
import { claimLegacy, getActive, onMigrate, subscribeIdentity } from './identity'

/** Quests and the daily reward of ONE identity (a Microsoft account, or the Discord account linked to an offline account), so every account
 *  has its own progress. Everything is counted from what actually happens in the launcher (launching, play time, mods, versions, cosmetics, Home),
 *  and coins are added on this device only, like the rest of the store, until PvpRac has a server. */
export type Ev = 'launch' | 'minute' | 'mod' | 'version' | 'equip' | 'buy' | 'home' | 'discord'   // 'discord' is true while a Discord account is linked

export interface Quest {
  id: string
  kind: 'daily' | 'starter'
  title: string
  desc: string
  ev: Ev
  goal: number
  coins: number
  icon: 'play' | 'clock' | 'mod' | 'version' | 'shirt' | 'bag' | 'home' | 'discord' | 'star'
  /** Opens the page where the quest is done. */
  go?: 'profiles' | 'browse' | 'wardrobe' | 'store' | 'home'
}

export const QUESTS: Quest[] = [
  { id: 'd-launch', kind: 'daily', title: 'Drop in', desc: 'Launch the game once today', ev: 'launch', goal: 1, coins: 25, icon: 'play', go: 'home' },
  { id: 'd-play', kind: 'daily', title: 'Warm up', desc: 'Play for 20 minutes today', ev: 'minute', goal: 20, coins: 60, icon: 'clock', go: 'home' },
  { id: 'd-mod', kind: 'daily', title: 'Tune your game', desc: 'Install a mod or pack today', ev: 'mod', goal: 1, coins: 40, icon: 'mod', go: 'browse' },
  { id: 'd-equip', kind: 'daily', title: 'Fresh look', desc: 'Equip a cosmetic today', ev: 'equip', goal: 1, coins: 30, icon: 'shirt', go: 'wardrobe' },
  { id: 's-discord', kind: 'starter', title: 'Connect Discord', desc: 'Link the Discord account on this PC', ev: 'discord', goal: 1, coins: 150, icon: 'discord' },
  { id: 's-version', kind: 'starter', title: 'Make your own version', desc: 'Create a version of the game', ev: 'version', goal: 1, coins: 75, icon: 'version', go: 'profiles' },
  { id: 's-mod', kind: 'starter', title: 'First mod', desc: 'Install your first mod', ev: 'mod', goal: 1, coins: 75, icon: 'mod', go: 'browse' },
  { id: 's-home', kind: 'starter', title: 'Make Home yours', desc: 'Save your own look in Customize Home', ev: 'home', goal: 1, coins: 50, icon: 'home', go: 'home' },
  { id: 's-buy', kind: 'starter', title: 'Shopper', desc: 'Buy something in the Store', ev: 'buy', goal: 1, coins: 50, icon: 'bag', go: 'store' },
  { id: 's-launch', kind: 'starter', title: 'Regular', desc: 'Launch the game 10 times', ev: 'launch', goal: 10, coins: 120, icon: 'play', go: 'home' },
  { id: 's-hours', kind: 'starter', title: 'Marathon', desc: 'Play for 5 hours in total', ev: 'minute', goal: 300, coins: 300, icon: 'star', go: 'home' }
]

/** Coins for each day of the daily streak. After day 7 the cycle starts again. */
export const STREAK = [20, 30, 40, 50, 60, 80, 150]

interface QState {
  day: string
  today: Partial<Record<Ev, number>>
  total: Partial<Record<Ev, number>>
  /** Starter quests already claimed, and daily quests claimed today. */
  claimed: string[]
  streak: number
  lastDaily: string
}

const keyFor = (id: string) => `pvprac-quests-v2:${id}`
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const yesterdayKey = () => { const d = new Date(); d.setDate(d.getDate() - 1); return dayKey(d) }
const fresh = (): QState => ({ day: dayKey(), today: {}, total: {}, claimed: [], streak: 0, lastDaily: '' })
const LOCKED: QState = fresh()

function roll(s: QState): QState {
  const k = dayKey()
  if (s.day === k) return s
  // A new day: the daily quests start over, starter quests that were claimed stay claimed.
  return { ...s, day: k, today: {}, claimed: s.claimed.filter(id => QUESTS.find(q => q.id === id)?.kind !== 'daily') }
}
const cache = new Map<string, QState>()
const subs = new Set<() => void>()
function load(id: string): QState {
  const hit = cache.get(id); if (hit) return hit
  let s: QState | null = null
  try {
    const raw = localStorage.getItem(keyFor(id))
    const old = raw ? null : claimLegacy(id) ? localStorage.getItem('pvprac-quests-v1') : null
    const parsed = JSON.parse(raw ?? old ?? 'null') as QState | null
    if (parsed && typeof parsed.day === 'string') s = { ...fresh(), ...parsed, claimed: Array.isArray(parsed.claimed) ? parsed.claimed : [] }
  } catch { /* unreadable: start fresh */ }
  const out = s ?? fresh(); cache.set(id, out); return out
}
function put(next: QState) {
  const id = getActive().key; if (!id) return
  cache.set(id, next)
  try { localStorage.setItem(keyFor(id), JSON.stringify(next)) } catch { /* storage unavailable */ }
  subs.forEach(f => f())
}
/** The state of the signed-in identity, moved on to today when midnight has passed. Always the same object until something changes. */
function cur(): QState {
  const id = getActive().key; if (!id) return LOCKED
  const s = load(id)
  if (s.day === dayKey()) return s
  const r = roll(s); cache.set(id, r); return r
}
/** Moves the quest progress saved under `from` to `to`; when both have some, the better of each number is kept and claims are combined. */
function migrate(from: string, to: string) {
  if (from === to) return
  const a = roll(load(from))
  const hadTo = !!localStorage.getItem(keyFor(to)) || cache.has(to)
  let out = a
  if (hadTo) {
    const b = roll(load(to))
    const best = (x: Partial<Record<Ev, number>>, y: Partial<Record<Ev, number>>) => { const o: Partial<Record<Ev, number>> = { ...x }; for (const [k, v] of Object.entries(y)) o[k as Ev] = Math.max(o[k as Ev] ?? 0, v ?? 0); return o }
    const keep = b.streak > a.streak || (b.streak === a.streak && b.lastDaily > a.lastDaily) ? b : a
    out = { day: dayKey(), today: best(a.today, b.today), total: best(a.total, b.total), claimed: Array.from(new Set([...a.claimed, ...b.claimed])), streak: keep.streak, lastDaily: keep.lastDaily }
    if (a.lastDaily === dayKey() || b.lastDaily === dayKey()) out.lastDaily = dayKey()
  }
  cache.set(to, out)
  try { localStorage.setItem(keyFor(to), JSON.stringify(out)); localStorage.removeItem(keyFor(from)) } catch { /* storage unavailable */ }
  cache.delete(from)
}
onMigrate(migrate)
function subscribe(f: () => void) { subs.add(f); const off = subscribeIdentity(f); return () => { subs.delete(f); off() } }
export const useQuests = (): QState => useSyncExternalStore(subscribe, cur)
export const getQuests = cur

/** Something happened in the launcher. Counts towards today's quests and the starter quests of the signed-in identity. */
export function track(ev: Ev, n = 1) {
  if (!getActive().key) return
  const s = cur()
  put({ ...s, today: { ...s.today, [ev]: (s.today[ev] ?? 0) + n }, total: { ...s.total, [ev]: (s.total[ev] ?? 0) + n } })
}

const linked = () => !!getActive().discord
export const progress = (q: Quest, s: QState, isLinked = linked()) => q.ev === 'discord' ? (isLinked ? 1 : 0) : Math.min(q.goal, (q.kind === 'daily' ? s.today[q.ev] : s.total[q.ev]) ?? 0)
export const isDone = (q: Quest, s: QState, isLinked = linked()) => progress(q, s, isLinked) >= q.goal
export const isClaimed = (q: Quest, s: QState) => s.claimed.includes(q.id)

/** Pays out a finished quest once. Returns the coins that were added (0 when it is not finished or was already claimed). */
export function claim(id: string): number {
  const q = QUESTS.find(x => x.id === id); const s = cur()
  if (!q || !getActive().key || !isDone(q, s) || s.claimed.includes(id)) return 0
  put({ ...s, claimed: [...s.claimed, id] }); addCoins(q.coins)
  return q.coins
}

/** Where the streak stands: which day of the 7 is next, and whether today's reward was already taken. */
export function streakInfo(s: QState): { next: number; taken: boolean; count: number } {
  const taken = s.lastDaily === dayKey()
  const alive = taken || s.lastDaily === yesterdayKey()
  const count = alive ? s.streak : 0
  return { next: taken ? (count - 1) % STREAK.length : count % STREAK.length, taken, count }
}
export function claimDaily(): number {
  if (!getActive().key) return 0
  const s = cur(); const info = streakInfo(s)
  if (info.taken) return 0
  const coins = STREAK[info.next]
  put({ ...s, streak: info.count + 1, lastDaily: dayKey() }); addCoins(coins)
  return coins
}

/** Time until the daily quests reset (local midnight). */
export function resetsIn() {
  const d = new Date(); const end = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)
  const ms = end.getTime() - d.getTime(); return { h: Math.floor(ms / 3600000), m: Math.floor((ms % 3600000) / 60000) }
}
