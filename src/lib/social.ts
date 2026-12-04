import { useEffect, useState, useSyncExternalStore } from 'react'
import { SUPABASE_KEY, SUPABASE_URL, accessToken, getPvUser, refreshSession, subscribePv } from './pvauth'
import { linkedAccount, subscribeIdentity } from './identity'

/** Friends, friend requests and chat between PvpRac players.
 *  The launcher talks straight to the project's database (Supabase) with the player's own sign-in; there is no server of our own. Row-level
 *  security (supabase/social.sql) makes sure nobody can read or send anything that is not theirs. The launcher asks for news every few
 *  seconds (faster while the Social page is open), so a message shows up on the other side within seconds. */

export interface Peer { userId: string; uid: string; name: string; premium: boolean; lastSeen: number }
export interface Req { id: number; peer: Peer; at: number }
export interface Friend extends Peer { reqId: number }
export interface Msg { id: number | string; from: string; to: string; body: string; at: number; pending?: boolean; failed?: boolean }
export type Status = 'signedout' | 'loading' | 'ready' | 'nosetup' | 'conflict' | 'unlinked' | 'offline'

export interface SocialState {
  status: Status; detail: string; me: Peer | null
  friends: Friend[]; incoming: Req[]; outgoing: Req[]
  msgs: Record<string, Msg[]>; seen: Record<string, number>
}
const EMPTY: SocialState = { status: 'signedout', detail: '', me: null, friends: [], incoming: [], outgoing: [], msgs: {}, seen: {} }
let state: SocialState = EMPTY
const subs = new Set<() => void>()
const set = (p: Partial<SocialState>) => { state = { ...state, ...p }; subs.forEach(f => f()) }

export const getSocial = () => state
export const useSocial = (): SocialState => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, getSocial)

export const ONLINE_MS = 150_000
export const isOnline = (p: Peer) => Date.now() - p.lastSeen < ONLINE_MS
export const MAX_LEN = 1000
const UID_RE = /^[0-9a-f]{32}$/
const NAME_RE = /^[A-Za-z0-9_]{3,16}$/
export const plain = (u: string) => u.replace(/-/g, '').toLowerCase()

// ---------- talking to the database
type Res = { status: number; body: unknown }
class SocialError extends Error { constructor(public kind: 'offline' | 'nosetup' | 'auth' | 'denied' | 'conflict' | 'other', msg: string) { super(msg) } }
const bodyMsg = (b: unknown) => { const o = b as { message?: string; code?: string } | null; return `${o?.code ?? ''} ${o?.message ?? ''}`.trim() }

async function call(method: string, path: string, body?: unknown, prefer = ''): Promise<unknown> {
  const run = async (): Promise<Res> => {
    const t = await accessToken(); if (!t) throw new SocialError('auth', 'Sign in to PvpRac first.')
    try { return await window.api.pvapi.rest(SUPABASE_URL, SUPABASE_KEY, t, method, path, body ?? null, prefer) }
    catch (e) { throw new SocialError('offline', (e as Error).message) }
  }
  let r = await run()
  if (r.status === 401) { if (await refreshSession()) r = await run() }
  if (r.status >= 200 && r.status < 300) return r.body
  const m = bodyMsg(r.body)
  if (r.status === 401) throw new SocialError('auth', 'Your PvpRac sign-in ran out. Sign in again.')
  if (r.status === 404 || /PGRST20[0-9]|42P01|schema cache|does not exist/i.test(m)) throw new SocialError('nosetup', m)
  if (r.status === 409 || /23505/.test(m)) throw new SocialError('conflict', m)
  if (r.status === 403 || /42501|row-level security/i.test(m)) throw new SocialError('denied', m)
  throw new SocialError('other', m || `Error ${r.status}`)
}

// ---------- reading the database into state
const toPeer = (r: Record<string, unknown>): Peer => ({ userId: String(r.user_id), uid: String(r.ign_uuid), name: String(r.ign_name), premium: r.premium !== false, lastSeen: Date.parse(String(r.last_seen)) || 0 })
const toMsg = (r: Record<string, unknown>): Msg => ({ id: Number(r.id), from: String(r.from_user), to: String(r.to_user), body: String(r.body), at: Date.parse(String(r.created_at)) || Date.now() })

