import type { CSSProperties, ReactNode } from 'react'
import { CMODELS, type CEl, type CModelData } from '../lib/cmodels'

/** Renders a Cosmetica / Blockbench block model as CSS 3D. 1 model unit = 5 px (the same scale as the player). */
const U = 5

export interface Box { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number }

/** Bounds of the model. Elements that carry their own rotation are left out when anything else exists, so a tilted flap does not move the anchor. */
export function bounds(m: CModelData): Box {
  const plain = m.els.filter(e => !e.r)
  const use = plain.length ? plain : m.els
  const b: Box = { minX: 1e9, maxX: -1e9, minY: 1e9, maxY: -1e9, minZ: 1e9, maxZ: -1e9 }
  for (const e of use) {
    b.minX = Math.min(b.minX, e.a[0], e.b[0]); b.maxX = Math.max(b.maxX, e.a[0], e.b[0])
    b.minY = Math.min(b.minY, e.a[1], e.b[1]); b.maxY = Math.max(b.maxY, e.a[1], e.b[1])
    b.minZ = Math.min(b.minZ, e.a[2], e.b[2]); b.maxZ = Math.max(b.maxZ, e.a[2], e.b[2])
  }
  return b
}

type Side = 'north' | 'south' | 'east' | 'west' | 'up' | 'down'

function Face({ m, side, el, w, h, d }: { m: CModelData; side: Side; el: CEl; w: number; h: number; d: number }) {
  const f = el.f[side]; if (!f) return null
  const [u1, v1, u2, v2] = f.uv
  const pw = side === 'south' || side === 'north' || side === 'up' || side === 'down' ? w : d
  const ph = side === 'up' || side === 'down' ? d : h
  const du = Math.abs(u2 - u1) / 16, dv = Math.abs(v2 - v1) / 16
  if (pw < 0.01 || ph < 0.01 || !du || !dv) return null
  const rot = (((f.r ?? 0) % 360) + 360) % 360
  const swap = rot === 90 || rot === 270
  const bw = swap ? ph : pw, bh = swap ? pw : ph
  const sx = bw / du, sy = bh / dv
  const x0 = -Math.min(u1, u2) / 16 * sx, y0 = -Math.min(v1, v2) / 16 * sy
  const transform = {
    south: `translateZ(${d / 2}px)`,
    north: `rotateY(180deg) translateZ(${d / 2}px)`,
    west: `rotateY(-90deg) translateZ(${w / 2}px)`,
    east: `rotateY(90deg) translateZ(${w / 2}px)`,
    up: `rotateX(90deg) translateZ(${h / 2}px)`,
    down: `rotateX(-90deg) translateZ(${h / 2}px)`
  }[side]
  const inner: CSSProperties = {
    left: (pw - bw) / 2, top: (ph - bh) / 2, width: bw, height: bh,
    backgroundImage: `url(${m.url})`, backgroundSize: `${sx}px ${sy * m.frames}px`,
    backgroundPosition: m.frames > 1 ? `${x0}px calc(${y0}px - var(--f, 0) * ${sy}px)` : `${x0}px ${y0}px`,
    transform: `${rot ? `rotate(${rot}deg) ` : ''}scale(${u2 < u1 ? -1 : 1}, ${v2 < v1 ? -1 : 1})`
  }
  return <div className={`cf ${side === 'up' ? 'cf-up' : side === 'down' ? 'cf-down' : side === 'east' || side === 'west' ? 'cf-side' : ''}`} style={{ width: pw, height: ph, left: (w - pw) / 2, top: (h - ph) / 2, transform }}><i style={inner} /></div>
}

