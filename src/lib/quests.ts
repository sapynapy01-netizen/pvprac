import { useEffect, useState } from 'react'
import type { DiscordUser } from '@shared/types'
import { addCoins } from './loadout'

/** Quests and the daily reward. Everything is counted from what actually happens in the launcher (launching, play time, mods, versions,
 *  cosmetics, Home), and coins are added on this device only, like the rest of the store, until PvpRac has a server. */
export type Ev = 'launch' | 'minute' | 'mod' | 'version' | 'equip' | 'buy' | 'home' | 'discord'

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
  discord: DiscordUser | null
}

const KEY = 'pvprac-quests-v1'
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const yesterdayKey = () => { const d = new Date(); d.setDate(d.getDate() - 1); return dayKey(d) }
const fresh = (): QState => ({ day: dayKey(), today: {}, total: {}, claimed: [], streak: 0, lastDaily: '', discord: null })

function roll(s: QState): QState {
  const k = dayKey()
  if (s.day === k) return s
  // A new day: the daily quests start over, starter quests that were claimed stay claimed.
  return { ...s, day: k, today: {}, claimed: s.claimed.filter(id => QUESTS.find(q => q.id === id)?.kind !== 'daily') }
}
function load(): QState {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as QState | null
    if (s && typeof s.day === 'string') return roll({ ...fresh(), ...s })
  } catch { /* ignore */ }
  return fresh()
}
let state: QState = load()
const subs = new Set<() => void>()
function commit(next: QState) { state = next; try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* storage unavailable */ } subs.forEach(f => f()) }

export function useQuests(): QState {
  const [, tick] = useState(0)
  useEffect(() => { const f = () => tick(n => n + 1); subs.add(f); return () => { subs.delete(f) } }, [])
  // The page can stay open past midnight: show the new day right away and store it.
  useEffect(() => { if (state.day !== dayKey()) commit(roll(state)) })
  return state.day === dayKey() ? state : roll(state)
}

/** Something happened in the launcher. Counts towards today's quests and the starter quests. */
export function track(ev: Ev, n = 1) {
  const s = roll(state)
  commit({ ...s, today: { ...s.today, [ev]: (s.today[ev] ?? 0) + n }, total: { ...s.total, [ev]: (s.total[ev] ?? 0) + n } })
}

export const progress = (q: Quest, s: QState) => Math.min(q.goal, (q.kind === 'daily' ? s.today[q.ev] : s.total[q.ev]) ?? 0)
export const isDone = (q: Quest, s: QState) => progress(q, s) >= q.goal
export const isClaimed = (q: Quest, s: QState) => s.claimed.includes(q.id)

/** Pays out a finished quest once. Returns the coins that were added (0 when it is not finished or was already claimed). */
export function claim(id: string): number {
  const q = QUESTS.find(x => x.id === id); const s = roll(state)
  if (!q || !isDone(q, s) || s.claimed.includes(id)) return 0
  commit({ ...s, claimed: [...s.claimed, id] }); addCoins(q.coins)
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
  const s = roll(state); const info = streakInfo(s)
  if (info.taken) return 0
  const coins = STREAK[info.next]
  commit({ ...s, streak: info.count + 1, lastDaily: dayKey() }); addCoins(coins)
  return coins
}

/** Links the Discord account that is signed in to the Discord app on this PC. Returns null when Discord is not running. */
export async function connectDiscord(): Promise<DiscordUser | null> {
  let u: DiscordUser | null = null
  try { u = await window.api.discord.user() } catch { u = null }
  if (u) { const s = roll(state); commit({ ...s, discord: u, total: { ...s.total, discord: 1 }, today: { ...s.today, discord: 1 } }) }
  return u
}
export function disconnectDiscord() { const s = roll(state); commit({ ...s, discord: null, total: { ...s.total, discord: 0 } }) }

/** Time until the daily quests reset (local midnight). */
export function resetsIn() {
  const d = new Date(); const end = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)
  const ms = end.getTime() - d.getTime(); return { h: Math.floor(ms / 3600000), m: Math.floor((ms % 3600000) / 60000) }
}
