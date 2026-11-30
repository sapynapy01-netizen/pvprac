import type { Profile } from '@shared/types'
import logo from '../assets/logo.png'
import { useNews } from '../lib/news'

/** The version's official Mojang art as a rounded tile; falls back to the PvpRac logo while it loads or when a version has none. */
export function ProfileIcon({ profile, size = 56 }: { profile?: Profile; size?: number }) {
  const { art } = useNews()
  const src = profile ? art(profile.mcVersion) : undefined
  return src
    ? <img src={src} alt="" draggable={false} className="shrink-0 rounded-xl border border-white/20 object-cover shadow-lg" style={{ width: size, height: size }} />
    : <img src={logo} alt="" draggable={false} className="shrink-0 rounded-xl" style={{ width: size, height: size, imageRendering: 'pixelated' }} />
}

export const profileSubtitle = (p: Profile) => `${p.loader === 'fabric' ? 'Fabric' : 'Vanilla'} ${p.mcVersion}`
