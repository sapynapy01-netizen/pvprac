import type { McVersionInfo } from '@shared/types'

/** The oldest version the launcher supports. Nothing older than this is ever offered. */
export const OLDEST_VERSION = '1.8.9'
const OLDEST_TIME = '2015-12-09'

const releaseNum = (id: string) => { const m = /^1\.(\d+)(?:\.(\d+))?/.exec(id); return m ? Number(m[1]) * 100 + Number(m[2] ?? 0) : null }

/** Minecraft 1.8.9 and newer: releases are compared by number, snapshots and pre-releases by date; alpha, beta and unknown types are dropped. */
export const supportedVersion = (v: McVersionInfo) => {
  if (v.id === OLDEST_VERSION) return true
  if (v.type !== 'release' && v.type !== 'snapshot') return false
  if (v.type === 'release') { const n = releaseNum(v.id); return n !== null ? n >= 809 : (v.releaseTime ?? '') > OLDEST_TIME }
  return (v.releaseTime ?? '') > OLDEST_TIME
}

/** Newest first, so the list always ends at 1.8.9. */
export const sortVersions = (list: McVersionInfo[]) => [...list].sort((a, b) => (b.releaseTime ?? '').localeCompare(a.releaseTime ?? ''))
