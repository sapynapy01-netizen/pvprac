import { NSelect } from './NSelect'
import { useEffect, useMemo, useState } from 'react'
import type { AnyWorld, McVersionInfo, Profile } from '@shared/types'
import { allBanners } from '../lib/banners'
import { Icon } from './Icon'
import { sortVersions, supportedVersion } from '../lib/versions'
import { Btn, Field, Modal } from './N'
import { Banner } from './Banner'
import { Star } from 'lucide-react'
import logo from '../assets/logo.png'

const clean = (e: unknown) => (e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
const fmtSize = (n: number) => n >= 1073741824 ? `${(n / 1073741824).toFixed(1)} GB` : n >= 1048576 ? `${Math.max(1, Math.round(n / 1048576))} MB` : `${Math.max(1, Math.round(n / 1024))} KB`
const worldKey = (w: AnyWorld) => `${w.profileId}::${w.name}`
/** Minecraft colour codes (like §6) in world folder names are noise in a list. */
const plain = (s: string) => s.replace(/§./g, '')

/** "Choose a version": the banner, loader, version, name, and optional worlds to copy over. */
export function CreateProfile({ initialVersion = '', onClose, onCreated, onBrowse }: { initialVersion?: string; onClose: () => void; onCreated: (p: Profile) => void; onBrowse?: () => void }) {
  const [versions, setVersions] = useState<McVersionInfo[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [step, setStep] = useState<'kind' | 'client' | 'version' | 'finish'>('kind')
  const [withClient, setWithClient] = useState(true)
  const [version, setVersion] = useState(initialVersion)
  const [loader, setLoader] = useState<'vanilla' | 'fabric'>('fabric')
  const kindName = loader === 'fabric' ? 'Modded' : 'Vanilla'
  const [name, setName] = useState('')
  const [worlds, setWorlds] = useState<AnyWorld[]>([])
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [choosing, setChoosing] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const apply = (list: McVersionInfo[]) => { const ok = sortVersions(list.filter(supportedVersion)); setVersions(ok); setVersion(v => v || ok.find(x => x.type === 'release')?.id || '') }
  const load = () => { setLoadError(''); window.api.versions().then(r => apply(r.versions)).catch(e => setLoadError(clean(e))) }
  useEffect(() => {
    const off = window.api.onVersionsUpdated(r => apply(r.versions))
    load()
    void window.api.profiles.allWorlds().then(setWorlds).catch(() => setWorlds([]))
    return off
  }, [])

  const info = versions?.find(v => v.id === version)
  // Releases only (1.8.9 and newer, see lib/versions); Fabric versions only when playing modded.
  const shown = useMemo(() => (versions ?? []).filter(v => v.type === 'release' && (loader === 'vanilla' || v.fabric)), [versions, loader])
  const latest = shown[0]?.id ?? ''
  // Keep the chosen version valid when the loader changes (e.g. Modded has no 1.x release without Fabric).
  useEffect(() => { if (versions && shown.length && !shown.some(v => v.id === version)) setVersion(shown[0].id) }, [shown]) // eslint-disable-line react-hooks/exhaustive-deps
  const finalName = name.trim() || `${loader === 'fabric' ? 'Fabric' : 'Vanilla'} ${version}`

  const create = async () => {
    setBusy(true); setError('')
    try {
      const p = await window.api.profiles.create({ name: finalName.slice(0, 32), mcVersion: version, loader })
      const picks = worlds.filter(w => picked.has(worldKey(w))).map(w => ({ profileId: w.profileId, name: w.name }))
      if (picks.length) { try { await window.api.profiles.copyWorlds(p.id, picks) } catch { /* the version exists; worlds can be copied again later */ } }
      // Remembered per version so the launcher can honour it; stored only on this device.
      try { if (loader === 'fabric' && !withClient) localStorage.setItem(`pvprac-noclient:${p.id}`, '1') } catch { /* storage unavailable */ }
      onCreated(p)
    } catch (e) { setError(clean(e)); setBusy(false) }
  }

  if (choosing) {
    return (
      <Modal title="Copy worlds" subtitle="Copies are separate, so the originals stay untouched." icon={<Icon name="folder" />} onClose={() => setChoosing(false)} footer={<><Btn className="big" onClick={() => setChoosing(false)}>Back</Btn><Btn v="primary" className="big" onClick={() => setChoosing(false)}>Copy selected ({picked.size})</Btn></>}>
        {worlds.length === 0
          ? <p className="muted">No worlds were found in your other versions yet.</p>
          : <div className="wlist">
              {worlds.map(w => (
                <label key={worldKey(w)} className="wrow">
                  <input type="checkbox" checked={picked.has(worldKey(w))} onChange={() => setPicked(s => { const n = new Set(s); const k = worldKey(w); if (n.has(k)) n.delete(k); else n.add(k); return n })} />
                  <span className="wtxt"><b>{plain(w.name)}</b><small>{w.profileName} · Minecraft {w.mcVersion}</small></span>
                  <small className="wsize">{fmtSize(w.size)}</small>
                </label>))}
            </div>}
      </Modal>)
  }

  const arts = allBanners
  const back = step === 'kind' ? onClose : () => setStep(step === 'finish' ? 'version' : step === 'version' ? (loader === 'fabric' ? 'client' : 'kind') : 'kind')
  const next = () => { if (step === 'kind') setStep(loader === 'fabric' ? 'client' : 'version'); else if (step === 'client') setStep('version'); else if (step === 'version') setStep('finish'); else void create() }
  const title = step === 'kind' ? 'Create version' : step === 'client' ? 'Add PvpRac?' : step === 'version' ? 'Choose a version' : 'Almost there'
  const sub = step === 'kind' ? 'How do you want to play?' : step === 'client' ? 'Modded' : step === 'version' ? kindName : `${kindName} · Minecraft ${version}`
  return (
    <Modal wide title={title} subtitle={sub} onClose={onClose}
      footer={<>
        <Btn className="big" onClick={back}><Icon name="back" /> {step === 'kind' ? 'Cancel' : 'Back'}</Btn>
        <span className="spacer" />
        {step === 'kind' && onBrowse && <Btn className="big" onClick={onBrowse}>Browse mods &amp; packs</Btn>}
        <Btn v="primary" className="big" disabled={step !== 'kind' && (!version || busy)} onClick={next}>{step === 'finish' ? (busy ? 'Creating…' : 'Create version') : 'Next'}</Btn>
      </>}>
      {step === 'kind' && (
        <div className="kinds">
          <button type="button" className={`kind ${loader === 'vanilla' ? 'on' : ''}`} onClick={() => setLoader('vanilla')}>
            <div className="kart" style={{ backgroundImage: `url(${arts[4] ?? ''})` }} />
            <div className="kbody"><h3>Vanilla</h3><p>Enjoy the original Minecraft experience, without mods or added features.</p>
              <ul><li className="no">Mods and shaders<small>Not included</small></li><li className="no">Performance mods<small>Not included</small></li></ul></div>
          </button>
          <button type="button" className={`kind ${loader === 'fabric' ? 'on' : ''}`} onClick={() => setLoader('fabric')}>
            <div className="kart" style={{ backgroundImage: `url(${arts[20] ?? arts[11] ?? ''})` }} />
            <div className="kbody"><h3>Modded <span className="rec">Recommended</span></h3><p>Play with mods. Runs on Fabric, with Mods &amp; Packs ready to use.</p>
              <ul><li className="yes">Mods, resource packs and shaders<small>Included</small></li><li className="yes">Fabric mod loader<small>Included</small></li></ul></div>
          </button>
        </div>)}
      {step === 'client' && (
        <div className="cchoices">
          <button type="button" className={`cchoice yes ${withClient ? 'on' : ''}`} onClick={() => setWithClient(true)}>
            <span className="crec"><Star size={14} /> Recommended</span>
            <img src={logo} alt="" /><b>With PvpRac</b><small>PvpRac client + FPS improvements</small>
          </button>
          <button type="button" className={`cchoice no ${!withClient ? 'on' : ''}`} onClick={() => setWithClient(false)}>
            <b>Without PvpRac</b><small>Choose your own mods</small>
          </button>
        </div>)}
      {step === 'version' && (<>
        {loadError
          ? <p className="muted">{loadError} <Btn v="ghost" onClick={load}>Try again</Btn></p>
          : <>
            <div className="vhero" style={{ position: 'relative', isolation: 'isolate' }}>
              <Banner mc={version || latest} />
              <div className="vhero-t"><b>{version || '…'}</b><small>{version && version === latest ? 'Latest release' : 'Minecraft Java Edition'}</small></div>
            </div>
            <label>Other versions</label>
            <NSelect value={version} onChange={e => setVersion(e.target.value)} disabled={!versions}>{!versions && <option>Loading…</option>}{shown.map(v => <option key={v.id} value={v.id}>{v.id}</option>)}</NSelect>
          </>}
      </>)}
      {step === 'finish' && (<>
        <div className="vhero short" style={{ position: 'relative', isolation: 'isolate' }}><Banner mc={version} /><div className="vhero-t"><b>{finalName}</b><small>{kindName} · Minecraft {version}</small></div></div>
        <label>Name</label>
        <input placeholder="Automatically generated" maxLength={32} value={name} onChange={e => setName(e.target.value)} />
        <Field title="Copy worlds" desc={picked.size ? `${picked.size} selected` : 'Optional: bring worlds over from your other versions'}><Btn onClick={() => setChoosing(true)}>Choose</Btn></Field>
        {error && <p role="alert" style={{ color: '#ff8fa0', marginTop: 8 }}>{error}</p>}
      </>)}
    </Modal>
  )
}
