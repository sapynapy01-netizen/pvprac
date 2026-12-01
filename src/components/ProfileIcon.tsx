import type { Profile } from '@shared/types'
import logo from '../assets/logo.png'

/** Every version wears the PvpRac logo, slightly tilted (like a sticker on the card corner). */
export function ProfileIcon({ size = 56, tilt = 0 }: { profile?: Profile; size?: number; tilt?: number }) {
  return <img src={logo} alt="" draggable={false} className="shrink-0" style={{ width: size, height: size, transform: tilt ? `rotate(${tilt}deg)` : undefined, filter: 'drop-shadow(0 4px 10px #000a)' }} />
}

export const profileSubtitle = (p: Profile) => `${p.loader === 'fabric' ? 'Fabric' : 'Vanilla'} ${p.mcVersion}`
