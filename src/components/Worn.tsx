import type { ReactNode } from 'react'
import { byId, type Cat, type Cosmetic } from '../lib/cosmetics'
import { CosmeticArt } from './CosmeticArt'
import { wornModel, type Slot } from './CModel'

export type Loadout = Partial<Record<Cat, string>>

/** A pixel-art cosmetic mounted on the player as a flat card. `at` is a CSS transform in the player scene. */
function Plane({ item, size, at, cls = '' }: { item: Cosmetic; size: number; at: string; cls?: string }) {
  return <div className={`cplane ${cls}`} style={{ width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2, transform: at }}><CosmeticArt item={item} size={size} /></div>
}

const of = (L: Loadout, c: Cat) => { const id = L[c]; return id ? byId(id) : undefined }

/** Cosmetics that hang on the whole body (everything except the arms). Player scene: x centre 44, head top y 0, feet y 160. */
export function wornRoot(L: Loadout): ReactNode[] {
  const out: ReactNode[] = []
  const hat = of(L, 'hats'), aura = of(L, 'auras'), back = of(L, 'back'), wings = of(L, 'wings'), pet = of(L, 'pets')
  const face = of(L, 'face'), boots = of(L, 'boots'), trim = of(L, 'trims'), emote = of(L, 'emotes')
  if (aura?.model) out.push(wornModel('auras', aura.model))
  if (hat?.model) out.push(wornModel('hats', hat.model))
  if (back?.model) out.push(wornModel('back', back.model))
  else if (back) out.push(<Plane key="back" item={back} size={64} at="translate3d(44px, 74px, -16px) rotateY(180deg)" />)
  if (wings) out.push(<Plane key="wings" item={wings} size={170} at={`translate3d(44px, 64px, ${back ? -42 : -17}px) rotateY(180deg)`} cls="cwings" />)
  if (pet) out.push(<Plane key="pet" item={pet} size={58} at="translate3d(122px, 46px, 12px)" />)
  if (face) out.push(<Plane key="face" item={face} size={46} at="translate3d(44px, 22px, 23px)" />)
  if (trim) out.push(<Plane key="trim" item={trim} size={58} at="translate3d(44px, 70px, 11.5px)" />)
  if (boots) out.push(<Plane key="boots" item={boots} size={86} at="translate3d(44px, 142px, 11.5px)" />)
  if (emote) out.push(<Plane key="emote" item={emote} size={56} at="translate3d(44px, -34px, 0)" />)
  return out
}

/** Cosmetics that ride on an arm (positioned inside that arm, so they swing with it). */
export function wornArm(L: Loadout, side: 'right' | 'left', armW: number): ReactNode[] {
  const out: ReactNode[] = []
  const arm = of(L, 'arm'), shield = of(L, 'shields')
  if (side === 'right' && arm) {
    if (arm.model) out.push(wornModel('arm', arm.model, armW))
    else out.push(<Plane key="arm" item={arm} size={42} at={`translate3d(${armW / 2}px, 36px, 12px)`} />)
  }
  if (side === 'left' && shield) out.push(<Plane key="shield" item={shield} size={52} at={`translate3d(${armW / 2}px, 34px, 12px)`} />)
  return out
}

export type { Slot }
