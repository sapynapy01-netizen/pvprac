import { NSelect } from './NSelect'
import { useEffect, useMemo, useState } from 'react'
import type { AnyWorld, McVersionInfo, Profile } from '@shared/types'
import { bannerArt } from '../lib/banners'
import { supportedVersion } from '../lib/versions'
import { Btn, Field, Modal } from './N'

const clean = (e: unknown) => (e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
const fmtSize = (n: number) => n >= 1073741824 ? `${(n / 1073741824).toFixed(1)} GB` : n >= 1048576 ? `${Math.max(1, Math.round(n / 1048576))} MB` : `${Math.max(1, Math.round(n / 1024))} KB`
const worldKey = (w: AnyWorld) => `${w.profileId}::${w.name}`
/** Minecraft colour codes (like §6) in world folder names are noise in a list. */
const plain = (s: string) => s.replace(/§./g, '')

/** "Choose a version": the banner, loader, version, name, and optional worlds to copy over. */
export function CreateProfile({ initialVersion = '', onClose, onCreated }: { initialVersion?: string; onClose: () => void; onCreated: (p: Profile) => void }) {
  const [versions, setVersions] = useState<McVersionInfo[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [snapshots, setSnapshots] = useState(false)
  const [version, setVersion] = useState(initialVersion)
  const [loader, setLoader] = useState<'vanilla' | 'fabric'>('fabric')
  const [name, setName] = useState('')
  const [worlds, setWorlds] = useState<AnyWorld[]>([])
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [choosing, setChoosing] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const apply = (list: McVersionInfo[]) => { const ok = list.filter(supportedVersion); setVersions(ok); setVersion(v => v || ok.find(x => x.type === 'release')?.id || '') }
  const load = () => { setLoadError(''); window.api.versions().then(r => apply(r.versions)).catch(e => setLoadError(clean(e))) }
  useEffect(() => {
    const off = window.api.onVersionsUpdated(r => apply(r.versions))
    load()
    void window.api.profiles.allWorlds().then(setWorlds).catch(() => setWorlds([]))
    return off
  }, [])

  const info = versions?.find(v => v.id === version)
  useEffect(() => { if (info && !info.fabric) setLoader('vanilla') }, [info])
  const shown = useMemo(() => (versions ?? []).filter(v => (snapshots || v.type === 'release' || v.id === version) && (loader === 'vanilla' || v.fabric)), [versions, snapshots, loader, version])
  const finalName = name.trim() || `${loader === 'fabric' ? 'Fabric' : 'Vanilla'} ${version}`

  const create = async () => {
    setBusy(true); setError('')
    try {
      const p = await window.api.profiles.create({ name: finalName.slice(0, 32), mcVersion: version, loader })
      const picks = worlds.filter(w => picked.has(worldKey(w))).map(w => ({ profileId: w.profileId, name: w.name }))
      if (picks.length) { try { await window.api.profiles.copyWorlds(p.id, picks) } catch { /* the version exists; worlds can be copied again later */ } }
      onCreated(p)
    } catch (e) { setError(clean(e)); setBusy(false) }
  }

  if (choosing) {
    return (
      <Modal title="Copy worlds" onClose={() => setChoosing(false)} footer={<><Btn onClick={() => setChoosing(false)}>Back</Btn><Btn v="primary" onClick={() => setChoosing(false)}>Copy selected ({picked.size})</Btn></>}>
        {worlds.length === 0
          ? <p className="muted">No worlds were found in your other versions yet.</p>
          : <><p className="muted">Pick worlds from your other versions. Copies are separate, so the originals stay untouched.</p>
            <div style={{ maxHeight: 340, overflow: 'auto', marginTop: 8 }}>
              {worlds.map(w => (
                <label key={worldKey(w)} className="nflex" style={{ padding: '7px 2px' }}>
                  <input type="checkbox" checked={picked.has(worldKey(w))} onChange={() => setPicked(s => { const n = new Set(s); const k = worldKey(w); if (n.has(k)) n.delete(k); else n.add(k); return n })} />
                  <span className="spacer" style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{plain(w.name)} <small>· {w.profileName} · {w.mcVersion}</small></span>
                  <small>{fmtSize(w.size)}</small>
                </label>))}
            </div></>}
      </Modal>)
  }

  return (
    <Modal title="Choose a version" onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn v="primary" disabled={!version || busy} onClick={() => void create()}>{busy ? 'Creating…' : 'Create version'}</Btn></>}>
      <div className="banner" style={{ backgroundImage: `url(${bannerArt(version || '1.21').src})`, backgroundPosition: bannerArt(version || '1.21').style.backgroundPosition }}>
        <div><div className="tiny">Java Edition</div><h1>{version || '-'}</h1></div>
      </div>
      <label>Mod loader</label>
      <NSelect value={loader} onChange={e => setLoader(e.target.value as 'vanilla' | 'fabric')}>
        <option value="vanilla">Vanilla</option>
        <option value="fabric" disabled={!!info && !info.fabric}>Fabric{info && !info.fabric ? ' (not available for this version)' : ''}</option>
      </NSelect>
      <label>Other versions</label>
      {loadError
        ? <p className="muted">{loadError} <Btn v="ghost" onClick={load}>Try again</Btn></p>
        : <NSelect value={version} onChange={e => setVersion(e.target.value)} disabled={!versions}>{!versions && <option>Loading…</option>}{shown.map(v => <option key={v.id} value={v.id}>{v.id}{v.type === 'snapshot' ? ' (snapshot)' : ''}</option>)}</NSelect>}
      <Field title="Show snapshots" desc="Include test versions in the list"><input type="checkbox" checked={snapshots} onChange={e => setSnapshots(e.target.checked)} /></Field>
      <label>Profile name</label>
      <input placeholder="Automatically generated" maxLength={32} value={name} onChange={e => setName(e.target.value)} />
      <Field title="Copy worlds" desc={picked.size ? `${picked.size} selected` : 'Optional'}><Btn onClick={() => setChoosing(true)}>Choose</Btn></Field>
      {error && <p role="alert" style={{ color: '#ff8fa0', marginTop: 8 }}>{error}</p>}
    </Modal>
  )
}
