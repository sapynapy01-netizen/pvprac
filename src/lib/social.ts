import { useEffect, useState, useSyncExternalStore } from 'react'
import { getPvUser, subscribePv } from './pvauth'
import { linkedAccount, subscribeIdentity } from './identity'
import { toast } from './toast'
import { derivePair, fingerprint, inboxTopic, makeIdentity, open, randomId, seal, unb64, type Identity, type Pair } from './e2e'

/** Friends, friend requests and chat between PvpRac players, with NO database and no server of ours.
 *  - A friend request is dropped in the other player's "inbox" (a room named after their UID on a public relay) and carries your public key.
 *  - When they accept, both sides work out the same secret from the two keys. It names a private room and seals every message (see e2e.ts),
 *    so the relay only carries unreadable text. Friends, requests and chats are kept on this PC.
 *  - The launcher asks the relay for news every few seconds (faster while the Social page is open). */

export interface Peer { id: string; uid: string; name: string; premium: boolean }
export interface Friend extends Peer { topic: string }
export interface Req { id: string; peer: Peer; at: number }
export interface Msg { id: string; from: 'me' | 'them'; body: string; at: number; n: number; pending?: boolean; failed?: boolean }
export type Status = 'signedout' | 'unlinked' | 'loading' | 'ready'

export interface SocialState {
  status: Status; offline: boolean; error: string; me: Peer | null
  friends: Friend[]; incoming: Req[]; outgoing: Req[]
  msgs: Record<string, Msg[]>; seen: Record<string, number>
}
const EMPTY: SocialState = { status: 'signedout', offline: false, error: '', me: null, friends: [], incoming: [], outgoing: [], msgs: {}, seen: {} }
let state: SocialState = EMPTY
const subs = new Set<() => void>()
const emit = () => subs.forEach(f => f())
export const getSocial = () => state
export const useSocial = (): SocialState => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, getSocial)

export const MAX_LEN = 600
const UID_RE = /^[0-9a-f]{32}$/
const NAME_RE = /^[A-Za-z0-9_]{3,16}$/
export const plain = (u: string) => u.replace(/-/g, '').toLowerCase()

// ---------- what is kept on this PC
interface SavedFriend { id: string; pk: string; uid: string; name: string; premium: boolean }
interface SavedMsg { id: string; from: 'me' | 'them'; body: string; at: number; n: number }
interface Saved {
  v: 2; ident: Identity
  friends: Record<string, SavedFriend>
  incoming: Array<SavedFriend & { reqId: string; at: number }>
  outgoing: Array<{ reqId: string; uid: string; at: number }>
  msgs: Record<string, SavedMsg[]>
  seen: Record<string, number>; n: number; cursor: number; handled: string[]
}
interface Ctx { pvId: string; saved: Saved; pairs: Map<string, Pair>; inbox: string; uid: string; name: string; premium: boolean; fid: string }
let ctx: Ctx | null = null
const pending: Record<string, Msg[]> = {}
const key = (pvId: string) => `pvprac-social-v2:${pvId}`

function persist() { if (!ctx) return; try { localStorage.setItem(key(ctx.pvId), JSON.stringify(ctx.saved)) } catch { /* storage unavailable */ } }

async function load(pvId: string, uid: string, name: string, premium: boolean): Promise<Ctx> {
  let saved: Saved | null = null
  try { const v = JSON.parse(localStorage.getItem(key(pvId)) ?? 'null') as Saved | null; if (v && v.v === 2 && v.ident) saved = v } catch { /* start fresh */ }
  if (!saved) saved = { v: 2, ident: await makeIdentity(), friends: {}, incoming: [], outgoing: [], msgs: {}, seen: {}, n: 0, cursor: 0, handled: [] }
  const pairs = new Map<string, Pair>()
  for (const f of Object.values(saved.friends)) pairs.set(f.id, await derivePair(saved.ident, f.pk))
  return { pvId, saved, pairs, inbox: await inboxTopic(uid), uid, name, premium, fid: await fingerprint(saved.ident.pub) }
}

const peerOf = (f: SavedFriend): Peer => ({ id: f.id, uid: f.uid, name: f.name, premium: f.premium })
const byAt = (a: Msg, b: Msg) => a.at - b.at || a.n - b.n

