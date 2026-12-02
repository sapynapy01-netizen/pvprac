import type { ReactNode } from 'react'
import type { Cat } from '../lib/cosmetics'

/** The equipped cosmetics are now drawn on the 3D player itself (see NModel `loadout`); this only keeps the preview wrapper. */
export function LoadoutLayers({ children }: { equipped?: Partial<Record<Cat, string>>; children: ReactNode }) {
  return <div className="pv"><div className="pv-model">{children}</div></div>
}
