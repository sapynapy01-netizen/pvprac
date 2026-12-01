import { useEffect, useRef } from 'react'
import steve from '../assets/nocturne/steve.png'

/** The player's face (with hat layer) cropped from their skin; Steve while there is none. */
export function Head({ skinUrl, size = 22 }: { skinUrl?: string; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let live = true
    const draw = (src: string, fallback: boolean) => {
      const im = new Image()
      im.onload = () => {
        if (!live) return
        const c = ref.current; const g = c?.getContext('2d'); if (!c || !g) return
        g.imageSmoothingEnabled = false; g.clearRect(0, 0, 8, 8)
        g.drawImage(im, 8, 8, 8, 8, 0, 0, 8, 8); g.drawImage(im, 40, 8, 8, 8, 0, 0, 8, 8)
      }
      im.onerror = () => { if (live && !fallback) draw(steve, true) }
      im.src = src
    }
    draw(skinUrl || steve, !skinUrl)
    return () => { live = false }
  }, [skinUrl])
  return <canvas ref={ref} width={8} height={8} className="headav" style={{ width: size, height: size }} aria-hidden="true" />
}
