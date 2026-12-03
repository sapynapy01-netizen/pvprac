import { Settings } from 'lucide-react'
import logoUrl from '../assets/logo.png'

const paths: Record<string, string> = {
  home: 'M4 11.2 12 4.4l8 6.8 M6 9.8V19a1 1 0 0 0 1 1h3.4v-5.4h3.2V20H17a1 1 0 0 0 1-1V9.8', versions: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z', servers: 'M3 4h18v7H3z M3 13h18v7H3z M6 7h1 M6 16h1',
  mods: 'M12 2l9 5v10l-9 5-9-5V7z M3 7l9 5 9-5 M12 12v10',
  settings: 'M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z M19.4 13.5a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V19a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H5a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3h0a1.6 1.6 0 0 0 1-1.5V5a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8v0a1.6 1.6 0 0 0 1.5 1H19a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z',
  skin: 'M8 3l4 2 4-2 5 4-3 5-2-1v10H8V11l-2 1-3-5z', practice: 'M4 3l16 16 M15 17l4-4 M3 4l3 1 M20 3L4 19 M5 13l6 6', quests: 'M5 4h14v17H5z M9 2h6v4H9z M8 11l2 2 5-5 M8 17h8',
  game: 'M5 8h14l3 9-3 2-5-4h-4l-5 4-3-2z M6 11v5 M4 13h4 M16 12h1 M19 14h1', search: 'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14 M15 15l6 6',
  play: 'M7 4l14 8-14 8z', plus: 'M12 4v16 M4 12h16', arrow: 'M4 12h15 M14 7l5 5-5 5', user: 'M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M4 21v-3a8 8 0 0 1 16 0v3',
  back: 'M20 12H4 M9 7l-5 5 5 5', folder: 'M3 5h7l2 3h9v12H3z', clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M12 7v5l4 2',
  pencil: 'M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17z M14 7l3 3', shuffle: 'M3 7h3.5c2 0 3 1 4.2 3l2.6 4c1.200 2 2.200 3 4.200 3H21 M3 17h3.500c1.200 0 2-.4 2.800-1.300 M13 8c.8-1 1.800-1.700 3.500-1.700H21 M18.500 4 21 6.500 18.500 9 M18.500 14.500 21 17l-2.500 2.500', reset: 'M4 12a8 8 0 1 0 2.600-5.900 M4 4v4.500h4.500', check: 'M5 12.500l4.500 4.500L19 7', layers: 'M12 3 3 8l9 5 9-5z M3 12.500l9 5 9-5 M3 17l9 5 9-5', eye: 'M2 12s3.600-7 10-7 10 7 10 7-3.600 7-10 7S2 12 2 12z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  upload: 'M12 16V4 M7 9l5-5 5 5 M4 16v4h16v-4', image: 'M4 5h16v14H4z M4 16l5-5 4 4 3-3 4 4 M8.500 9h.010', film: 'M4 5h16v14H4z M8 5v14 M16 5v14 M4 9h4 M4 15h4 M16 9h4 M16 15h4',
  trash: 'M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13 M10 11v6 M14 11v6', scene: 'M3 19l6-9 4 5 3-4 5 8z M16 6.500h.010',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4z M10 21h4', min: 'M5 12h14', max: 'M5 5h14v14H5z', close: 'M6 6l12 12 M18 6L6 18'
}

/** The line icons from the Nocturne design. */
export function Icon({ name, size }: { name: string; size?: number }) {
  // the hand-drawn gear path looked broken at small sizes, so the settings icon is the standard one
  if (name === 'settings') return <Settings className="icon" aria-hidden="true" size={size ?? 20} strokeWidth={1.8} />
  return <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" style={size ? { width: size, height: size } : undefined}><path d={paths[name] ?? paths.mods} /></svg>
}

export function Logo({ className = 'logo' }: { className?: string }) {
  return <img className={className} src={logoUrl} alt="PvpRac logo" draggable={false} />
}
