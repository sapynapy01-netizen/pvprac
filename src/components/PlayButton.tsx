import { Play, Plus } from 'lucide-react'
import type { LaunchState } from '@shared/types'

export const isBusy = (s?: LaunchState) => !!s && !['idle', 'error'].includes(s.stage)

export function PlayButton({ state, onClick, className = 'h-14 w-48 text-lg', label = 'Play', idleText = 'Play', sub }: { state?: LaunchState; onClick: () => void; className?: string; label?: string; idleText?: string; sub?: string }) {
  const busy = isBusy(state)
  const pct = state?.progress == null ? null : Math.round(state.progress * 100)
  const another = state?.stage === 'running'   // the game is open: pressing again starts a second copy
  const text = another ? 'Launch another' : busy ? (pct === null || state?.stage === 'starting' ? 'Starting' : `${pct}%`) : idleText
  return (
    <button onClick={onClick} disabled={busy && !another} data-tip={another ? 'Launch another|Open a second copy of this version' : busy ? undefined : `${label}|Launch this version`} aria-label={another ? `Launch another instance of ${label.replace(/^Play /, '')}` : `${label} ${busy ? '(busy)' : ''}`.trim()}
      className={`btn-green relative shrink-0 disabled:cursor-default ${className}`}>
      {busy && state!.stage !== 'running' && (
        <span className="pointer-events-none absolute inset-x-2 bottom-1.5 h-1.5 overflow-hidden bg-black/45">
          <span className="absolute inset-y-0 left-0 bg-white/85 transition-[width] duration-200" style={{ width: `${pct ?? 100}%` }}>
            {pct === null && <span className="indeterminate absolute inset-y-0 left-0 w-1/3 bg-white/85" />}
          </span>
        </span>
      )}
      <span className="relative flex items-center justify-center gap-2">{another ? <Plus size={16} /> : !busy && <Play size={16} fill="currentColor" />}{text}</span>
      {sub && <small className="play-sub">{sub}</small>}
    </button>
  )
}
