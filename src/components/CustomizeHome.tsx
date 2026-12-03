import { useEffect, useRef, useState } from 'react'
import { Modal, Btn } from './N'
import { Icon } from './Icon'
import { NModel } from './NModel'
import { HomeBg, type BgMode } from './HomeBg'
import { Toggle } from './ui'
import type { Loadout } from './Worn'
import { setNocturne, useNocturne } from '../lib/prefs'
import { POSES, HOME_BGS, DEFAULT_POSE, poseAnimation } from '../lib/poses'
import { BG_RULES, checkBgFile, saveBg, deleteBg, useStoredBg, type BgKind } from '../lib/homebg'

/** One small, locked, animated character. Used for the pose cards and for the big preview. */
function Mini({ animation, skinUrl, slim, loadout }: { animation: string; skinUrl?: string; slim: boolean; loadout: Loadout }) {
  return <NModel loadout={loadout} flat noAuto locked skinUrl={skinUrl} animation={animation} slim={slim} yaw={0} onYaw={() => undefined} />
}

/** An uploaded file waiting for Save (`file`), or a stored one the person removed (`removed`). */
interface Draft { file: File | null; removed: boolean }
const none: Draft = { file: null, removed: false }

/** A WebP is animated when its header says so (VP8X flags, bit 1). GIFs are accepted as they are. */
async function isAnimatedWebp(f: File): Promise<boolean> {
  const b = new Uint8Array(await f.slice(0, 32).arrayBuffer())
  const tag = (o: number) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3])
  return tag(0) === 'RIFF' && tag(8) === 'WEBP' && tag(12) === 'VP8X' && (b[20] & 2) !== 0
}