function publish(extra: Partial<SocialState> = {}) {
  if (!ctx) return
  const s = ctx.saved
  const msgs: Record<string, Msg[]> = {}
  for (const id of Object.keys(s.friends)) msgs[id] = [...(s.msgs[id] ?? []), ...(pending[id] ?? [])].sort(byAt)
  state = {
    ...state, ...extra, status: 'ready', error: extra.error ?? state.error,
    me: { id: ctx.fid, uid: ctx.uid, name: ctx.name, premium: ctx.premium },
    friends: Object.values(s.friends).map(f => ({ ...peerOf(f), topic: ctx!.pairs.get(f.id)?.topic ?? '' })),
    incoming: s.incoming.map(r => ({ id: r.reqId, peer: peerOf(r), at: r.at })),
    outgoing: s.outgoing.map(r => ({ id: r.reqId, peer: { id: '', uid: r.uid, name: '', premium: false }, at: r.at })),
    msgs, seen: s.seen
  }
  emit()
}

// ---------- the relay
class RelayError extends Error { constructor(public kind: 'offline' | 'limit' | 'other', msg: string) { super(msg) } }
async function post(topic: string, body: string) {
  let r: { status: number }
  try { r = await window.api.relay.post(topic, body) } catch (e) { throw new RelayError('offline', (e as Error).message) }
  if (r.status === 429) throw new RelayError('limit', 'The free chat relay is busy or its daily limit is used up. Try again in a while.')
  if (r.status < 200 || r.status >= 300) throw new RelayError('other', `The chat relay refused the message (${r.status}).`)
}
const sendTo = (uid: string, payload: unknown) => inboxTopic(uid).then(t => post(t, JSON.stringify(payload)))

// ---------- what arrives
const okPeer = (o: Record<string, unknown>): SavedFriend | null => {
  const pk = String(o.pk ?? ''), uid = String(o.uid ?? ''), name = String(o.name ?? '')
  try { if (unb64(pk).length !== 65) return null } catch { return null }
  if (!UID_RE.test(uid) || !NAME_RE.test(name)) return null
  return { id: '', pk, uid, name, premium: o.premium === true }
}

async function becomeFriends(p: SavedFriend) {
  if (!ctx) return
  const id = await fingerprint(p.pk)
  if (!ctx || id === ctx.fid) return
  const pair = await derivePair(ctx.saved.ident, p.pk)
  if (!ctx) return
  const had = !!ctx.saved.friends[id]
  ctx.saved.friends[id] = { ...p, id }
  ctx.pairs.set(id, pair)
  ctx.saved.msgs[id] ??= []
  ctx.saved.incoming = ctx.saved.incoming.filter(r => r.uid !== p.uid && r.pk !== p.pk)
  ctx.saved.outgoing = ctx.saved.outgoing.filter(r => r.uid !== p.uid)
  if (!had) pollFriendRoom(pair.topic)
}

async function handleInbox(raw: string) {
  if (!ctx) return
  let m: Record<string, unknown>
  try { m = JSON.parse(raw) as Record<string, unknown> } catch { return }
  if (!m || typeof m !== 'object') return
  const t = m.t
  if (t === 'req') {
    const p = okPeer(m), reqId = String(m.id ?? '')
    if (!p || !reqId || reqId.length > 40 || p.pk === ctx.saved.ident.pub || p.uid === ctx.uid) return
    p.id = await fingerprint(p.pk)
    if (!ctx || ctx.saved.friends[p.id]) return
    if (ctx.saved.outgoing.some(o => o.uid === p.uid)) {   // you asked each other: that is a yes
      await becomeFriends(p); if (!ctx) return
      void sendTo(p.uid, { v: 1, t: 'acc', re: reqId, pk: ctx.saved.ident.pub, uid: ctx.uid, name: ctx.name, premium: ctx.premium }).catch(() => undefined)
      toast(`You and ${p.name} are friends now`); return
    }
    const i = ctx.saved.incoming.findIndex(r => r.reqId === reqId || r.pk === p.pk)
    if (i >= 0) { ctx.saved.incoming[i] = { ...ctx.saved.incoming[i], ...p, reqId: ctx.saved.incoming[i].reqId }; return }
    ctx.saved.incoming.push({ ...p, reqId, at: Date.now() })
    toast(`${p.name} sent you a friend request`)
  } else if (t === 'acc') {
    const p = okPeer(m); if (!p) return
    const o = ctx.saved.outgoing.find(x => x.reqId === m.re || x.uid === p.uid); if (!o) return
    await becomeFriends(p)
    toast(`${p.name} accepted your friend request`)
  } else if (t === 'dec') {
    ctx.saved.outgoing = ctx.saved.outgoing.filter(o => o.reqId !== m.id)
  } else if (t === 'can') {
    ctx.saved.incoming = ctx.saved.incoming.filter(r => r.reqId !== m.id)
  }
}

