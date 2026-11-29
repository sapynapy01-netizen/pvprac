import type { Profile } from '@shared/types'
import logo from '../assets/logo.png'

export function ProfileIcon({ size = 56 }: { profile?: Profile; size?: number }) {
  return <img src={logo} alt="" draggable={false} className="shrink-0 rounded-lg" style={{ width: size, height: size, imageRendering: 'pixelated' }} />
}

export const profileSubtitle = (p: Profile) => `${p.loader === 'fabric' ? 'Fabric' : 'Vanilla'} ${p.mcVersion}`
