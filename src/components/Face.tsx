import { useEffect, useRef } from 'react'
import type { SkinInfo } from '@shared/types'

/** The player's face (head plus hat layer) cut out of the skin, like the avatar in Dawn's account switcher. */
export function Face({ skin, size = 32 }: { skin: SkinInfo | null; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = ref.current!.getContext('2d')!
    ctx.imageSmoothingEnabled = false
    ctx.clearRect(0, 0, 8, 8)
    if (!skin) return
    const im = new Image()
    im.onload = () => { ctx.clearRect(0, 0, 8, 8); ctx.drawImage(im, 8, 8, 8, 8, 0, 0, 8, 8); if (im.height >= 32) ctx.drawImage(im, 40, 8, 8, 8, 0, 0, 8, 8) }
    im.src = skin.dataUrl
  }, [skin])
  return <canvas ref={ref} width={8} height={8} style={{ width: size, height: size, imageRendering: 'pixelated' }} className="shrink-0 rounded-md" />
}
