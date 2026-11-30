const paths: Record<string, string> = {
  home: 'M3 10l9-7 9 7v10h-6v-6H9v6H3z', versions: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z', servers: 'M3 4h18v7H3z M3 13h18v7H3z M6 7h1 M6 16h1',
  mods: 'M12 2l9 5v10l-9 5-9-5V7z M3 7l9 5 9-5 M12 12v10',
  settings: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M10 2h4l1 3 3 1 3 1v4l-2 2 1 4-3 3-3-1-2 3h-4l-1-3-3-1-2-3 2-3-1-3 3-3 3 1z',
  skin: 'M8 3l4 2 4-2 5 4-3 5-2-1v10H8V11l-2 1-3-5z', practice: 'M4 3l16 16 M15 17l4-4 M3 4l3 1 M20 3L4 19 M5 13l6 6', quests: 'M5 4h14v17H5z M9 2h6v4H9z M8 11l2 2 5-5 M8 17h8',
  game: 'M5 8h14l3 9-3 2-5-4h-4l-5 4-3-2z M6 11v5 M4 13h4 M16 12h1 M19 14h1', search: 'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14 M15 15l6 6',
  play: 'M7 4l14 8-14 8z', plus: 'M12 4v16 M4 12h16', arrow: 'M4 12h15 M14 7l5 5-5 5', user: 'M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M4 21v-3a8 8 0 0 1 16 0v3',
  back: 'M20 12H4 M9 7l-5 5 5 5', folder: 'M3 5h7l2 3h9v12H3z', clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M12 7v5l4 2',
  min: 'M5 12h14', max: 'M5 5h14v14H5z', close: 'M6 6l12 12 M18 6L6 18'
}

/** The line icons from the Nocturne design. */
export function Icon({ name, size }: { name: string; size?: number }) {
  return <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" style={size ? { width: size, height: size } : undefined}><path d={paths[name] ?? paths.mods} /></svg>
}

export function Logo({ className = 'logo' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 40 44" fill="none" aria-label="PvpRac logo">
      <path d="M20 2 36 11v20L20 41 4 31V11Z" stroke="currentColor" strokeWidth="2.5" />
      <path d="M14 34V10h9l7 5v7l-7 5h-9m3-13v9h5l4-3v-4l-4-2z" fill="currentColor" />
    </svg>
  )
}