async function handleRoom(fid: string, raw: string) {
  if (!ctx) return
  const pair = ctx.pairs.get(fid), f = ctx.saved.friends[fid]; if (!pair || !f) return
  const env = await open(pair.key, raw) as Record<string, unknown> | null
  if (!ctx || !env || typeof env !== 'object' || env.k === ctx.fid) return   // unreadable, or our own copy
  if (env.t === 'bye') {
    delete ctx.saved.friends[fid]; ctx.pairs.delete(fid); delete ctx.saved.msgs[fid]; delete ctx.saved.seen[fid]; delete pending[fid]
    toast(`${f.name} removed you from their friends`); return
  }
  if (env.t !== 'msg') return
  const id = String(env.id ?? ''), body = String(env.body ?? '').slice(0, MAX_LEN), at = Number(env.at)
  if (!id || id.length > 40 || !body) return
  const list = ctx.saved.msgs[fid] ??= []
  if (list.some(x => x.id === id)) return
  const from = env.from as Record<string, unknown> | undefined
  if (from) { const p = okPeer({ ...from, pk: f.pk }); if (p) { f.name = p.name; f.premium = p.premium; f.uid = p.uid } }
  list.push({ id, from: 'them', body, at: Number.isFinite(at) ? at : Date.now(), n: ++ctx.saved.n })
  if (list.length > 400) ctx.saved.msgs[fid] = list.slice(-400)
}

let backoffUntil = 0
async function fetchEvents(topics: string[], since: string) {
  const out: Array<{ id: string; time: number; topic: string; message: string }> = []
  for (let i = 0; i < topics.length; i += 30) {
    let r
    try { r = await window.api.relay.poll(topics.slice(i, i + 30), since) } catch (e) { throw new RelayError('offline', (e as Error).message) }
    if (r.status === 429) { backoffUntil = Date.now() + 60_000; throw new RelayError('limit', 'The free chat relay is busy. Trying again in a minute.') }
    if (r.status !== 200) throw new RelayError('other', `The chat relay answered ${r.status}.`)
    out.push(...r.events)
  }
  return out
}
function pollFriendRoom(topic: string) {   // a room just opened: ask for anything already in it
  void fetchEvents([topic], '12h').then(ev => ingest(ev)).catch(() => undefined)
}

async function ingest(events: Array<{ id: string; time: number; topic: string; message: string }>) {
  if (!ctx) return
  const seen = new Set(ctx.saved.handled)
  const rooms = new Map<string, string>()
  const mine = ctx.inbox
  for (const e of events.sort((a, b) => a.time - b.time)) {
    if (!ctx || seen.has(e.id)) continue
    seen.add(e.id); ctx.saved.handled.push(e.id)
    if (e.time > ctx.saved.cursor) ctx.saved.cursor = e.time
    rooms.clear(); for (const [id, p] of ctx.pairs) rooms.set(p.topic, id)
    try {
      if (e.topic === mine) await handleInbox(e.message)
      else { const fid = rooms.get(e.topic); if (fid) await handleRoom(fid, e.message) }
    } catch { /* one bad message must not stop the rest */ }
  }
  if (ctx && ctx.saved.handled.length > 800) ctx.saved.handled = ctx.saved.handled.slice(-500)
  persist(); publish()
}

