import { useEffect, useState } from 'react'
import sceneArt from '../assets/nocturne/home-scene.svg'
import sceneStill from '../assets/nocturne/home-scene-still.svg'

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

/** The picture behind the Home character: the PvpRac scene (a Minecraft-style night village drawn in SVG), or an uploaded image / animated image. */
export function HomeBg({ mode, imageUrl, animatedUrl, play, animate, className = 'herobg' }: {
  mode: BgMode; imageUrl: string | null; animatedUrl: string | null
  /** The launcher-wide Animations setting. */ play: boolean
  /** The scene's own Animate switch. */ animate: boolean
  className?: string
}) {
  const running = play && animate
  const stillUrl = useStill(animatedUrl, mode === 'animated' && !play)

  if (mode === 'image' && imageUrl) return <div className={className} data-bg="image" style={{ backgroundImage: `url(${imageUrl})` }} />
  if (mode === 'animated' && animatedUrl) return <div className={className} data-bg="animated" style={{ backgroundImage: `url(${play ? animatedUrl : stillUrl ?? animatedUrl})` }} />
  // The PvpRac scene: an animated SVG (twinkling stars, a glowing portal, fireflies). It is a still picture when animations are off.
  return <div className={className} data-bg="scene" style={{ backgroundImage: `url(${running ? sceneArt : sceneStill})` }} />
}
