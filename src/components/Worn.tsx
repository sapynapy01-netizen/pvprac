import type { ReactNode } from 'react'
import { byId, type Cat, type Cosmetic } from '../lib/cosmetics'
import { CosmeticArt } from './CosmeticArt'
import { wornModel } from './CModel'

export type Loadout = Partial<Record<Cat, string>>
const of = (L: Loadout, c: Cat) => { const id = L[c]; return id ? byId(id) : undefined }

/** A pixel-art cosmetic mounted on the player as a flat card. `at` is a CSS transform in the player scene (x centre 44, head top y 0). */
function Plane({ item, size, at }: { item: Cosmetic; size: number; at: string }) {
  return <div className="cplane" style={{ width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2, transform: at }}><CosmeticArt item={item} size={size} /></div>
}

/** Everything worn on the body. Player scene: x centre 44, head top y 0, feet y 160, torso back z -10. */
export function wornRoot(L: Loadout): ReactNode[] {
  const out: ReactNode[] = []
  const hat = of(L, 'hats'), aura = of(L, 'auras'), back = of(L, 'back'), emote = of(L, 'emotes')
  if (aura?.model) out.push(wornModel('auras', aura.model))
  if (hat?.model) out.push(wornModel('hats', hat.model))
  if (back?.model) out.push(wornModel('back', back.model))
  if (emote) out.push(<Plane key="emote" item={emote} size={56} at="translate3d(44px, -34px, 0)" />)
  return out
}

/** Worn on the body (moves with the torso): aura and back items. */
export function wornBody(L: Loadout): ReactNode[] {
  const out: ReactNode[] = []
  const aura = of(L, 'auras'), back = of(L, 'back')
  if (aura?.model) out.push(wornModel('auras', aura.model))
  if (back?.model) out.push(wornModel('back', back.model))
  return out
}

/** Worn on the head (moves with the neck): hats and the emote above the head. */
export function wornHead(L: Loadout): ReactNode[] {
  const out: ReactNode[] = []
  const hat = of(L, 'hats'), emote = of(L, 'emotes')
  if (hat?.model) out.push(wornModel('hats', hat.model))
  if (emote) out.push(<Plane key="emote" item={emote} size={56} at="translate3d(44px, -34px, 0)" />)
  return out
}

/** Cosmetics that ride on an arm (positioned inside that arm, so they swing with it). */
export function wornArm(L: Loadout, side: 'right' | 'left', armW: number): ReactNode[] {
  const arm = of(L, 'arm')
  return side === 'right' && arm?.model ? [wornModel('arm', arm.model, armW)] : []
}