function Elem({ m, el, a, front }: { m: CModelData; el: CEl; a: number[]; front?: number }) {
  const w = Math.abs(el.b[0] - el.a[0]) * U, h = Math.abs(el.b[1] - el.a[1]) * U, d = Math.abs(el.b[2] - el.a[2]) * U
  const c = [(el.a[0] + el.b[0]) / 2, (el.a[1] + el.b[1]) / 2, (el.a[2] + el.b[2]) / 2]
  const o = el.r ? el.r.origin : c
  // Block-model space has y up; the player scene has y down. A rotation about y keeps its sign, about x or z it flips.
  const spin = el.r ? ` rotate${el.r.axis.toUpperCase()}(${el.r.axis === 'y' ? el.r.angle : -el.r.angle}deg)` : ''
  // Parts that sit on the front of the torso (shoulder straps) are lifted 2px forward so a skin's jacket layer (1.5px thick) cannot hide them. Local -z is forward.
  const lift = front !== undefined && Math.max(el.a[2], el.b[2]) <= front + 0.001 ? -2 : 0
  const wrap = `translate3d(${(o[0] - a[0]) * U}px, ${-(o[1] - a[1]) * U}px, ${(o[2] - a[2]) * U + lift}px)${spin}`
  const ex = (c[0] - o[0]) * U, ey = -(c[1] - o[1]) * U, ez = (c[2] - o[2]) * U
  return (
    <div className="cw" style={{ transform: wrap }}>
      <div className="ce" style={{ width: w, height: h, left: ex - w / 2, top: ey - h / 2, transform: `translateZ(${ez}px)` }}>
        {(['south', 'north', 'west', 'east', 'up', 'down'] as Side[]).map(s => <Face key={s} m={m} side={s} el={el} w={w} h={h} d={d} />)}
      </div>
    </div>)
}

/** The model positioned by an anchor: `a` is the model-space point that lands on the group's origin. */
export function CGroup({ id, a, at, flip = false, scale = 1, still = false, front }: { id: string; a: number[]; at: string; flip?: boolean; scale?: number; still?: boolean; front?: number }) {
  const m = CMODELS[id]; if (!m) return null
  return (
    <div data-m={id} className={`cg ${m.frames > 1 && !still ? "cg-anim" : ""}`} style={{ transform: `${at}${flip ? ' rotateY(180deg)' : ''}${scale !== 1 ? ` scale(${scale})` : ''}`, ['--cn' as string]: m.frames, ['--cms' as string]: `${m.ms * m.frames}ms` }}>
      {m.els.map((el, i) => <Elem key={i} m={m} el={el} a={a} front={front} />)}
    </div>)
}

export type Slot = 'hats' | 'auras' | 'back' | 'arm'

/** Where each kind of model sits on the player (player scene: x centre 44, head top y 0, feet y 160, torso back z -10). */
export function wornModel(slot: Slot, id: string, armW = 20): ReactNode {
  const m = CMODELS[id]; if (!m) return null
  const b = bounds(m)
  if (slot === 'hats') return <CGroup key={id} id={id} a={[8, b.minY, 8]} at="translate3d(44px, 3px, 0)" />
  if (slot === 'auras') return <CGroup key={id} id={id} a={[8, 0, 8]} at="translate3d(44px, 160px, 0)" />
  if (slot === 'back') return <CGroup key={id} id={id} a={m.anc ?? [8, (b.minY + b.maxY) / 2, b.minZ]} at="translate3d(44px, 70px, -10px)" flip front={m.anc ? m.anc[2] - 4 : undefined} />
  return <CGroup key={id} id={id} a={[(b.minX + b.maxX) / 2, b.maxY, (b.minZ + b.maxZ) / 2]} at={`translate3d(${armW / 2}px, 0, 0)`} />
}

function boundsAll(m: CModelData): Box {
  const b: Box = { minX: 1e9, maxX: -1e9, minY: 1e9, maxY: -1e9, minZ: 1e9, maxZ: -1e9 }
  for (const e of m.els) {
    b.minX = Math.min(b.minX, e.a[0], e.b[0]); b.maxX = Math.max(b.maxX, e.a[0], e.b[0])
    b.minY = Math.min(b.minY, e.a[1], e.b[1]); b.maxY = Math.max(b.maxY, e.a[1], e.b[1])
    b.minZ = Math.min(b.minZ, e.a[2], e.b[2]); b.maxZ = Math.max(b.maxZ, e.a[2], e.b[2])
  }
  return b
}

/** A small turning preview of a model for store cards. */
export function ModelIcon({ id, size = 96, still = false }: { id: string; size?: number; still?: boolean }) {
  const m = CMODELS[id]; if (!m) return null
  const b = boundsAll(m)
  const dim = Math.max(b.maxX - b.minX, b.maxY - b.minY, b.maxZ - b.minZ, 1)
  const k = (size * 0.66) / (dim * U)
  return (
    <span className="mdl-icon" data-m={id} style={{ width: size, height: size }}>
      <span className={`mdl-spin ${still ? 'still' : ''}`}>
        <CGroup id={id} a={[(b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, (b.minZ + b.maxZ) / 2]} at="translate3d(0,0,0)" scale={k} still={still} />
      </span>
    </span>)
}