let registered = ''
let lastBeat = 0
let lastId = 0
let loaded = false
let loadedFor = ''
let fast = false
let timer: ReturnType<typeof setTimeout> | undefined
let wake = 0
const seenKey = (me: string) => `pvprac-seen-v1:${me}`
const readSeen = (me: string): Record<string, number> => { try { const v = JSON.parse(localStorage.getItem(seenKey(me)) ?? '{}'); return v && typeof v === 'object' ? v : {} } catch { return {} } }

const byAt = (a: Msg, b: Msg) => (typeof a.id === 'number' && typeof b.id === 'number' ? a.id - b.id : a.at - b.at)

function merge(msgs: Record<string, Msg[]>, me: string, rows: Msg[]): Record<string, Msg[]> {
  const out = { ...msgs }
  for (const m of rows) {
    const peer = m.from === me ? m.to : m.from
    let list = out[peer] ?? []
    if (list.some(x => x.id === m.id)) continue
    // the real copy of a message we sent replaces its "sending…" placeholder
    if (m.from === me) { const i = list.findIndex(x => x.pending && x.body === m.body); if (i >= 0) list = list.filter((_, j) => j !== i) }
    out[peer] = [...list, m].sort(byAt)
  }
  return out
}

async function cycleOnce() {
  try {
    const pv = getPvUser()
    if (!pv) { registered = ''; loadedFor = ''; lastId = 0; loaded = false; if (state.status !== 'signedout') set({ ...EMPTY }); return }
    const acc = linkedAccount()
    if (!acc) { set({ status: 'unlinked', detail: 'Your PvpRac account is not linked to a Minecraft name yet.', me: null }); return }
    if (loadedFor !== pv.id) { loadedFor = pv.id; lastId = 0; loaded = false; registered = ''; state = { ...EMPTY, status: 'loading', seen: readSeen(pv.id) } }

    // my profile: the Minecraft name behind this account (also the "last seen" heartbeat)
    const sig = `${pv.id}|${acc.uuid}|${acc.name}`
    if (registered !== sig || Date.now() - lastBeat > 60_000) {
      try {
        await call('POST', '/rest/v1/profiles?on_conflict=user_id', { user_id: pv.id, ign_uuid: plain(acc.uuid), ign_name: acc.name, premium: acc.type === 'msa', last_seen: new Date().toISOString() }, 'resolution=merge-duplicates,return=minimal')
        registered = sig; lastBeat = Date.now()
      } catch (e) {
        const k = e instanceof SocialError ? e.kind : 'other'
        if (k === 'conflict') { set({ status: 'conflict', detail: `${acc.name} is already registered to another PvpRac account.`, me: null }); return }
        throw e
      }
    }
    const me: Peer = { userId: pv.id, uid: plain(acc.uuid), name: acc.name, premium: acc.type === 'msa', lastSeen: Date.now() }

    const reqs = (await call('GET', '/rest/v1/friend_requests?select=*&order=id.asc')) as Array<Record<string, unknown>>
    const ids = new Set<string>()
    for (const r of reqs) { ids.add(String(r.from_user)); ids.add(String(r.to_user)) }
    ids.delete(pv.id)
    const prof = new Map<string, Peer>()
    if (ids.size) for (const r of (await call('GET', `/rest/v1/profiles?select=*&user_id=in.(${[...ids].join(',')})`)) as Array<Record<string, unknown>>) prof.set(String(r.user_id), toPeer(r))
    const ghost = (id: string): Peer => ({ userId: id, uid: '', name: 'Unknown player', premium: false, lastSeen: 0 })
    const friends: Friend[] = [], incoming: Req[] = [], outgoing: Req[] = []
    for (const r of reqs) {
      const from = String(r.from_user), to = String(r.to_user), other = from === pv.id ? to : from, p = prof.get(other) ?? ghost(other)
      const at = Date.parse(String(r.created_at)) || 0, id = Number(r.id)
      if (r.status === 'accepted') friends.push({ ...p, reqId: id })
      else if (to === pv.id) incoming.push({ id, peer: p, at })
      else outgoing.push({ id, peer: p, at })
    }

    // messages: the latest ones the first time, then only what is new
    const fresh: Msg[] = []
    if (!loaded) {
      const rows = (await call('GET', '/rest/v1/messages?select=*&order=id.desc&limit=300')) as Array<Record<string, unknown>>
      fresh.push(...rows.map(toMsg).reverse())
      lastId = rows.length ? Math.max(...rows.map(r => Number(r.id))) : 0
      loaded = true
    } else {
      for (let n = 0; n < 5; n++) {
        const rows = (await call('GET', `/rest/v1/messages?select=*&id=gt.${lastId}&order=id.asc&limit=200`)) as Array<Record<string, unknown>>
        if (!rows.length) break
        fresh.push(...rows.map(toMsg)); lastId = Math.max(lastId, ...rows.map(r => Number(r.id)))
        if (rows.length < 200) break
      }
    }
    // merged into whatever is on screen now (a message may have been sent while this was loading)
    set({ status: 'ready', detail: '', me, friends, incoming, outgoing, msgs: merge(state.msgs, pv.id, fresh) })
  } catch (e) {
    const k = e instanceof SocialError ? e.kind : 'other'
    if (k === 'nosetup') set({ status: 'nosetup', detail: '' })
    else if (k === 'offline') set({ status: state.me ? 'ready' : 'offline', detail: 'Offline: trying again…' })
    else if (k !== 'auth') set({ status: state.me ? 'ready' : 'offline', detail: (e as Error).message })
  }
}

