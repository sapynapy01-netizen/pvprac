import { Play } from 'lucide-react'
import type { LaunchState } from '@shared/types'

export const isBusy = (s?: LaunchState) => !!s && !['idle', 'error'].includes(s.stage)

export function PlayButton({ state, onClick, className = 'h-14 w-48 text-lg', label = 'Play', idleText = 'Play' }: { state?: LaunchState; onClick: () => void; className?: string; label?: string; idleText?: string }) {
  const busy = isBusy(state)
  const pct = state?.progress == null ? null : Math.round(state.progress * 100)
  const text = state?.stage === 'running' ? 'Playing' : busy ? (pct === null || state?.stage === 'starting' ? 'Starting' : `${pct}%`) : idleText
  return (
    <button onClick={onClick} disabled={busy} data-tip={busy ? undefined : `${label}|Launch this version`} aria-label={`${label} ${busy ? '(busy)' : ''}`.trim()}
      className={`btn-green relative shrink-0 disabled:cursor-default ${className}`}>
      {busy && state!.stage !== 'running' && (
        <span className="pointer-events-none absolute inset-x-2 bottom-1.5 h-1.5 overflow-hidden bg-black/45">
          <span className="absolute inset-y-0 left-0 bg-white/85 transition-[width] duration-200" style={{ width: `${pct ?? 100}%` }}>
            {pct === null && <span className="indeterminate absolute inset-y-0 left-0 w-1/3 bg-white/85" />}
          </span>
        </span>
      )}
      <span className="relative flex items-center justify-center gap-2">{!busy && <Play size={16} fill="currentColor" />}{text}</span>
    </button>
  )
}
