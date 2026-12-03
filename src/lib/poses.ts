import scene1 from '../assets/nocturne/scene1.svg'
import scene2 from '../assets/nocturne/scene2.svg'
import scene3 from '../assets/nocturne/scene3.svg'
import firePoster from '../assets/fireplace.jpg'

export interface PoseDef { id: string; label: string; desc: string }
/** Poses for the Home character. 'wave' keeps its own animation class; every other pose is `pose-<id>` (see nocturne.css, "Poses"). */
export const POSES: PoseDef[] = [
  { id: 'swagger', label: 'Swagger', desc: 'Weight on one leg, hips tilted, elbows out' },
  { id: 'easy', label: 'Easy', desc: 'Relaxed stance with a slow breathing sway' },
  { id: 'radiant', label: 'Radiant', desc: 'Arms open to the sides, gently pulsing' },
  { id: 'stride', label: 'Stride', desc: 'A calm walk in place' },
  { id: 'lean', label: 'Lean', desc: 'A casual lean from the hips' },
  { id: 'wave', label: 'Wave', desc: 'Sways and waves hello' }
]
export const DEFAULT_POSE = 'wave'

// "Random" is decided once per launch, so the character does not change every time the Home page is shown.
const launchPick = POSES[Math.floor(Math.random() * POSES.length)].id
export const resolvePose = (id: string): string => id === 'random' ? launchPick : POSES.some(p => p.id === id) ? id : DEFAULT_POSE
/** The animation class for NModel. */
export const poseAnimation = (id: string): string => { const r = resolvePose(id); return r === 'wave' ? 'wave' : `pose-${r}` }

export const HOME_BGS = [
  { name: 'Fireplace', src: firePoster, video: true },
  { name: 'Ashen Citadel', src: scene1, video: false },
  { name: 'Silent Expanse', src: scene2, video: false },
  { name: 'Crimson Woods', src: scene3, video: false }
]