let inflight: Promise<void> | null = null
let again = false
/** One round of asking for news. A call that arrives while one is running makes it run once more, so callers always get fresh state. */
function cycle(): Promise<void> {
  if (inflight) { again = true; return inflight }
  inflight = (async () => { do { again = false; await cycleOnce() } while (again) })().finally(() => { inflight = null })
  return inflight
}

function schedule() {
  if (timer) clearTimeout(timer)
  const n = ++wake
  timer = setTimeout(async () => { await cycle(); if (n === wake) schedule() }, fast ? 3000 : 15000)
}
let running = 0, quickN = 0
/** Keeps the social state fresh while signed in. `quick` is true while the Social page is open (news every 3 s instead of 15 s). */
export function startSocial(quick: boolean): () => void {
  running++; if (quick) quickN++
  fast = quickN > 0; void cycle(); schedule()
  let done = false
  return () => {
    if (done) return; done = true
    running--; if (quick) quickN--
    fast = quickN > 0
    if (running === 0 && timer) { clearTimeout(timer); timer = undefined } else schedule()
  }
}
export const refreshNow = () => cycle()
subscribePv(() => { registered = ''; loadedFor = ''; void cycle() })
subscribeIdentity(() => { void cycle() })

// ---------- actions
export const unreadOf = (s: SocialState, peer: string) => (s.msgs[peer] ?? []).filter(m => m.from === peer && typeof m.id === 'number' && m.id > (s.seen[peer] ?? 0)).length
export const unreadTotal = (s: SocialState) => s.friends.reduce((n, f) => n + unreadOf(s, f.userId), 0)
export const badgeCount = (s: SocialState) => unreadTotal(s) + s.incoming.length

export function markSeen(peer: string) {
  const list = state.msgs[peer] ?? []
  const top = list.reduce((m, x) => (typeof x.id === 'number' && x.id > m ? x.id : m), 0)
  if (top <= (state.seen[peer] ?? 0) || !state.me) return
  const seen = { ...state.seen, [peer]: top }
  try { localStorage.setItem(seenKey(state.me.userId), JSON.stringify(seen)) } catch { /* storage unavailable */ }
  set({ seen })
}

let tmp = 0
/** Sends a message with an instant "sending…" copy; the real row replaces it, a failure leaves a Retry. */
export async function sendMessage(peer: string, text: string, retryId?: string | number): Promise<void> {
  const body = text.trim().slice(0, MAX_LEN); const me = state.me; if (!body || !me) return
  const id = retryId ?? `t${++tmp}`
  const mk = (p: Partial<Msg>): Msg => ({ id, from: me.userId, to: peer, body, at: Date.now(), ...p })
  const put = (m: Msg) => { const list = (state.msgs[peer] ?? []).filter(x => x.id !== id); set({ msgs: { ...state.msgs, [peer]: [...list, m].sort(byAt) } }) }
  put(mk({ pending: true }))
  try {
    const rows = (await call('POST', '/rest/v1/messages', { from_user: me.userId, to_user: peer, body }, 'return=representation')) as Array<Record<string, unknown>>
    const real = toMsg(rows[0])
    const list = (state.msgs[peer] ?? []).filter(x => x.id !== id && x.id !== real.id)
    lastId = Math.max(lastId, Number(real.id))
    set({ msgs: { ...state.msgs, [peer]: [...list, real].sort(byAt) } })
  } catch { put(mk({ failed: true })) }
}
export function discardMessage(peer: string, id: number | string) { set({ msgs: { ...state.msgs, [peer]: (state.msgs[peer] ?? []).filter(m => m.id !== id) } }) }

