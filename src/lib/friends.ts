import { useEffect, useState } from 'react'

/** A friend, found by UID (the Minecraft UUID shown on the Profile page). Until PvpRac servers launch the list is kept on this device only. */
export interface Friend { uid: string; name: string; premium: boolean; added: number }

const KEY = 'pvprac-friends-v2'
const subs = new Set<() => void>()

export const plainUid = (u: string) => u.replace(/-/g, '').toLowerCase()
/** 32 hex digits as a dashed UUID. */
export const dashedUid = (u: string) => { const h = plainUid(u); return /^[0-9a-f]{32}$/.test(h) ? `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}` : u }

function read(): Friend[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((f): f is Friend => !!f && typeof f.uid === 'string' && typeof f.name === 'string' && typeof f.added === 'number').map(f => ({ ...f, premium: f.premium !== false })) : []
  } catch { return [] }
}
function write(list: Friend[]) {
  try { localStorage.setItem(KEY, JSON.stringify(list)) } catch { /* storage unavailable */ }
  subs.forEach(f => f())
}

export type AddResult = { ok: true; friend: Friend } | { ok: false; error: string; needsName?: boolean }

/** Adds a friend by UID (or premium name). An offline player's UID is not known to Mojang, so their name is needed too (`nameHint`). */
export async function addFriend(query: string, nameHint: string, selfUid?: string): Promise<AddResult> {
  const q = query.trim()
  if (!q) return { ok: false, error: 'Paste their UID first.' }
  if (selfUid && plainUid(q) === plainUid(selfUid)) return { ok: false, error: 'That is your own UID.' }
  let found: { uuid: string; name: string; premium: boolean }
  try { found = await window.api.mc.lookup(q, nameHint) }
  catch (e) {
    const m = (e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
    return m.includes('needs-name') ? { ok: false, error: 'Mojang does not know this UID, so it is an offline player. Type their name too.', needsName: true } : { ok: false, error: m || 'Could not look that player up.' }
  }
  const uid = plainUid(found.uuid)
  if (selfUid && plainUid(selfUid) === uid) return { ok: false, error: 'That is your own UID.' }
  const list = read()
  if (list.some(f => plainUid(f.uid) === uid)) return { ok: false, error: `${found.name} is already your friend.` }
  if (list.length >= 100) return { ok: false, error: 'Your friends list is full (100).' }
  const friend: Friend = { uid, name: found.name, premium: found.premium, added: Date.now() }
  write([friend, ...list])
  return { ok: true, friend }
}

export function removeFriend(uid: string) { write(read().filter(f => f.uid !== uid)) }

export function useFriends(): Friend[] {
  const [list, setList] = useState<Friend[]>(read)
  useEffect(() => { const f = () => setList(read()); subs.add(f); return () => { subs.delete(f) } }, [])
  return list
}

const skins = new Map<string, string | null>()
/** The friend's real skin (premium players), or undefined while it loads or when there is none (the face then shows Steve). */
export function useFriendSkin(f: Friend): string | undefined {
  const [url, setUrl] = useState<string | null | undefined>(() => skins.get(f.uid))
  useEffect(() => {
    if (skins.has(f.uid)) { setUrl(skins.get(f.uid)); return }
    let live = true
    void window.api.skin({ type: f.premium ? 'msa' : 'offline', uuid: f.uid, name: f.name }).then(s => { skins.set(f.uid, s?.dataUrl ?? null); if (live) setUrl(s?.dataUrl ?? null) }).catch(() => undefined)
    return () => { live = false }
  }, [f.uid, f.premium, f.name])
  return url ?? undefined
}
