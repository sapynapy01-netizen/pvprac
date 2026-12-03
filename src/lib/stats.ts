import { useSyncExternalStore } from 'react'
import type { AccountStats } from '@shared/types'

/** What the launcher has seen one account do: launches, how long the game took to open, and how long each session lasted.
 *  The launcher itself records these (in Rust), at the moment the game really opens and the moment it closes, and keeps them on this device.
 *  Total play time is not counted here: the launcher keeps it per version (Profile.playSeconds). */
export type Stats = AccountStats

const fresh = (): Stats => ({ since: Date.now(), launches: 0, launchMs: [], fastest: null, sessions: 0, sessionSec: 0, longestSec: 0, lastLaunch: 0, byVersion: {}, days: {} })
const EMPTY: Stats = fresh()
const cache = new Map<string, Stats>()
const asked = new Set<string>()
const subs = new Set<() => void>()
const oldKey = (accountId: string) => `pvprac-stats-v1:${accountId}`   // 0.9.6 and older counted in the window itself

function normal(p: Partial<Stats> | null | undefined): Stats {
  const f = fresh()
  return { ...f, ...(p ?? {}), launchMs: Array.isArray(p?.launchMs) ? p!.launchMs : [], byVersion: p?.byVersion ?? {}, days: p?.days && typeof p.days === 'object' ? p.days : {} }
}
function put(accountId: string, s: Stats) { cache.set(accountId, s); subs.forEach(f => f()) }

/** Asks the launcher for an account's numbers once; they then stay current through the `stats:changed` event. */
function load(accountId: string) {
  if (asked.has(accountId)) return
  asked.add(accountId)
  void window.api.stats.get(accountId).then(async got => {
    if (!got) {
      // Nothing recorded by the launcher yet: bring over what an older version counted in the window, once.
      let old: unknown = null
      try { const raw = localStorage.getItem(oldKey(accountId)); old = raw ? JSON.parse(raw) : null } catch { old = null }
      if (old && typeof old === 'object') got = await window.api.stats.import(accountId, old)
    }
    if (got) put(accountId, normal(got))
  }).catch(() => { asked.delete(accountId) })
}
let listening = false
function listen() {
  if (listening) return
  listening = true
  window.api.onStatsChanged(m => put(m.account, normal(m.stats)))
}

export function getStats(accountId: string | null): Stats {
  if (!accountId) return EMPTY
  return cache.get(accountId) ?? EMPTY
}
export const useStats = (accountId: string | null): Stats => useSyncExternalStore(f => {
  listen(); if (accountId) load(accountId)
  subs.add(f); return () => { subs.delete(f) }
}, () => getStats(accountId))

export const averageMs = (s: Stats) => s.launchMs.length ? s.launchMs.reduce((a, b) => a + b, 0) / s.launchMs.length : null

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