export type ReqResult = { ok: true; text: string } | { ok: false; error: string }
const fail = (error: string): ReqResult => ({ ok: false, error })

/** Sends a friend request to a UID (or an exact name). If they already asked you, this accepts their request instead. */
export async function sendRequest(input: string): Promise<ReqResult> {
  const me = state.me; if (!me || state.status !== 'ready') return fail('Social is not ready yet. Try again in a moment.')
  const q = input.trim()
  try {
    let rows: Peer[]
    if (UID_RE.test(plain(q))) rows = ((await call('GET', `/rest/v1/profiles?select=*&ign_uuid=eq.${plain(q)}`)) as Array<Record<string, unknown>>).map(toPeer)
    else if (NAME_RE.test(q.replace(/^@/, ''))) {
      const n = q.replace(/^@/, '')
      rows = ((await call('GET', `/rest/v1/profiles?select=*&ign_name=ilike.${encodeURIComponent(n.replace(/_/g, '\\_'))}&limit=5`)) as Array<Record<string, unknown>>).map(toPeer).filter(p => p.name.toLowerCase() === n.toLowerCase())
    } else return fail('Paste their UID (like 646017d0-1b07-4dce-bdc4-6fcc406e1d99).')
    if (rows.length === 0) return fail('Nobody on PvpRac has that UID yet. They need to sign in to PvpRac on that Minecraft name first.')
    if (rows.length > 1) return fail('More than one player has that name. Use their UID instead.')
    const t = rows[0]
    if (t.userId === me.userId) return fail('That is your own UID.')
    if (state.friends.some(f => f.userId === t.userId)) return fail(`${t.name} is already your friend.`)
    if (state.outgoing.some(r => r.peer.userId === t.userId)) return fail(`You already sent ${t.name} a request.`)
    const back = state.incoming.find(r => r.peer.userId === t.userId)
    if (back) { await accept(back.id); return { ok: true, text: `${t.name} had already asked you: you are friends now.` } }
    await call('POST', '/rest/v1/friend_requests', { from_user: me.userId, to_user: t.userId, status: 'pending' }, 'return=minimal')
    await cycle()
    return { ok: true, text: `Request sent to ${t.name}.` }
  } catch (e) {
    const k = e instanceof SocialError ? e.kind : 'other'
    return fail(k === 'conflict' ? 'A request between you two already exists.' : k === 'offline' ? 'Could not reach PvpRac. Check your connection and try again.' : k === 'nosetup' ? 'Social is not switched on yet.' : (e as Error).message || 'Something went wrong.')
  }
}
export async function accept(reqId: number): Promise<boolean> {
  try { await call('PATCH', `/rest/v1/friend_requests?id=eq.${reqId}`, { status: 'accepted' }, 'return=minimal'); await cycle(); return true } catch { return false }
}
/** Decline a request, cancel one you sent, or remove a friend: all delete the same row. */
export async function dropRequest(reqId: number): Promise<boolean> {
  try { await call('DELETE', `/rest/v1/friend_requests?id=eq.${reqId}`, null, 'return=minimal'); await cycle(); return true } catch { return false }
}

const skins = new Map<string, string | null>()
/** A player's real skin (premium players), or undefined while it loads or when there is none: the face then shows Steve. */
export function usePeerSkin(p: Peer | null): string | undefined {
  const key = p ? p.uid : ''
  const [url, setUrl] = useState<string | null | undefined>(() => skins.get(key))
  useEffect(() => {
    if (!p || !p.uid) { setUrl(undefined); return }
    if (skins.has(p.uid)) { setUrl(skins.get(p.uid)); return }
    let live = true
    void window.api.skin({ type: p.premium ? 'msa' : 'offline', uuid: p.uid, name: p.name }).then(s => { skins.set(p.uid, s?.dataUrl ?? null); if (live) setUrl(s?.dataUrl ?? null) }).catch(() => undefined)
    return () => { live = false }
  }, [p?.uid, p?.premium, p?.name]) // eslint-disable-line react-hooks/exhaustive-deps
  return url ?? undefined
}
