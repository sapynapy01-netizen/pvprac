import { useState } from 'react'
import { Modal, Btn } from './N'
import { Icon } from './Icon'
import { NModel } from './NModel'
import type { Loadout } from './Worn'
import { setNocturne, useNocturne } from '../lib/prefs'
import { POSES, DEFAULT_POSE, poseAnimation } from '../lib/poses'
import fireVideo from '../assets/fireplace.webm'
import firePoster from '../assets/fireplace.jpg'

/** One small, locked, animated character. Used for the pose cards and for the big preview. */
function Mini({ animation, skinUrl, slim, loadout }: { animation: string; skinUrl?: string; slim: boolean; loadout: Loadout }) {
  return <NModel loadout={loadout} flat noAuto locked skinUrl={skinUrl} animation={animation} slim={slim} yaw={0} onYaw={() => undefined} />
}

/** "Customize Home": pick the Home character's pose, with a live preview. Nothing applies until Save. */
export function CustomizeHome({ skinUrl, slim, loadout, onClose }: { skinUrl?: string; slim: boolean; loadout: Loadout; onClose: () => void }) {
  const [n] = useNocturne()
  const [pose, setPose] = useState(n.pose)
  const save = () => { setNocturne({ pose }); onClose() }
  const picked = POSES.find(x => x.id === pose)
  return (
    <Modal className="chd" title="Customize Home" subtitle="Choose how your character stands on the Home page. It applies when you save." icon={<Icon name="pencil" />} onClose={onClose}
      footer={<>
        <Btn className="rst" onClick={() => setPose(DEFAULT_POSE)}><Icon name="reset" /> Reset to Default</Btn>
        <span className="chd-spacer" />
        <Btn onClick={onClose}>Cancel</Btn>
        <Btn v="primary" onClick={save}>Save</Btn>
      </>}>
      <div className="chd-modal">
        <div className="chd-prev" data-testid="chd-preview">
          <video className="chd-bg" src={fireVideo} poster={firePoster} muted loop playsInline autoPlay aria-hidden="true" />
          <span className="chd-chip"><Icon name="eye" /> Preview</span>
          <Mini animation={poseAnimation(pose)} skinUrl={skinUrl} slim={slim} loadout={loadout} />
        </div>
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
      </div>
    </Modal>)
}
