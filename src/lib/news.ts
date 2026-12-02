import { useEffect, useState } from 'react'
import type { NewsEntry } from '@shared/types'

/** Owner-managed news will replace Mojang's feed later; until then the Latest news column stays empty. */
export const SHOW_NEWS = false

// Mojang's own art for each Minecraft version, plus the latest news. Loaded once, shared by every component.
let entries: NewsEntry[] | null = null
let byVersion = new Map<string, NewsEntry>()
let started = false
const subs = new Set<() => void>()

function load() {
  if (started) return
  started = true
  window.api.news().then(r => {
    entries = r.entries ?? []
    byVersion = new Map(entries.map(e => [e.version, e] as [string, NewsEntry]).reverse())
    subs.forEach(f => f())
  }).catch(() => { entries = []; started = false })
}

/** Re-renders when the list arrives. Returns the news list and a lookup for a version's official art. */
export function useNews() {
  const [, tick] = useState(0)
  useEffect(() => { const f = () => tick(n => n + 1); subs.add(f); load(); return () => { subs.delete(f) } }, [])
  return { news: entries ?? [], art: (mc: string): string | undefined => byVersion.get(mc)?.image }
}