/** "Customize Home": pick the Home character's pose and the Home background, with a live preview. Nothing applies until Save. */
export function CustomizeHome({ skinUrl, slim, loadout, onClose }: { skinUrl?: string; slim: boolean; loadout: Loadout; onClose: () => void }) {
  const [n] = useNocturne()
  const [tab, setTab] = useState<'character' | 'background'>('character')
  const [pose, setPose] = useState(n.pose)
  const [mode, setMode] = useState<BgMode>(n.bgMode)
  const [scene, setScene] = useState(n.homeBg)
  const [animate, setAnimate] = useState(n.bgAnimate)
  const [img, setImg] = useState<Draft>(none)
  const [ani, setAni] = useState<Draft>(none)
  const [err, setErr] = useState<Record<BgKind, string>>({ image: '', animated: '' })
  const [saveErr, setSaveErr] = useState('')
  const [busy, setBusy] = useState(false)

  const drafts = { image: img, animated: ani } as const
  const setDraft = { image: setImg, animated: setAni } as const
  const stored = { image: useStoredBg('image', n.hasImage && !img.removed, n.bgRev), animated: useStoredBg('animated', n.hasAnimated && !ani.removed, n.bgRev) }
  const fresh = { image: useObjectUrl(img.file), animated: useObjectUrl(ani.file) }
  const url = { image: fresh.image ?? (drafts.image.removed ? null : stored.image), animated: fresh.animated ?? (drafts.animated.removed ? null : stored.animated) }
  const has = { image: !!drafts.image.file || (n.hasImage && !drafts.image.removed), animated: !!drafts.animated.file || (n.hasAnimated && !drafts.animated.removed) }
  const effective: BgMode = mode === 'image' && has.image ? 'image' : mode === 'animated' && has.animated ? 'animated' : 'scene'

  const pick = async (kind: BgKind, f: File | undefined) => {
    if (!f) return
    let why = checkBgFile(kind, f)
    if (!why && kind === 'animated' && f.type === 'image/webp' && !(await isAnimatedWebp(f))) why = 'That WebP is not animated. Use the Image card for still pictures.'
    setErr(e => ({ ...e, [kind]: why }))
    if (why) return
    setDraft[kind]({ file: f, removed: false }); setMode(kind)
  }
  const remove = (kind: BgKind) => { setDraft[kind]({ file: null, removed: true }); setErr(e => ({ ...e, [kind]: '' })); if (mode === kind) setMode('scene') }

  const save = async () => {
    setBusy(true); setSaveErr('')
    try {
      for (const kind of ['image', 'animated'] as const) {
        const d = drafts[kind]
        if (d.file) await saveBg(kind, d.file); else if (d.removed) await deleteBg(kind)
      }
      setNocturne({ pose, homeBg: scene, bgMode: effective, bgAnimate: animate, hasImage: has.image, hasAnimated: has.animated, bgRev: Date.now() })
      onClose()
    } catch {
      setSaveErr('Could not save the background. Free some disk space and try again.'); setBusy(false)
    }
  }
  const reset = () => { setPose(DEFAULT_POSE); setMode('scene'); setScene(0); setAnimate(true) }
  const picked = POSES.find(x => x.id === pose)

  return (
    <Modal className="chd" title="Customize Home" subtitle="Preview your changes here. They apply when you save." icon={<Icon name="pencil" />} onClose={onClose}
      footer={<>
        <Btn className="rst" onClick={reset}><Icon name="reset" /> Reset to Default</Btn>
        <span className="chd-err" role={saveErr ? 'alert' : undefined}>{saveErr}</span>
        <Btn onClick={onClose}>Cancel</Btn>
        <Btn v="primary" onClick={() => void save()} disabled={busy}>{busy ? 'Saving…' : 'Save'}</Btn>
      </>}>
      <div className="chd-modal">
        <div className="chd-prev" data-testid="chd-preview">
          <HomeBg mode={effective} scene={scene} imageUrl={url.image} animatedUrl={url.animated} play animate={animate} className="chd-bg" videoClass="chd-bg" />
          <span className="chd-chip"><Icon name="eye" /> Preview</span>
          <Mini animation={poseAnimation(pose)} skinUrl={skinUrl} slim={slim} loadout={loadout} />
        </div>
        <div className="chd-tabs" role="tablist" aria-label="Customize">
          <button type="button" role="tab" aria-selected={tab === 'character'} className={tab === 'character' ? 'on' : ''} onClick={() => setTab('character')}><Icon name="user" /> Character</button>
          <button type="button" role="tab" aria-selected={tab === 'background'} className={tab === 'background' ? 'on' : ''} onClick={() => setTab('background')}><Icon name="layers" /> Background</button>
        </div>

        {tab === 'character' ? (
          <>
            <div className="chd-grid poses" role="radiogroup" aria-label="Pose">
              <button type="button" role="radio" aria-checked={pose === 'random'} className={`pcard rand ${pose === 'random' ? 'on' : ''}`} onClick={() => setPose('random')}>
                <span className="ric"><Icon name="shuffle" /></span><b>Random</b>
                {pose === 'random' && <span className="pbadge"><Icon name="check" /></span>}
              </button>
              {POSES.map(x => (
                <button key={x.id} type="button" role="radio" aria-checked={pose === x.id} aria-label={x.label} title={x.desc} className={`pcard ${pose === x.id ? 'on' : ''}`} onClick={() => setPose(x.id)}>
                  <Mini animation={x.id === 'wave' ? 'wave' : `pose-${x.id}`} skinUrl={skinUrl} slim={slim} loadout={loadout} />
                  <b>{x.label}</b>
                  {pose === x.id && <span className="pbadge"><Icon name="check" /></span>}
                </button>))}
            </div>
            <p className="chd-hint">{pose === 'random' ? 'A new pose is picked each time you open the launcher.' : picked ? picked.desc + '. Poses use your equipped skin and cosmetics.' : ''}</p>
          </>
        ) : (
          <>
            <div className="chd-grid bgmodes">
              {/* Scene */}
              <section className={`bmode ${effective === 'scene' ? 'on' : ''}`}>
                <button type="button" role="radio" aria-checked={effective === 'scene'} aria-label="Scene background" className="bhead" onClick={() => setMode('scene')}>
                  <span className="bico"><Icon name="scene" /></span>
                  <span className="btxt"><b>Scene</b><small>Built-in backgrounds</small></span>
                  <span className="pbadge"><Icon name="check" /></span>
                </button>
                <div className="bscenes" role="radiogroup" aria-label="Scene">
                  {HOME_BGS.map((x, i) => (
                    <button key={x.name} type="button" role="radio" aria-checked={scene === i} aria-label={x.name} title={x.name} className={`bscene ${scene === i ? 'on' : ''}`} onClick={() => { setScene(i); setMode('scene') }}>
                      <i style={{ backgroundImage: `url(${x.src})` }} /><span>{x.name}</span>
                    </button>))}
                </div>
                <div className="brow"><span><b>Animate</b><small>Moves the fire and the drifting sparks</small></span><Toggle on={animate} onChange={setAnimate} label="Animate" /></div>
              </section>

              {(['image', 'animated'] as const).map(kind => {
                const r = BG_RULES[kind]; const title = kind === 'image' ? 'Image' : 'Animated'
                return (
                  <section key={kind} className={`bmode ${effective === kind ? 'on' : ''}`} data-kind={kind}>
                    <button type="button" role="radio" aria-checked={effective === kind} aria-label={`${title} background`} className="bhead"
                      onClick={() => { if (has[kind]) setMode(kind); else document.getElementById(`bgfile-${kind}`)?.click() }}>
                      <span className="bico"><Icon name={kind === 'image' ? 'image' : 'film'} /></span>
                      <span className="btxt"><b>{title}</b><small>{r.label}, up to {r.maxMb} MB</small></span>
                      <span className="pbadge"><Icon name="check" /></span>
                    </button>
                    <Drop kind={kind} url={url[kind]} error={err[kind]} onFile={f => void pick(kind, f)} />
                    <div className="bact">
                      <Btn onClick={() => document.getElementById(`bgfile-${kind}`)?.click()} aria-label={`Upload ${kind === 'image' ? 'image' : 'animated background'}`}><Icon name="upload" /> {has[kind] ? 'Replace' : 'Upload'}</Btn>
                      {has[kind] && <Btn v="ghost" onClick={() => remove(kind)} aria-label={`Remove ${kind === 'image' ? 'image' : 'animated background'}`}><Icon name="trash" /> Remove</Btn>}
                    </div>
                    <input id={`bgfile-${kind}`} type="file" hidden accept={r.accept} aria-label={`${title} file`} onChange={e => { void pick(kind, e.target.files?.[0]); e.target.value = '' }} />
                  </section>)
              })}
            </div>
            <p className="chd-hint">The background behind your character on the Home page. Uploads stay on this PC.</p>
          </>
        )}
      </div>
    </Modal>)
}

