import { useEffect, useRef, useState } from 'react'
import skinDefault from '../assets/nocturne/skin.png'
import { normaliseSkin } from './Player'

/** One box of the player. `pad` inflates it for the outer (hat/jacket/sleeve/pant) layer. */
const cube = (tex: string, w: number, h: number, d: number, uv: number[], x: number, y: number, cls: string, pad = 0) => {
  const [u, v, tw, , td] = uv
  const W = w + pad, H = h + pad, D = d + pad
  const face = (fw: number, fh: number, fu: number, fv: number, transform: string, style = '') => (
    <div className={`face ${style}`} style={{ width: fw, height: fh, left: (W - fw) / 2, top: (H - fh) / 2, backgroundImage: `url(${tex})`, backgroundPosition: `-${fu * 5}px -${fv * 5}px`, transform }} />)
  return (
    <div key={cls + x + y + pad} className={`part ${cls}`} style={{ width: W, height: H, left: x - pad / 2, top: y - pad / 2 }}>
      {face(W, H, u + td, v + td, `translateZ(${D / 2}px)`)}
      {face(W, H, u + td + tw + td, v + td, `rotateY(180deg) translateZ(${D / 2}px)`, 'side')}
      {face(D, H, u, v + td, `rotateY(-90deg) translateZ(${W / 2}px)`, 'side')}
      {face(D, H, u + td + tw, v + td, `rotateY(90deg) translateZ(${W / 2}px)`, 'side')}
      {face(W, D, u + td, v, `rotateX(90deg) translateZ(${H / 2}px)`, 'topface')}
      {face(W, D, u + td + tw, v, `rotateX(-90deg) translateZ(${H / 2}px)`, 'bottomface')}
    </div>)
}

/** The Nocturne player preview: a CSS 3D model wearing your real skin, with the design's glowing ring and drag-to-rotate. */
export function NModel({ skinUrl, animation = 'idle', cape = false, slim = false, className = '', yaw, onYaw, resetToken = 0 }: { skinUrl?: string; animation?: string; cape?: boolean; slim?: boolean; className?: string; yaw: number; onYaw: (y: number) => void; resetToken?: number }) {
  const [tex, setTex] = useState<string>(skinDefault)
  const [pitch, setPitch] = useState(-8)
  const [zoom, setZoom] = useState(1)
  // Pose blending: ease back to the rest pose, then start the next animation, so switching never snaps.
  const [shown, setShown] = useState(animation)
  useEffect(() => {
    if (animation === shown) return
    setShown('rest')
    const t = setTimeout(() => setShown(animation), 240)
    return () => clearTimeout(t)
  }, [animation]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!skinUrl) { setTex(skinDefault); return }
    let alive = true
    const im = new Image()
    im.onload = () => { if (alive) setTex(normaliseSkin(im)) }
    im.onerror = () => { if (alive) setTex(skinDefault) }
    im.src = skinUrl
    return () => { alive = false }
  }, [skinUrl])
  useEffect(() => { if (resetToken) { setPitch(-8); setZoom(1) } }, [resetToken])
  // Refs, not locals: every yaw change re-renders, and a local would be reset to null mid-drag.
  const start = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null)
  const live = useRef({ yaw, pitch }); live.current = { yaw, pitch }
  const aw = slim ? 15 : 20, armL = slim ? 9 : 4
  const ov = 2.5
  const parts = (t: string) => [
    cube(t, 40, 40, 40, [0, 0, 8, 8, 8], 24, 0, 'head'),
    cube(t, 40, 60, 20, [16, 16, 8, 12, 4], 24, 40, 'torso'),
    cube(t, aw, 60, 20, [40, 16, slim ? 3 : 4, 12, 4], armL, 40, 'arm right'),
    cube(t, aw, 60, 20, [32, 48, slim ? 3 : 4, 12, 4], 64 + (slim ? 0 : 0), 40, 'arm left'),
    cube(t, 20, 60, 20, [0, 16, 4, 12, 4], 24, 100, 'leg left'),
    cube(t, 20, 60, 20, [16, 48, 4, 12, 4], 44, 100, 'leg right'),
    cube(t, 40, 40, 40, [32, 0, 8, 8, 8], 24, 0, 'head hat', 10),
    cube(t, 40, 60, 20, [16, 32, 8, 12, 4], 24, 40, 'torso jacket', ov),
    cube(t, aw, 60, 20, [40, 32, slim ? 3 : 4, 12, 4], armL, 40, 'arm right sleeve', ov),
    cube(t, aw, 60, 20, [48, 48, slim ? 3 : 4, 12, 4], 64, 40, 'arm left sleeve', ov),
    cube(t, 20, 60, 20, [0, 32, 4, 12, 4], 24, 100, 'leg left pant', ov),
    cube(t, 20, 60, 20, [0, 48, 4, 12, 4], 44, 100, 'leg right pant', ov)
  ]
  return (
    <div className={`stage ${className}`} aria-label="Drag to rotate player preview, scroll to zoom, double-click to reset"
      onPointerDown={e => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); start.current = { x: e.clientX, y: e.clientY, yaw: live.current.yaw, pitch: live.current.pitch } }}
      onPointerMove={e => { const d = start.current; if (!d) return; onYaw(d.yaw + (e.clientX - d.x) * 1.2); setPitch(Math.max(-60, Math.min(40, d.pitch - (e.clientY - d.y) * 0.5))) }}
      onPointerUp={() => { start.current = null }} onPointerCancel={() => { start.current = null }} onLostPointerCapture={() => { start.current = null }}
      onWheel={e => setZoom(z => Math.max(0.6, Math.min(1.8, z - e.deltaY * 0.001)))}
      onDoubleClick={() => { onYaw(-22); setPitch(-8); setZoom(1) }}>
      <div className={`model ${shown}`} style={{ ['--yaw' as string]: `${yaw}deg`, ['--pitch' as string]: `${pitch}deg`, ['--zoom' as string]: zoom }}>
        <div className="pose">
          {cape && <div className="cape" />}
          {parts(tex)}
        </div>
      </div>
    </div>)
}
