import type { McVersionInfo } from '@shared/types'

/** The launcher offers Minecraft 1.8.9 and newer. Older entries can still sit in a saved version list, so filter here too. */
export const supportedVersion = (v: McVersionInfo) => v.id === '1.8.9' || v.releaseTime >= '2015-12-09'