/** An object URL for a picked file; the old one is released a moment after the new one replaces it. */
function useObjectUrl(f: File | null): string | null {
  const [u, setU] = useState<string | null>(null)
  const last = useRef<string | null>(null)
  useEffect(() => {
    const old = last.current
    if (!f) { last.current = null; setU(null) } else { const made = URL.createObjectURL(f); last.current = made; setU(made) }
    if (old) setTimeout(() => URL.revokeObjectURL(old), 1500)
  }, [f])
  useEffect(() => () => { if (last.current) URL.revokeObjectURL(last.current) }, [])
  return u
}

/** A picture well that also accepts a dropped file. */
function Drop({ kind, url, error, onFile }: { kind: BgKind; url: string | null; error: string; onFile: (f: File) => void }) {
  const [over, setOver] = useState(false)
  return (
    <div className={`bdrop ${over ? 'over' : ''} ${url ? 'has' : ''}`} data-testid={`drop-${kind}`}
      onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
      onDrop={e => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files?.[0]; if (f) onFile(f) }}>
      {url ? <i style={{ backgroundImage: `url(${url})` }} /> : <span><Icon name={kind === 'image' ? 'image' : 'film'} />Drop a file here</span>}
      {error && <p className="berr" role="alert">{error}</p>}
    </div>)
}
