import type { ReactNode } from 'react'
import { byId, type Cat, type Cosmetic } from '../lib/cosmetics'
import { CosmeticArt } from './CosmeticArt'

export type Loadout = Partial<Record<Cat, string>>

/** A pixel-art cosmetic mounted on the player as a flat card. `at` is a CSS transform in the player scene (x centre 44, head top y 0). */
function Plane({ item, size, at }: { item: Cosmetic; size: number; at: string }) {
  return <div className="cplane" style={{ width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2, transform: at }}><CosmeticArt item={item} size={size} /></div>
}

const of = (L: Loadout, c: Cat) => { const id = L[c]; return id ? byId(id) : undefined }

/** Glasses sit on the face, the emote floats above the head. */
export function wornRoot(L: Loadout): ReactNode[] {
  const out: ReactNode[] = []
  const face = of(L, 'face'), emote = of(L, 'emotes')
  if (face) out.push(<Plane key="face" item={face} size={46} at="translate3d(44px, 22px, 23px)" />)
  if (emote) out.push(<Plane key="emote" item={emote} size={56} at="translate3d(44px, -34px, 0)" />)
  return out
}
