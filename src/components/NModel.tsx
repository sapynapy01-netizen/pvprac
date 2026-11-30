import { useEffect, useState } from 'react'
import skinDefault from '../assets/nocturne/skin.png'
import { normaliseSkin } from './Player'

const cube = (tex: string, w: number, h: number, d: number, uv: number[], x: number, y: number, cls: string) => {
  const [u, v, tw, , td] = uv
  const face = (fw: number, fh: number, fu: number, fv: number, transform: string, style = '') => (
    <div className={`face ${style}`} style={{ width: fw, height: fh, left: (w - fw) / 2, top: (h - fh) / 2, backgroundImage: `url(${tex})`, backgroundPosition: `-${fu * 5}px -${fv * 5}px`, transform }} />)
  return (
    <div key={cls + x + y} className={`part ${cls}`} style={{ width: w, height: h, left: x, top: y }}>
      {face(w, h, u + td, v + td, `translateZ(${d / 2}px)`)}
      {face(w, h, u + td + tw + td, v + td, `rotateY(180deg) translateZ(${d / 2}px)`, 'side')}
      {face(d, h, u, v + td, `rotateY(-90deg) translateZ(${w / 2}px)`, 'side')}
      {face(d, h, u + td + tw, v + td, `rotateY(90deg) translateZ(${w / 2}px)`, 'side')}
      {face(w, d, u + td, v, `rotateX(90deg) translateZ(${h / 2}px)`, 'topface')}
      {face(w, d, u + td + tw, v, `rotateX(-90deg) translateZ(${h / 2}px)`, 'bottomface')}
    </div>)
}

/** The Nocturne player preview: a CSS 3D model wearing your real skin, with the design's glowing ring and drag-to-rotate. */
export function NModel({ skinUrl, animation = 'idle', cape = false, className = '', yaw, onYaw }: { skinUrl?: string; animation?: string; cape?: boolean; className?: string; yaw: number; onYaw: (y: number) => void }) {
  const [tex, setTex] = useState<string>(skinDefault)
  useEffect(() => {
    if (!skinUrl) { setTex(skinDefault); return }
    let alive = true
    const im = new Image()
    im.onload = () => { if (alive) setTex(normaliseSkin(im)) }
    im.onerror = () => { if (alive) setTex(skinDefault) }
    im.src = skinUrl
    return () => { alive = false }
  }, [skinUrl])
  let start: { x: number; yaw: number } | null = null
  return (
    <div className={`stage ${className}`} aria-label="Drag to rotate player preview"
      onPointerDown={e => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); start = { x: e.clientX, yaw } }}
      onPointerMove={e => { if (start) onYaw(start.yaw + (e.clientX - start.x) * 1.2) }}
      onPointerUp={() => { start = null }} onPointerCancel={() => { start = null }}>
      <div className={`model ${animation}`} style={{ ['--yaw' as string]: `${yaw}deg` }}>
        {cape && <div className="cape" />}
        {cube(tex, 40, 40, 40, [0, 0, 8, 8, 8], 24, 0, 'head')}
        {cube(tex, 40, 60, 20, [16, 16, 8, 12, 4], 24, 40, 'torso')}
        {cube(tex, 20, 60, 20, [40, 16, 4, 12, 4], 4, 40, 'arm right')}
        {cube(tex, 20, 60, 20, [32, 48, 4, 12, 4], 64, 40, 'arm left')}
        {cube(tex, 20, 60, 20, [0, 16, 4, 12, 4], 24, 100, 'leg left')}
        {cube(tex, 20, 60, 20, [16, 48, 4, 12, 4], 44, 100, 'leg right')}
      </div>
    </div>)
}
