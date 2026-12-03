import { useEffect, useRef, useState } from 'react'

/** Uploaded Home backgrounds live in IndexedDB on this PC (they can be 16-32 MB, far more than localStorage holds). */
export type BgKind = 'image' | 'animated'
export const BG_RULES: Record<BgKind, { types: string[]; accept: string; maxMb: number; label: string }> = {
  image: { types: ['image/png', 'image/jpeg', 'image/webp'], accept: 'image/png,image/jpeg,image/webp', maxMb: 16, label: 'PNG, JPEG or WebP' },
  animated: { types: ['image/gif', 'image/webp'], accept: 'image/gif,image/webp', maxMb: 32, label: 'GIF or animated WebP' }
}

/** Why a file cannot be used, or '' when it is fine. */
export function checkBgFile(kind: BgKind, f: { type: string; size: number }): string {
  const r = BG_RULES[kind]
  if (!r.types.includes(f.type)) return `Use ${r.label}.`
  if (f.size > r.maxMb * 1024 * 1024) return `That file is larger than ${r.maxMb} MB.`
  return ''
}

const DB = 'pvprac-home-bg', STORE = 'files'
const open = (): Promise<IDBDatabase> => new Promise((res, rej) => {
  const rq = indexedDB.open(DB, 1)
  rq.onupgradeneeded = () => { rq.result.createObjectStore(STORE) }
  rq.onsuccess = () => res(rq.result)
  rq.onerror = () => rej(rq.error)
})
export async function saveBg(kind: BgKind, blob: Blob): Promise<void> {
  const db = await open()
  await new Promise<void>((res, rej) => { const t = db.transaction(STORE, 'readwrite'); t.objectStore(STORE).put(blob, kind); t.oncomplete = () => res(); t.onerror = () => rej(t.error) })
  db.close()
}
export async function loadBg(kind: BgKind): Promise<Blob | null> {
  try {
    const db = await open()
    const b = await new Promise<Blob | null>((res, rej) => { const rq = db.transaction(STORE).objectStore(STORE).get(kind); rq.onsuccess = () => res((rq.result as Blob) ?? null); rq.onerror = () => rej(rq.error) })
    db.close(); return b
  } catch { return null }
}
export async function deleteBg(kind: BgKind): Promise<void> {
  try {
    const db = await open()
    await new Promise<void>((res, rej) => { const t = db.transaction(STORE, 'readwrite'); t.objectStore(STORE).delete(kind); t.oncomplete = () => res(); t.onerror = () => rej(t.error) })
    db.close()
  } catch { /* nothing stored */ }
}

/** An object URL for the stored background of a kind (null while loading or when none is stored). `rev` forces a reload after a save. */
export function useStoredBg(kind: BgKind, present: boolean, rev = 0): string | null {
  const [url, setUrl] = useState<string | null>(null)
  const last = useRef<string | null>(null)
  useEffect(() => {
    if (!present) { setUrl(null); return }
    let live = true
    void loadBg(kind).then(b => {
      if (!live || !b) return
      const made = URL.createObjectURL(b); const old = last.current; last.current = made; setUrl(made)
      if (old) setTimeout(() => URL.revokeObjectURL(old), 1500) // the picture may still be on screen for a moment
    })
    return () => { live = false }
  }, [kind, present, rev])
  useEffect(() => () => { if (last.current) URL.revokeObjectURL(last.current) }, [])
  return url
}
