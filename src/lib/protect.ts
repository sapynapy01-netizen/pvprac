import { useEffect, useState } from 'react'
import type { ScanInfo } from '@shared/types'

/** The result of the launcher's last mod check, kept live: it loads once and then follows every scan the launcher runs. */
export function useScan(): ScanInfo | null {
  const [s, set] = useState<ScanInfo | null>(null)
  useEffect(() => {
    let live = true
    void window.api.mods.lastScan().then(v => { if (live && v && v.at) set(v) }).catch(() => undefined)
    const off = window.api.onModsScanned(v => { if (v && v.at) set(v) })
    return () => { live = false; off() }
  }, [])
  return s
}
