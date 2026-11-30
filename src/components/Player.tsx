import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { SkinInfo } from '@shared/types'

/** Convert any skin (64x32 legacy or 64x64) to a 64x64 data URL with the modern layout. */
export function normaliseSkin(img: CanvasImageSource & { height?: number }): string {
  const c = document.createElement('canvas'); c.width = c.height = 64
  const g = c.getContext('2d')!; g.imageSmoothingEnabled = false
  const h = (img as HTMLImageElement).height ?? 64
  g.drawImage(img, 0, 0)
  if (h === 32) {
    const mirror = (sx: number, sy: number, w: number, hh: number, dx: number, dy: number) => {
      g.save(); g.translate(dx + w, dy); g.scale(-1, 1); g.drawImage(c, sx, sy, w, hh, 0, 0, w, hh); g.restore()
    }
    // right leg (0,16) -> left leg (16,48); right arm (40,16) -> left arm (32,48); face by face mirrored
    const limb = (u: number, v: number, du: number, dv: number) => {
      mirror(u, v + 4, 4, 12, du + 8, dv + 4); mirror(u + 4, v + 4, 4, 12, du + 4, dv + 4)
      mirror(u + 8, v + 4, 4, 12, du, dv + 4); mirror(u + 12, v + 4, 4, 12, du + 12, dv + 4)
      mirror(u + 4, v, 4, 4, du + 4, dv); mirror(u + 8, v, 4, 4, du + 8, dv)
    }
    limb(0, 16, 16, 48); limb(40, 16, 32, 48)
  }
  return c.toDataURL()
}

type Dim = [number, number, number]
function Box({ tex, u, v, size, grow = 0, s }: { tex: string; u: number; v: number; size: Dim; grow?: number; s: number }) {
  const [w, h, d] = size
  const W = (w + grow * 2) * s, H = (h + grow * 2) * s, D = (d + grow * 2) * s
  const face = (fu: number, fv: number, fw: number, fh: number, pw: number, ph: number, tf: string): CSSProperties => ({
    width: pw, height: ph, left: -pw / 2, top: -ph / 2, transform: tf,
    backgroundImage: `url(${tex})`, backgroundSize: `${64 * s}px ${64 * s}px`, backgroundPosition: `${-fu * s}px ${-fv * s}px`,
    backgroundRepeat: 'no-repeat', clipPath: undefined, ...(fw ? {} : {}), ...(fh ? {} : {})
  })
  return (<>
    <div className="p3-face" style={face(u + d, v + d, w, h, W, H, `translateZ(${D / 2}px)`)} />
    <div className="p3-face" style={face(u + 2 * d + w, v + d, w, h, W, H, `rotateY(180deg) translateZ(${D / 2}px)`)} />
    <div className="p3-face" style={face(u, v + d, d, h, D, H, `rotateY(-90deg) translateZ(${W / 2}px)`)} />
    <div className="p3-face" style={face(u + d + w, v + d, d, h, D, H, `rotateY(90deg) translateZ(${W / 2}px)`)} />
    <div className="p3-face" style={face(u + d, v, w, d, W, D, `rotateX(90deg) translateZ(${H / 2}px)`)} />
    <div className="p3-face" style={face(u + d + w, v, w, d, W, D, `rotateX(-90deg) translateZ(${H / 2}px)`)} />
  </>)
}

/** A part with its pivot at (px,py) in units; the box hangs `pivotDrop` below/above the pivot. */
function Part(p: { tex: string; s: number; at: [number, number]; size: Dim; uv: [number, number]; uv2: [number, number]; grow2: number; pivot?: 'top' | 'center'; lift?: number; dx?: number; origin?: string; cls?: string }) {
  const [w, h] = p.size, s = p.s
  const off = p.pivot === 'top' ? (h * s) / 2 - (p.lift ?? 0) * s : 0
  return (
    <div className={p.cls} style={{ position: 'absolute', left: p.at[0] * s, top: p.at[1] * s, transformOrigin: p.origin ?? '0 0' }}>
      <div style={{ position: 'absolute', left: (p.dx ?? 0) * s, top: off }}>
        <Box tex={p.tex} u={p.uv[0]} v={p.uv[1]} size={p.size} s={s} />
        <Box tex={p.tex} u={p.uv2[0]} v={p.uv2[1]} size={p.size} grow={p.grow2} s={s} />
      </div>
    </div>)
}

