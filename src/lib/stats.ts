import { useEffect, useRef, useSyncExternalStore } from 'react'
import type { LaunchState, Profile } from '@shared/types'

/** What the launcher has seen one account do: launches, how long the game took to open, and how long each session lasted.
 *  Counted from the moment 0.9.4 (or later) first ran for that account, and kept on this device only.
 *  Total play time is not counted here: the launcher already keeps it per version (Profile.playSeconds). */
export interface Stats {
  since: number
  launches: number
  /** Milliseconds from pressing Play to the game being up, newest last (the last 30). */
  launchMs: number[]
  fastest: number | null
  sessions: number
  sessionSec: number
  longestSec: number
  lastLaunch: number
  /** Launches per Minecraft version. */
  byVersion: Record<string, number>
  /** Seconds played per local day (YYYY-MM-DD), the last 21 days that had a session. */
  days: Record<string, number>
}

const keyFor = (accountId: string) => `pvprac-stats-v1:${accountId}`
const fresh = (): Stats => ({ since: Date.now(), launches: 0, launchMs: [], fastest: null, sessions: 0, sessionSec: 0, longestSec: 0, lastLaunch: 0, byVersion: {}, days: {} })
const EMPTY: Stats = fresh()
const cache = new Map<string, Stats>()
const subs = new Set<() => void>()

export function getStats(accountId: string | null): Stats {
  if (!accountId) return EMPTY
  const hit = cache.get(accountId); if (hit) return hit
  let s: Stats | null = null
  try {
    const raw = localStorage.getItem(keyFor(accountId))
    if (raw) { const p = JSON.parse(raw) as Partial<Stats>; s = { ...fresh(), ...p, launchMs: Array.isArray(p.launchMs) ? p.launchMs : [], byVersion: p.byVersion ?? {}, days: p.days && typeof p.days === 'object' ? p.days : {} } }
  } catch { /* unreadable: start again */ }
  const out = s ?? fresh()
  cache.set(accountId, out)
  if (!s) { try { localStorage.setItem(keyFor(accountId), JSON.stringify(out)) } catch { /* storage unavailable */ } }
  return out
}
function put(accountId: string, next: Stats) {
  cache.set(accountId, next)
  try { localStorage.setItem(keyFor(accountId), JSON.stringify(next)) } catch { /* storage unavailable */ }
  subs.forEach(f => f())
}
export const useStats = (accountId: string | null): Stats => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => getStats(accountId))

export function recordLaunch(accountId: string, ms: number, mc: string) {
  if (!(ms > 0)) return
  const s = getStats(accountId)
  put(accountId, {
    ...s, launches: s.launches + 1, launchMs: [...s.launchMs, Math.round(ms)].slice(-30), fastest: s.fastest === null ? Math.round(ms) : Math.min(s.fastest, Math.round(ms)),
    lastLaunch: Date.now(), byVersion: { ...s.byVersion, [mc]: (s.byVersion[mc] ?? 0) + 1 }
  })
}
export function recordSession(accountId: string, sec: number) {
  if (sec < 10) return   // a window that closed straight away is a failed start, not a session
  const s = getStats(accountId)
  const k = dayKey(new Date())
  const days = { ...s.days, [k]: (s.days[k] ?? 0) + Math.round(sec) }
  for (const old of Object.keys(days).sort().slice(0, -21)) delete days[old]
  put(accountId, { ...s, sessions: s.sessions + 1, sessionSec: s.sessionSec + sec, longestSec: Math.max(s.longestSec, sec), days })
}

const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const DAY_NAMES = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
/** The last seven days, oldest first, with the seconds played on each. */
export function weekActivity(s: Stats): { key: string; label: string; sec: number; today: boolean }[] {
  const out = []
  for (let i = 6; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i)
    const key = dayKey(d)
    out.push({ key, label: DAY_NAMES[d.getDay()], sec: s.days[key] ?? 0, today: i === 0 })
  }
  return out
}

export const averageMs = (s: Stats) => s.launchMs.length ? s.launchMs.reduce((a, b) => a + b, 0) / s.launchMs.length : null

// ---- measuring: Play pressed -> game running, and running -> closed
const pressed = new Map<string, { at: number; account: string }>()
/** Called when the player presses Play for a version. */
export const markPlay = (profileId: string, accountId: string | null) => { if (accountId) pressed.set(profileId, { at: performance.now(), account: accountId }) }

/** Watches the launch states and records launches and sessions for the account that pressed Play. */
export function useLaunchTracking(states: Record<string, LaunchState>, profiles: Profile[], activeAccount: string | null) {
  const live = useRef(new Map<string, { at: number; account: string }>())
  useEffect(() => {
    for (const [id, st] of Object.entries(states)) {
      const open = live.current.get(id)
      if (st.stage === 'running' && !open) {
        const p = pressed.get(id)
        const account = p?.account ?? activeAccount
        if (p && account) recordLaunch(account, performance.now() - p.at, profiles.find(x => x.id === id)?.mcVersion ?? 'unknown')
        pressed.delete(id)
        if (account) live.current.set(id, { at: Date.now(), account })
      } else if (st.stage !== 'running') {
        if (open) { recordSession(open.account, (Date.now() - open.at) / 1000); live.current.delete(id) }
        if ((st.stage === 'idle' || st.stage === 'error') && pressed.has(id)) pressed.delete(id)   // the start failed or was cancelled: not a launch
      }
    }
  }, [states]) // eslint-disable-line react-hooks/exhaustive-deps
}

// ---- formatting shared by the profile page
export function fmtPlay(sec: number): string {
  if (sec < 60) return sec <= 0 ? '0m' : '<1m'
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60)
  return h >= 100 ? `${h}h` : h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`
}
export const fmtMs = (ms: number | null) => ms === null ? 'No data' : ms < 10000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms / 1000)} s`
export function ago(iso: string | number | undefined): string {
  if (!iso) return 'Never'
  const t = typeof iso === 'number' ? iso : Date.parse(iso); if (!t) return 'Never'
  const s = Math.max(0, (Date.now() - t) / 1000)
  if (s < 60) return 'Just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) { const h = Math.floor(s / 3600); return `${h} hour${h === 1 ? '' : 's'} ago` }
  const d = Math.floor(s / 86400); if (d < 30) return `${d} day${d === 1 ? '' : 's'} ago`
  return new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}
