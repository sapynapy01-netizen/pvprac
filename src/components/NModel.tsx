import { useEffect, useRef, useState } from 'react'
import skinDefault from '../assets/nocturne/steve.png'
import { normaliseSkin } from './Player'
import { useNocturne } from '../lib/prefs'
import { byId } from '../lib/cosmetics'
import { wornBody, wornHead, wornArm, type Loadout } from './Worn'

/** One box of the player. `pad` inflates it for the outer (hat/jacket/sleeve/pant) layer. */
const cube = (tex: string, w: number, h: number, d: number, uv: number[], x: number, y: number, cls: string, pad = 0, frames = 0, extra: React.ReactNode = null, capeZ = -13) => {
  const [u, v, tw, , td] = uv
  const W = w + pad, H = h + pad, D = d + pad
  // `bw`/`bh` are the face's un-inflated size. The outer layer is bigger than the base box, so the texture is scaled by the
  // same ratio: each face then shows exactly its own 8x8 / 4x12 texel region and never a sliver of a neighbouring one.
  const face = (fw: number, fh: number, bw: number, bh: number, fu: number, fv: number, transform: string, style = '') => {
    const sx = fw / bw, sy = fh / bh
    return (
      <div className={`face ${style}`} style={{ width: fw, height: fh, left: (W - fw) / 2, top: (H - fh) / 2, backgroundImage: `url(${tex})`, backgroundRepeat: 'no-repeat', backgroundSize: `${320 * sx}px ${160 * (frames || 2) * sy}px`, backgroundPosition: frames ? `-${fu * 5}px calc(-${fv * 5}px - var(--fy, 0px))` : `-${fu * 5 * sx}px -${fv * 5 * sy}px`, transform }} />)
  }
  return (
    <div key={cls + x + y + pad} className={`part ${cls}`} style={{ width: W, height: H, left: x - pad / 2, top: y - pad / 2, ...(frames ? { ['--n' as string]: frames, ['--cz' as string]: `${capeZ}px` } : {}), transformOrigin: `50% ${pad / 2 + (cls.startsWith('arm') ? 6 : 0)}px` }}>
      {face(W, H, w, h, u + td, v + td, `translateZ(${D / 2}px)`)}
      {face(W, H, w, h, u + td + tw + td, v + td, `rotateY(180deg) translateZ(${D / 2}px)`, 'side')}
      {face(D, H, d, h, u, v + td, `rotateY(-90deg) translateZ(${W / 2}px)`, 'side')}
      {face(D, H, d, h, u + td + tw, v + td, `rotateY(90deg) translateZ(${W / 2}px)`, 'side')}
      {face(W, D, w, d, u + td, v, `rotateX(90deg) translateZ(${H / 2}px)`, 'topface')}
      {face(W, D, w, d, u + td + tw, v, `rotateX(-90deg) translateZ(${H / 2}px)`, 'bottomface')}
      {extra}
    </div>)
}

/** The Nocturne player preview: a CSS 3D model wearing your real skin, with the design's glowing ring and drag-to-rotate. */
const SENS = 0.55            // degrees of rotation per pixel of mouse travel: ~650 px = one full turn
const reduceMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

