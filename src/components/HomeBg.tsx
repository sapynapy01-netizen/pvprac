import { useEffect, useRef, useState } from 'react'
import { HOME_BGS } from '../lib/poses'
import fireVideo from '../assets/fireplace.webm'

export type BgMode = 'scene' | 'image' | 'animated'

/** The first frame of an animated picture, so "Animations: off" still shows the background without moving it. */
function useStill(url: string | null, on: boolean): string | null {
  const [still, setStill] = useState<string | null>(null)
  useEffect(() => {
    if (!url || !on) { setStill(null); return }
    let live = true
    const im = new Image()
    im.onload = () => {
      if (!live) return
      try {
        const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight
        c.getContext('2d')?.drawImage(im, 0, 0); c.toBlob(b => { if (live && b) setStill(URL.createObjectURL(b)) }, 'image/jpeg', .9)
      } catch { /* keep the animated one */ }
    }
    im.src = url
    return () => { live = false }
  }, [url, on])
  useEffect(() => () => { if (still) URL.revokeObjectURL(still) }, [still])
  return still
}

/** The picture behind the Home character: a built-in scene (the fireplace is a video), or an uploaded image / animated image. */
export function HomeBg({ mode, scene, imageUrl, animatedUrl, play, animate, className = 'herobg', videoClass = 'scenevid', offset = 0 }: {
  mode: BgMode; scene: number; imageUrl: string | null; animatedUrl: string | null
  /** The launcher-wide Animations setting. */ play: boolean
  /** The scene's own Animate switch. */ animate: boolean
  className?: string; videoClass?: string; offset?: number
}) {
  const ref = useRef<HTMLVideoElement>(null)
  const running = play && animate
  useEffect(() => {
    const v = ref.current; if (!v) return
    const sync = () => { if (running && !document.hidden) void v.play().catch(() => undefined); else v.pause() }
    const seek = () => { if (offset && v.duration) v.currentTime = offset % v.duration }
    v.addEventListener('loadedmetadata', seek); if (v.readyState >= 1) seek()
    sync(); document.addEventListener('visibilitychange', sync)
    return () => { document.removeEventListener('visibilitychange', sync); v.removeEventListener('loadedmetadata', seek) }
  }, [running, offset, mode, scene])
  const stillUrl = useStill(animatedUrl, mode === 'animated' && !play)

  if (mode === 'image' && imageUrl) return <div className={className} data-bg="image" style={{ backgroundImage: `url(${imageUrl})` }} />
  if (mode === 'animated' && animatedUrl) return <div className={className} data-bg="animated" style={{ backgroundImage: `url(${play ? animatedUrl : stillUrl ?? animatedUrl})` }} />
  const s = HOME_BGS[scene] ?? HOME_BGS[0]
  if (s.video) return <video ref={ref} className={videoClass} data-bg="scene" src={fireVideo} poster={s.src} muted loop playsInline autoPlay preload="auto" aria-hidden="true" />
  return <div className={className} data-bg="scene" style={{ backgroundImage: `url(${s.src})` }} />
}
