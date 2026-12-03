import type { LaunchState, Profile } from '@shared/types'
import { Banner } from './Banner'
import { Btn } from './N'
import { Icon } from './Icon'
import { PlayButton } from './PlayButton'
import { ProfileIcon, profileSubtitle } from './ProfileIcon'
import { timeAgo } from '../pages/Home'

const played = (s: number) => s < 60 ? '' : s < 3600 ? `${Math.floor(s / 60)}m played` : `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m played`

/** One version as a wide card: its banner as a dark background, big icon, name, loader/version · last played, Play and settings. */
export function ProfileRow({ p, state, big, onLaunch, onOpen, onPin }: {
  p: Profile; state?: LaunchState; big?: boolean; onLaunch: () => void; onOpen: () => void; onPin?: () => void
}) {
  const running = state?.stage === 'running'
  const pl = played(p.playSeconds ?? 0)
  return (
    <div className={`prow ${big ? 'big' : ''} ${running ? 'live' : ''}`}>
      <Banner mc={p.mcVersion} />
      <button type="button" className="picon" aria-label={`Open ${p.name}`} onClick={onOpen}><ProfileIcon profile={p} size={big ? 72 : 56} tilt={-10} /></button>
      <div className="pinfo">
        <h3>{p.name}{onPin
          ? <button type="button" className="starbtn" aria-label={p.pinned ? 'Unpin' : 'Pin'} title={p.pinned ? 'Unpin' : 'Pin to the top'} onClick={onPin}>{p.pinned ? '★' : '☆'}</button>
          : p.pinned ? <span className="star"> ★</span> : null}</h3>
        <small>{[profileSubtitle(p), running ? 'Running now' : p.lastPlayed ? timeAgo(p.lastPlayed) : pl ? '' : 'Not played yet', pl].filter(Boolean).join(' · ')}</small>
      </div>
      {/* While the game runs the Play button becomes "Launch another" (a second copy), and Stop sits beside it. */}
      <PlayButton state={state} onClick={onLaunch} className={big ? 'h-[50px] min-w-[150px]' : 'h-[44px] min-w-[130px]'} label={`Play ${p.name}`} idleText="Play" />
      {running && <Btn v="primary" className="big" aria-label={`Stop ${p.name}`} onClick={() => void window.api.game.kill(p.id)}>■ Stop</Btn>}
      <Btn className="big sq" aria-label={`${p.name} settings`} title="Version settings" onClick={onOpen}><Icon name="settings" /></Btn>
    </div>)
}
