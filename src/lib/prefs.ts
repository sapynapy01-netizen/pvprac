import { useEffect, useState } from 'react'

// Settings for the in-game preview pages (client modules, scene, cosmetics). Kept on this PC.
export interface Nocturne {
  scene: number; animation: 'idle' | 'walk' | 'run' | 'wave' | 'spin' | 'jump'; cape: boolean; skin: string
  modules: Record<string, boolean>; hud: Record<string, [number, number]>; points: number; claimed: boolean; auto: boolean; tint: number; inertia: boolean; autoRotate: boolean; slim: 'auto' | 'classic' | 'slim'
  /** Home character pose ('random' picks a new one each launch) and Home background (0 = fireplace video, 1.. = scenes). */
  pose: string; homeBg: number
  /** Home background source: a built-in scene, an uploaded image, or an uploaded animated image. `bgAnimate` plays the fireplace video. */
  bgMode: 'scene' | 'image' | 'animated'; bgAnimate: boolean; hasImage: boolean; hasAnimated: boolean; bgRev: number
}
const KEY = 'pvprac-nocturne-v1'
const defaults: Nocturne = {
  scene: 0, animation: 'idle', cape: false, skin: '', auto: true, tint: 55, inertia: true, autoRotate: false, slim: 'auto', pose: 'wave', homeBg: 0, bgMode: 'scene', bgAnimate: true, hasImage: false, hasAnimated: false, bgRev: 0, points: 0, claimed: false, hud: {},
  modules: { 'Motion Blur': false, 'FPS Counter': true, 'CPS Counter': true, 'Keystrokes': true, 'Armor HUD': false, 'Coordinates': false, 'Toggle Sprint': true, 'Fullbright': false }
}
let state: Nocturne = (() => { try { return { ...defaults, ...JSON.parse(localStorage.getItem(KEY) || '{}') } } catch { return { ...defaults } } })()
const subs = new Set<() => void>()

export function setNocturne(patch: Partial<Nocturne>) {
  state = { ...state, ...patch }
  try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* ignore */ }
  subs.forEach(f => f())
}
export function useNocturne(): [Nocturne, (p: Partial<Nocturne>) => void] {
  const [, tick] = useState(0)
  useEffect(() => { const f = () => tick(n => n + 1); subs.add(f); return () => { subs.delete(f) } }, [])
  return [state, setNocturne]
}