export function NModel({ skinUrl, animation = 'idle', cape = false, slim = false, className = '', yaw, onYaw, resetToken = 0, locked = false, flat = false, noAuto = false, loadout }: {  locked?: boolean; flat?: boolean; noAuto?: boolean; loadout?: Loadout; skinUrl?: string; animation?: string; cape?: boolean; slim?: boolean; className?: string; yaw: number; onYaw: (y: number) => void; resetToken?: number }) {
  const [n] = useNocturne()
  const [tex, setTex] = useState<string>(skinDefault)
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

  // The camera lives in refs and is written straight to the element: dragging never waits for a React render, and no
  // re-render can reset it mid-drag. React state (`yaw`) is only told the final angle, for persistence and Reset.
  const stage = useRef<HTMLDivElement>(null)
  const model = useRef<HTMLDivElement>(null)
  const cam = useRef({ yaw, pitch: locked || flat ? 0 : -8, zoom: 1, vel: 0, dragging: false, lastX: 0, lastY: 0, lastT: 0, idleAt: performance.now(), raf: 0, last: 0 })
  const opts = useRef({ inertia: n.inertia, auto: n.autoRotate && !locked && !noAuto }); opts.current = { inertia: n.inertia, auto: n.autoRotate && !locked && !noAuto }
  const report = useRef(onYaw); report.current = onYaw

  const paint = () => {
    const m = model.current; if (!m) return
    const c = cam.current
    m.style.setProperty('--yaw', `${c.yaw}deg`); m.style.setProperty('--pitch', `${c.pitch}deg`); m.style.setProperty('--zoom', String(c.zoom))
  }
  const frame = (t: number) => {
    const c = cam.current; c.raf = 0
    const dt = Math.min(48, t - (c.last || t)); c.last = t
    let busy = false
    if (!c.dragging && !document.hidden) {
      if (Math.abs(c.vel) > 0.01) { c.yaw += c.vel * dt; c.vel *= Math.pow(0.94, dt / 16); busy = true; if (Math.abs(c.vel) <= 0.01) { c.vel = 0; report.current(c.yaw) } }
      else if (opts.current.auto && !reduceMotion() && t - c.idleAt > 2500) { c.yaw += 0.012 * dt; busy = true }
      else if (opts.current.auto && !reduceMotion()) busy = true   // waiting out the idle delay
      paint()
    }
    if (busy || c.dragging) { c.raf = requestAnimationFrame(frame) } else c.last = 0
  }
  const kick = () => { const c = cam.current; if (!c.raf) { c.last = 0; c.raf = requestAnimationFrame(frame) } }
  useEffect(() => { paint(); if (n.autoRotate && !locked) kick(); return () => { cancelAnimationFrame(cam.current.raf); cam.current.raf = 0 } }, [n.autoRotate]) // eslint-disable-line react-hooks/exhaustive-deps
  // Reset / external angle change (not while the user is dragging).
  useEffect(() => { const c = cam.current; if (!c.dragging && Math.abs(c.yaw - yaw) > 0.5 && c.vel === 0) { c.yaw = yaw; paint() } }, [yaw]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (resetToken) { const c = cam.current; c.yaw = flat ? 0 : -22; c.pitch = flat ? 0 : -8; c.zoom = 1; c.vel = 0; paint() } }, [resetToken]) // eslint-disable-line react-hooks/exhaustive-deps

  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    const c = cam.current
    c.dragging = true; c.vel = 0; c.lastX = e.clientX; c.lastY = e.clientY; c.lastT = performance.now(); c.idleAt = c.lastT
    const el = e.currentTarget; const id = e.pointerId
    try { el.setPointerCapture(id) } catch { /* the window listeners below still keep the drag alive */ }
    e.preventDefault()
    const stop = (ev: Event) => ev.preventDefault()
    const move = (ev: PointerEvent) => {
      if (!c.dragging || (ev.pointerId !== id && ev.pointerType !== 'mouse')) return
      if (ev.pointerType === 'mouse' && ev.buttons === 0) { end(); return }   // the button was released somewhere we did not hear about
      const now = performance.now()
      const dx = ev.clientX - c.lastX, dy = ev.clientY - c.lastY
      c.lastX = ev.clientX; c.lastY = ev.clientY
      c.yaw += dx * SENS                                   // incremental: unlimited turns, no angle reset, no clamping
      c.pitch = Math.max(-60, Math.min(40, c.pitch - dy * 0.35))
      const dt = Math.max(1, now - c.lastT); c.lastT = now; c.idleAt = now
      c.vel = c.vel * 0.6 + (dx * SENS / dt) * 0.4         // smoothed angular velocity (deg per ms) for the fling
      paint()
    }
    const end = () => {
      if (!c.dragging) return
      c.dragging = false
      removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('blur', end); removeEventListener('dragstart', stop); removeEventListener('selectstart', stop)
      try { el.releasePointerCapture(id) } catch { /* already released */ }
      const stale = performance.now() - c.lastT > 90      // stopped before releasing: no fling
      if (!opts.current.inertia || reduceMotion() || stale || Math.abs(c.vel) < 0.02) c.vel = 0
      else kick()
      c.idleAt = performance.now()
      report.current(c.yaw)
      if (c.vel === 0 && opts.current.auto) kick()
    }
    // pointercancel is deliberately NOT an end signal: WebView2 can raise it mid-drag, and the drag should only stop when the button is released.
    addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('blur', end); addEventListener('dragstart', stop); addEventListener('selectstart', stop)
    kick()
  }
  const aw = slim ? 15 : 20, armL = slim ? 9 : 4
  const ov = 3
  const L = loadout ?? {}
  const capeTex = L.cloaks ? byId(L.cloaks)?.tex : undefined
  const capeZ = L.back ? -36 : L.wings ? -23 : -13
  // Everything above the hips lives in `.upper` so the Wave pose can sway the whole upper body from the hips while the legs stay planted.
  const upper = (t: string) => [
    ...(capeTex ? [cube(capeTex.url, 50, 80, 5, [0, 0, 10, 16, 1], 19, 40, 'cape3d', 0, capeTex.frames, null, capeZ)] : []),
    cube(t, 40, 60, 20, [16, 16, 8, 12, 4], 24, 40, 'torso'),
    cube(t, aw, 60, 20, [40, 16, slim ? 3 : 4, 12, 4], armL, 40, 'arm right', 0, 0, wornArm(L, 'right', aw)),
    cube(t, aw, 60, 20, [32, 48, slim ? 3 : 4, 12, 4], 64, 40, 'arm left', 0, 0, wornArm(L, 'left', aw)),
    cube(t, 40, 60, 20, [16, 32, 8, 12, 4], 24, 40, 'torso jacket', ov),
    cube(t, aw, 60, 20, [40, 32, slim ? 3 : 4, 12, 4], armL, 40, 'arm right sleeve', ov),
    cube(t, aw, 60, 20, [48, 48, slim ? 3 : 4, 12, 4], 64, 40, 'arm left sleeve', ov)
  ]
  // The head, its outer layer and everything worn on it pivot together at the neck (`.neck`).
  const head = (t: string) => [
    cube(t, 40, 40, 40, [0, 0, 8, 8, 8], 24, 0, 'head'),
    cube(t, 40, 40, 40, [32, 0, 8, 8, 8], 24, 0, 'head hat', 6),
    ...wornHead(L)
  ]
  const legs = (t: string) => [
    cube(t, 20, 60, 20, [0, 16, 4, 12, 4], 24, 100, 'leg left'),
    cube(t, 20, 60, 20, [16, 48, 4, 12, 4], 44, 100, 'leg right'),
    cube(t, 20, 60, 20, [0, 32, 4, 12, 4], 24, 100, 'leg left pant', ov),
    cube(t, 20, 60, 20, [0, 48, 4, 12, 4], 44, 100, 'leg right pant', ov)
  ]
  return (
    <div ref={stage} className={`stage no-drag ${locked ? 'locked' : ''} ${className}`} aria-label={locked ? 'Player preview' : 'Drag to rotate the player preview, double-click to reset'}
      onPointerDown={locked ? undefined : onDown} onDragStart={e => e.preventDefault()} onContextMenu={e => e.preventDefault()}
      onDoubleClick={locked ? undefined : () => { const c = cam.current; c.yaw = flat ? 0 : -22; c.pitch = flat ? 0 : -8; c.zoom = 1; c.vel = 0; paint(); report.current(c.yaw) }}>
      <div ref={model} className={`model ${shown}`} style={{ ['--yaw' as string]: `${yaw}deg`, ['--ms' as string]: `${(L.cloaks ? byId(L.cloaks)?.tex?.ms : 0) ?? 1000}ms` }}>
        <div className="pose">
          {cape && <div className="cape" />}
          {legs(tex)}
          <div className="upper">
            {upper(tex)}
            {wornBody(L)}
            <div className="neck">{head(tex)}</div>
          </div>
        </div>
      </div>
    </div>)
}
