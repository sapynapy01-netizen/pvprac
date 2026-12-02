import type { ReactNode } from 'react'
import { byId, type Cat } from '../lib/cosmetics'
import { CosmeticArt } from './CosmeticArt'

/** Draws the equipped cosmetics around a character preview: wings and aura behind it, hat / pet / emote in front. */
export function LoadoutLayers({ equipped, children }: { equipped: Partial<Record<Cat, string>>; children: ReactNode }) {
  const it = (c: Cat) => { const id = equipped[c]; return id ? byId(id) : undefined }
  const wings = it('wings'), aura = it('auras'), hat = it('hats'), pet = it('pets'), emote = it('emotes'), cloak = it('cloaks')
  return (
    <div className="pv">
      {aura && <div className="pv-l pv-aura"><CosmeticArt item={aura} size={300} /></div>}
      {wings && <div className="pv-l pv-wings"><CosmeticArt item={wings} size={270} /></div>}
      {false && !wings && cloak && <div className="pv-l pv-cloak"><CosmeticArt item={cloak} size={170} /></div>}
      <div className="pv-model">{children}</div>
      {hat && <div className="pv-l pv-hat"><CosmeticArt item={hat} size={92} /></div>}
      {pet && <div className="pv-l pv-pet"><CosmeticArt item={pet} size={70} /></div>}
      {emote && <div className="pv-l pv-emote"><CosmeticArt item={emote} size={84} /></div>}
    </div>
  )
}