export function Player({ skin, scale = 7, ready = true }: { skin: SkinInfo | null; scale?: number; ready?: boolean }) {
  const s = scale
  const [tex, setTex] = useState<string>('')
  useEffect(() => {
    if (!skin) { setTex(''); return }
    let alive = true
    const im = new Image()
    im.onload = () => { if (alive) setTex(normaliseSkin(im)) }
    im.src = skin.dataUrl
    return () => { alive = false }
  }, [skin])
  const [yaw, setYaw] = useState(-14)
  const drag = useRef<{ x: number; yaw: number } | null>(null)
  const slim = !!skin?.slim
  const aw = slim ? 3 : 4
  const parts = useMemo(() => ({ aw }), [aw])
  // Coordinates: x right, y down, origin = centre of torso top. 32 units tall.
  return (
    <div className="p3-scene" style={{ width: 32 * s, height: 36 * s, position: 'relative', touchAction: 'none', cursor: 'grab', opacity: ready ? 1 : 0, transition: 'opacity .2s' }}
      onPointerDown={e => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); drag.current = { x: e.clientX, yaw } }}
      onPointerMove={e => { if (drag.current) setYaw(drag.current.yaw + (e.clientX - drag.current.x) * 0.7) }}
      onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}>
      <div style={{ position: 'absolute', left: '50%', bottom: 0, width: 14 * s, height: 2.2 * s, marginLeft: -7 * s, borderRadius: '50%', background: 'rgba(0,0,0,.4)', filter: 'blur(6px)' }} />
      <div style={{ position: 'absolute', left: '50%', top: 2 * s, width: 0, height: 0 }}>
        <div className="p3-world" style={{ position: 'absolute', left: 0, top: 0, transform: `rotateX(-8deg) rotateY(${yaw}deg)` }}>
          <div className="p3-sway" style={{ position: 'absolute', left: 0, top: 0, transformOrigin: `0px ${32 * s}px` }}>
          {/* legs */}
          <Part tex={tex} s={s} at={[-2, 19.7]} size={[4, 12, 4]} uv={[0, 16]} uv2={[0, 32]} grow2={0.25} pivot="top" />
          <Part tex={tex} s={s} at={[2, 19.7]} size={[4, 12, 4]} uv={[16, 48]} uv2={[0, 48]} grow2={0.25} pivot="top" />
          {/* body */}
          <Part tex={tex} s={s} at={[0, 14]} size={[8, 12, 4]} uv={[16, 16]} uv2={[16, 32]} grow2={0.25} />
          {/* right arm (hangs) */}
          <Part tex={tex} s={s} at={[-4 - parts.aw / 2, 8]} size={[parts.aw, 12, 4]} uv={[40, 16]} uv2={[40, 32]} grow2={0.25} pivot="top" />
          {/* left arm (waves) */}
          <Part tex={tex} s={s} at={[4 + parts.aw / 2, 10]} size={[parts.aw, 12, 4]} uv={[32, 48]} uv2={[48, 48]} grow2={0.25} pivot="top" lift={2} cls="p3-wave" />
          {/* head */}
          <Part tex={tex} s={s} at={[0, 4.1]} origin={`0px ${4 * s}px`} size={[8, 8, 8]} uv={[0, 0]} uv2={[32, 0]} grow2={0.5} cls="p3-head" />
          </div>
        </div>
      </div>
    </div>)
}