// ---------- the polling loop
async function cycleOnce() {
  const pv = getPvUser()
  if (!pv) { ctx = null; if (state.status !== 'signedout') { state = { ...EMPTY }; emit() } return }
  const acc = linkedAccount()
  if (!acc) { ctx = null; state = { ...EMPTY, status: 'unlinked' }; emit(); return }
  const uid = plain(acc.uuid), premium = acc.type === 'msa'
  try {
    if (!ctx || ctx.pvId !== pv.id) { state = { ...EMPTY, status: 'loading' }; emit(); ctx = await load(pv.id, uid, acc.name, premium) }
    else if (ctx.uid !== uid || ctx.name !== acc.name || ctx.premium !== premium) { ctx.inbox = await inboxTopic(uid); ctx.uid = uid; ctx.name = acc.name; ctx.premium = premium }
  } catch (e) { state = { ...EMPTY, status: 'unlinked', error: (e as Error).message }; emit(); return }
  publish()
  if (Date.now() < backoffUntil) return
  const c = ctx
  try {
    const since = c.saved.cursor ? String(Math.max(1, c.saved.cursor - 5)) : '12h'
    const events = await fetchEvents([c.inbox, ...[...c.pairs.values()].map(p => p.topic)], since)
    if (ctx !== c) return
    await ingest(events)
    if (state.offline || state.error) publish({ offline: false, error: '' })
  } catch (e) {
    publish({ offline: (e as RelayError).kind === 'offline', error: (e as RelayError).kind === 'offline' ? 'Offline: trying again…' : (e as Error).message })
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

let timer: ReturnType<typeof setTimeout> | undefined
let wake = 0, running = 0, quickN = 0
function schedule() {
  if (timer) clearTimeout(timer)
  const n = ++wake
  timer = setTimeout(async () => { await cycle(); if (n === wake && running > 0) schedule() }, quickN > 0 ? 5000 : 20000)
}
/** Keeps friends and messages arriving while signed in. `quick` is true while the Social page is open. */
export function startSocial(quick: boolean): () => void {
  running++; if (quick) quickN++
  void cycle(); schedule()
  let done = false
  return () => {
    if (done) return; done = true
    running--; if (quick) quickN--
    if (running === 0) { if (timer) clearTimeout(timer); timer = undefined } else schedule()
  }
}
subscribePv(() => { ctx = null; void cycle() })
subscribeIdentity(() => { void cycle() })

// ---------- actions
export const unreadOf = (s: SocialState, id: string) => (s.msgs[id] ?? []).filter(m => m.from === 'them' && m.n > (s.seen[id] ?? 0)).length
export const unreadTotal = (s: SocialState) => s.friends.reduce((n, f) => n + unreadOf(s, f.id), 0)
export const badgeCount = (s: SocialState) => unreadTotal(s) + s.incoming.length

export function markSeen(id: string) {
  if (!ctx) return
  const top = (ctx.saved.msgs[id] ?? []).reduce((m, x) => Math.max(m, x.n), 0)
  if (top <= (ctx.saved.seen[id] ?? 0)) return
  ctx.saved.seen[id] = top; persist(); publish()
}

const errText = (e: unknown) => e instanceof RelayError ? (e.kind === 'offline' ? 'Could not reach the chat relay. Check your connection and try again.' : e.message) : (e as Error).message || 'Something went wrong.'

/** Sends a message with an instant "sending…" copy; the real one replaces it, a failure leaves Retry. */
export async function sendMessage(fid: string, text: string, retryId?: string): Promise<void> {
  const c = ctx; const pair = c?.pairs.get(fid)
  const body = text.trim().slice(0, MAX_LEN); if (!c || !pair || !body) return
  const id = retryId ?? randomId(), at = Date.now()
  const set = (m: Msg) => { pending[fid] = [...(pending[fid] ?? []).filter(x => x.id !== id), m]; publish() }
  set({ id, from: 'me', body, at, n: 0, pending: true })
  try {
    await post(pair.topic, await seal(pair.key, { t: 'msg', id, at, k: c.fid, from: { uid: c.uid, name: c.name, premium: c.premium }, body }))
    pending[fid] = (pending[fid] ?? []).filter(x => x.id !== id)
    if (ctx === c && c.saved.friends[fid]) { (c.saved.msgs[fid] ??= []).push({ id, from: 'me', body, at, n: ++c.saved.n }); c.saved.seen[fid] = Math.max(c.saved.seen[fid] ?? 0, c.saved.n); persist() }
    publish({ offline: false, error: '' })
  } catch (e) { set({ id, from: 'me', body, at, n: 0, failed: true }); publish({ error: errText(e) }) }
}
export function discardMessage(fid: string, id: string) { pending[fid] = (pending[fid] ?? []).filter(m => m.id !== id); publish() }

export type Result = { ok: true; text: string } | { ok: false; error: string }
const fail = (error: string): Result => ({ ok: false, error })

/** Sends a friend request to a UID. If they already asked you, this accepts their request instead. */
export async function sendRequest(input: string): Promise<Result> {
  const c = ctx; if (!c || state.status !== 'ready') return fail('Social is not ready yet. Try again in a moment.')
  const uid = plain(input.trim())
  if (!UID_RE.test(uid)) return fail('Paste their UID (like 646017d0-1b07-4dce-bdc4-6fcc406e1d99).')
  if (uid === c.uid) return fail('That is your own UID.')
  const friend = Object.values(c.saved.friends).find(f => f.uid === uid)
  if (friend) return fail(`${friend.name} is already your friend.`)
  const back = c.saved.incoming.find(r => r.uid === uid)
  if (back) return (await accept(back.reqId)) ? { ok: true, text: `${back.name} had already asked you: you are friends now.` } : fail('Could not reach the chat relay. Try again.')
  const old = c.saved.outgoing.find(o => o.uid === uid)
  const reqId = old?.reqId ?? randomId()
  try {
    await sendTo(uid, { v: 1, t: 'req', id: reqId, pk: c.saved.ident.pub, uid: c.uid, name: c.name, premium: c.premium })
  } catch (e) { return fail(errText(e)) }
  if (!old) c.saved.outgoing.push({ reqId, uid, at: Date.now() })
  persist(); publish()
  return { ok: true, text: old ? 'Request sent again.' : 'Request sent. They will see it as soon as they open PvpRac.' }
}
export async function resendRequest(reqId: string): Promise<boolean> {
  const c = ctx; const o = c?.saved.outgoing.find(x => x.reqId === reqId); if (!c || !o) return false
  try { await sendTo(o.uid, { v: 1, t: 'req', id: reqId, pk: c.saved.ident.pub, uid: c.uid, name: c.name, premium: c.premium }); return true } catch { return false }
}
export async function accept(reqId: string): Promise<boolean> {
  const c = ctx; const r = c?.saved.incoming.find(x => x.reqId === reqId); if (!c || !r) return false
  try { await sendTo(r.uid, { v: 1, t: 'acc', re: reqId, pk: c.saved.ident.pub, uid: c.uid, name: c.name, premium: c.premium }) } catch { return false }
  await becomeFriends(r)
  persist(); publish(); return true
}
/** Decline a request you received. */
export async function decline(reqId: string): Promise<boolean> {
  const c = ctx; const r = c?.saved.incoming.find(x => x.reqId === reqId); if (!c || !r) return false
  void sendTo(r.uid, { v: 1, t: 'dec', id: reqId }).catch(() => undefined)
  c.saved.incoming = c.saved.incoming.filter(x => x.reqId !== reqId); persist(); publish(); return true
}
/** Cancel a request you sent. */
export async function cancelRequest(reqId: string): Promise<boolean> {
  const c = ctx; const o = c?.saved.outgoing.find(x => x.reqId === reqId); if (!c || !o) return false
  void sendTo(o.uid, { v: 1, t: 'can', id: reqId }).catch(() => undefined)
  c.saved.outgoing = c.saved.outgoing.filter(x => x.reqId !== reqId); persist(); publish(); return true
}
export async function removeFriend(fid: string): Promise<boolean> {
  const c = ctx; const pair = c?.pairs.get(fid); if (!c || !pair || !c.saved.friends[fid]) return false
  try { await post(pair.topic, await seal(pair.key, { t: 'bye', k: c.fid })) } catch { /* they will still be removed here */ }
  delete c.saved.friends[fid]; c.pairs.delete(fid); delete c.saved.msgs[fid]; delete c.saved.seen[fid]; delete pending[fid]
  persist(); publish(); return true
}

const skins = new Map<string, string | null>()
/** A player's real skin (premium players), or undefined while it loads or when there is none: the face then shows Steve. */
export function usePeerSkin(p: Peer | null): string | undefined {
  const uid = p?.uid ?? ''
  const [url, setUrl] = useState<string | null | undefined>(() => skins.get(uid))
  useEffect(() => {
    if (!p || !p.uid || !p.name) { setUrl(undefined); return }
    if (skins.has(p.uid)) { setUrl(skins.get(p.uid)); return }
    let live = true
    void window.api.skin({ type: p.premium ? 'msa' : 'offline', uuid: p.uid, name: p.name }).then(s => { skins.set(p.uid, s?.dataUrl ?? null); if (live) setUrl(s?.dataUrl ?? null) }).catch(() => undefined)
    return () => { live = false }
  }, [p?.uid, p?.premium, p?.name]) // eslint-disable-line react-hooks/exhaustive-deps
  return url ?? undefined
}
