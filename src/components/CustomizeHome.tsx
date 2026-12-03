import { useState } from 'react'
import { Modal, Btn } from './N'
import { Icon } from './Icon'
import { NModel } from './NModel'
import type { Loadout } from './Worn'
import { setNocturne, useNocturne } from '../lib/prefs'
import { POSES, HOME_BGS, DEFAULT_POSE, poseAnimation } from '../lib/poses'
import fireVideo from '../assets/fireplace.webm'

/** One small, locked, animated character. Used for the pose cards and for the big preview. */
function Mini({ animation, skinUrl, slim, loadout }: { animation: string; skinUrl?: string; slim: boolean; loadout: Loadout }) {
  return <NModel loadout={loadout} flat noAuto locked skinUrl={skinUrl} animation={animation} slim={slim} yaw={0} onYaw={() => undefined} />
}

/** "Customize Home": pick the Home character's pose and the Home background, with a live preview. Nothing applies until Save. */
export function CustomizeHome({ skinUrl, slim, loadout, onClose }: { skinUrl?: string; slim: boolean; loadout: Loadout; onClose: () => void }) {
  const [n] = useNocturne()
  const [tab, setTab] = useState<'character' | 'background'>('character')
  const [pose, setPose] = useState(n.pose)
  const [bg, setBg] = useState(n.homeBg)
  const save = () => { setNocturne({ pose, homeBg: bg }); onClose() }
  const reset = () => { setPose(DEFAULT_POSE); setBg(0) }
  const cur = HOME_BGS[bg] ?? HOME_BGS[0]
  const picked = POSES.find(x => x.id === pose)
  return (
    <Modal className="chd" title="Customize Home" subtitle="Preview your changes here. They apply when you save." icon={<Icon name="pencil" />} onClose={onClose}
      footer={<>
        <Btn className="rst" onClick={reset}><Icon name="reset" /> Reset to Default</Btn>
        <Btn onClick={onClose}>Cancel</Btn>
        <Btn v="primary" onClick={save}>Save</Btn>
      </>}>
      <div className="chd-modal">
        <div className="chd-prev" data-testid="chd-preview">
          {cur.video ? <video className="chd-bg" src={fireVideo} poster={cur.src} muted loop playsInline autoPlay aria-hidden="true" /> : <div className="chd-bg" style={{ backgroundImage: `url(${cur.src})` }} />}
          <span className="chd-chip"><Icon name="eye" /> Preview</span>
          <Mini animation={poseAnimation(pose)} skinUrl={skinUrl} slim={slim} loadout={loadout} />
        </div>
        <div className="chd-tabs" role="tablist">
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
            <div className="chd-grid bgs" role="radiogroup" aria-label="Background">
              {HOME_BGS.map((x, i) => (
                <button key={x.name} type="button" role="radio" aria-checked={bg === i} aria-label={x.name} className={`bcard ${bg === i ? 'on' : ''}`} onClick={() => setBg(i)}>
                  <i style={{ backgroundImage: `url(${x.src})` }} /><b>{x.name}</b>
                </button>))}
            </div>
            <p className="chd-hint">The background behind your character on the Home page.</p>
          </>
        )}
      </div>
    </Modal>)
}
