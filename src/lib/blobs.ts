import { b64ToBytes, openBytes } from './e2e'

/** Files and voice messages received or sent are kept on this PC (IndexedDB), because the relay forgets them after a few hours. */
export interface FileRef { id: string; name: string; mime: string; size: number; url: string; key: string; dur?: number }

let dbp: Promise<IDBDatabase> | null = null
function db(): Promise<IDBDatabase> {
  return dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open('pvprac-files', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('f')
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error)
  })
}
async function idb<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db()
  return new Promise((res, rej) => { const rq = f(d.transaction('f', mode).objectStore('f')); rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error) })
}
export const saveBlob = (id: string, mime: string, data: Uint8Array) => idb('readwrite', s => s.put({ mime, data: data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) }, id)).catch(() => undefined)
const mem = new Map<string, string>()
const inflight = new Map<string, Promise<string | null>>()

/** A link the page can show (image, audio, download) for a file in a chat. Null when it is gone from the relay and was never saved here. */
export function fileUrl(f: FileRef): Promise<string | null> {
  const have = mem.get(f.id); if (have) return Promise.resolve(have)
  const run = inflight.get(f.id); if (run) return run
  const p = (async () => {
    let rec: { mime: string; data: ArrayBuffer } | undefined
    try { rec = await idb('readonly', s => s.get(f.id) as IDBRequest<{ mime: string; data: ArrayBuffer } | undefined>) } catch { /* no storage */ }
    if (!rec) {
      const r = await window.api.relay.download(f.url).catch(() => null)
      if (!r || r.status !== 200 || !r.data) return null
      const plain = await openBytes(b64ToBytes(r.data), f.key)
      if (!plain) return null
      await saveBlob(f.id, f.mime, plain)
      rec = { mime: f.mime, data: plain.buffer.slice(plain.byteOffset, plain.byteOffset + plain.byteLength) as ArrayBuffer }
    }
    const url = URL.createObjectURL(new Blob([rec.data], { type: f.mime }))
    mem.set(f.id, url); return url
  })().finally(() => inflight.delete(f.id))
  inflight.set(f.id, p); return p
}
