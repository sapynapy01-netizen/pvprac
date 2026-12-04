import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Check, Copy, Download, FileText, LogOut, MessageCircle, Mic, Paperclip, Plus, Search, Send, Smile, Trash2, UserPlus, Users, X, Inbox, RotateCw, WifiOff, Lock } from 'lucide-react'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { Btn, Modal } from '../components/N'
import { EMOJI } from '../lib/emoji'
import { fileUrl, type FileRef } from '../lib/blobs'
import { Head } from '../components/Head'
import { toast } from '../lib/toast'
import { copyText } from '../lib/clip'
import { MAX_FILE, MAX_LEN, accept, addToGroup, cancelRequest, createGroup, decline, discardMessage, leaveGroup, markSeen, removeFriend, resendRequest, sendMessage, sendRequest, startSocial, unreadOf, usePeerSkin, useSocial, type Attach, type Friend, type Group, type Msg, type Peer, type Req } from '../lib/social'

type Tab = 'chats' | 'friends' | 'requests'
const fmtUid = (u: string) => (u.length === 32 ? `${u.slice(0, 8)}-${u.slice(8, 12)}-${u.slice(12, 16)}-${u.slice(16, 20)}-${u.slice(20)}` : u)
const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
const dayName = (t: number) => { const d = new Date(t), n = new Date(); const same = (a: Date, b: Date) => a.toDateString() === b.toDateString(); const y = new Date(n.getTime() - 864e5); return same(d, n) ? 'Today' : same(d, y) ? 'Yesterday' : d.toLocaleDateString([], { day: 'numeric', month: 'long', year: d.getFullYear() === n.getFullYear() ? undefined : 'numeric' }) }
const ago = (t: number) => { const m = Math.floor((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : `${Math.floor(m / 1440)} d ago` }
const label = (p: Peer) => p.name || `UID ${p.uid.slice(0, 8)}…`

/** A player's face (their real skin when they are premium, Steve otherwise). */
function Face({ p, size = 44 }: { p: Peer; size?: number }) {
  const skin = usePeerSkin(p)
  return <span className="sp-av" style={{ width: size, height: size }}><Head skinUrl={skin} size={size} /></span>
}

/** A group has no face of its own: a round badge with its first letter. */
function GroupFace({ g, size = 44 }: { g: Group; size?: number }) {
  return <span className="sp-av sp-gface" style={{ width: size, height: size, fontSize: size * 0.42 }} aria-hidden="true">{g.name.slice(0, 1).toUpperCase() || <Users size={size * 0.5} />}</span>
}
const bytesLabel = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)

function Empty({ icon, title, text, children }: { icon: React.ReactNode; title: string; text: string; children?: React.ReactNode }) {
  return <div className="sp-empty"><span aria-hidden="true">{icon}</span><b>{title}</b><small>{text}</small>{children}</div>
}

/** Social: chats, friends and friend requests between PvpRac players. No database: see lib/social.ts. */
export function Social({ onAccounts }: { onAccounts: () => void }) {
  const s = useSocial()
  const [tab, setTab] = useState<Tab>('chats')
  const [open, setOpen] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [uid, setUid] = useState('')
  const [adding, setAdding] = useState(false)
  const [addMsg, setAddMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [removing, setRemoving] = useState<Friend | null>(null)
  const [removeBusy, setRemoveBusy] = useState(false)
  const [busyReq, setBusyReq] = useState<Record<string, boolean>>({})
  const [newGroup, setNewGroup] = useState(false)
  const [addTo, setAddTo] = useState<Group | null>(null)
  const [leaving, setLeaving] = useState<Group | null>(null)

  useEffect(() => startSocial(true), [])
  const ready = s.status === 'ready'
  const lastAt = (id: string) => { const l = s.msgs[id]; return l && l.length ? l[l.length - 1].at : 0 }
  const friends = useMemo(() => [...s.friends].sort((a, b) => lastAt(b.id) - lastAt(a.id) || a.name.localeCompare(b.name)), [s.friends, s.msgs]) // eslint-disable-line react-hooks/exhaustive-deps
  const match = (p: Peer) => !q.trim() || p.name.toLowerCase().includes(q.trim().toLowerCase()) || p.uid.includes(q.trim().toLowerCase().replace(/-/g, ''))
  type Chat = { chat: string; name: string; peer?: Friend; group?: Group }
  const chats: Chat[] = [
    ...s.groups.filter(g => !q.trim() || g.name.toLowerCase().includes(q.trim().toLowerCase())).map(g => ({ chat: g.chat, name: g.name, group: g })),
    ...friends.filter(f => (s.msgs[f.id]?.length ?? 0) > 0 && match(f)).map(f => ({ chat: f.id, name: f.name, peer: f }))
  ].sort((a, b) => lastAt(b.chat) - lastAt(a.chat))
  const list = friends.filter(match)
  const peer = open ? s.friends.find(f => f.id === open) ?? null : null
  const group = open ? s.groups.find(g => g.chat === open) ?? null : null
  useEffect(() => { if (open && !peer && !group && ready) setOpen(null) }, [open, peer, group, ready])

  const submit = async () => {
    if (adding || !uid.trim()) return
    setAdding(true); setAddMsg(null)
    const r = await sendRequest(uid)
    setAdding(false)
    if (r.ok) { setAddMsg({ ok: true, text: r.text }); setUid('') } else setAddMsg({ ok: false, text: r.error })
  }
  const copyUid = async () => { if (s.me) toast(await copyText(fmtUid(s.me.uid)) ? 'UID copied' : 'Could not copy the UID') }
  const doRemove = async () => {
    if (!removing) return
    setRemoveBusy(true)
    const ok = await removeFriend(removing.id)
    setRemoveBusy(false)
    if (ok) { if (open === removing.id) setOpen(null); toast(`${removing.name} removed from your friends`) } else toast('Could not remove them. Try again.')
    setRemoving(null)
  }
  const act = async (id: string, fn: (id: string) => Promise<boolean>, done: string) => {
    setBusyReq(m => ({ ...m, [id]: true }))
    const ok = await fn(id)
    setBusyReq(m => { const n = { ...m }; delete n[id]; return n })
    toast(ok ? done : 'That did not work. Try again.')
  }

  const head = <div className="sp-head"><h1 className="wtitle">Social</h1><p>Chat with your friends and manage friend requests.</p></div>

  if (s.status === 'unlinked') return (
    <div className="page sp">{head}
      <Empty icon={<Users size={26} />} title="Add a Minecraft account first" text="Friends and chat belong to the Minecraft account you play with, online or offline. Add one on the Accounts page."><button type="button" className="nb sp-pill primary" onClick={onAccounts}>Open Accounts</button></Empty>
    </div>)
  if (!ready) return (
    <div className="page sp">{head}
      <Empty icon={<RotateCw size={26} />} title="Loading…" text="Getting your friends and messages ready." />
    </div>)

  return (
    <div className="page sp">{head}
      {(s.offline || s.error) && <div className={`sp-note${s.offline ? ' off' : ''}`} role="status">{s.offline ? <WifiOff size={16} aria-hidden="true" /> : <Inbox size={16} aria-hidden="true" />}<span>{s.error || 'Offline: trying again…'}</span></div>}
      <div className="sp-grid">
        <aside className="sp-side" aria-label="Friends and chats">
          {s.me && (
            <div className="sp-me">
              <Face p={s.me} size={40} />
              <span className="sp-who"><b>{s.me.name}</b><small>Your UID</small><code>{fmtUid(s.me.uid)}</code></span>
              <button type="button" className="nb sp-ib" aria-label="Copy your UID" title="Copy your UID" onClick={() => void copyUid()}><Copy size={16} /></button>
            </div>)}
          <div className="sp-tabs" role="tablist">
            {([['chats', 'Chats', MessageCircle, 0], ['friends', 'Friends', Users, s.friends.length], ['requests', 'Requests', Inbox, s.incoming.length]] as const).map(([id, name, Ico, n]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>
                <Ico size={16} aria-hidden="true" /><span>{name}</span>{n > 0 && <i>{n}</i>}
              </button>))}
          </div>

          {tab !== 'requests' && (
            <label className="sp-search"><Search size={16} aria-hidden="true" /><input aria-label="Search friends" placeholder="Search friends" value={q} onChange={e => setQ(e.target.value)} /></label>)}

          {tab === 'friends' && (
            <div className="sp-add">
              <div className="sp-addrow">
                <input aria-label="Friend's UID" placeholder="Add a friend by UID" spellCheck={false} value={uid} onChange={e => { setUid(e.target.value); setAddMsg(null) }} onKeyDown={e => e.key === 'Enter' && void submit()} />
                <button type="button" className="nb sp-pill primary" disabled={adding || !uid.trim()} onClick={() => void submit()}><UserPlus size={16} aria-hidden="true" /> {adding ? 'Sending…' : 'Add'}</button>
              </div>
              {addMsg && <small className={`sp-msg${addMsg.ok ? ' ok' : ''}`} role={addMsg.ok ? 'status' : 'alert'}>{addMsg.text}</small>}
            </div>)}

          <div className="sp-list">
            {tab === 'chats' && (
              <>
                <button type="button" className="nb sp-pill sp-newgroup" disabled={s.friends.length === 0} title={s.friends.length ? 'Start a group chat' : 'Add a friend first'} onClick={() => setNewGroup(true)}><Plus size={16} aria-hidden="true" /> New group</button>
                {chats.length === 0
                  ? <Empty icon={<MessageCircle size={24} />} title="No chats yet" text={s.friends.length ? 'Open a friend and say hi, or start a group.' : 'Add a friend first, then you can chat.'}><button type="button" className="nb sp-pill" onClick={() => setTab('friends')}>{s.friends.length ? 'Open Friends' : 'Add a friend'}</button></Empty>
                  : chats.map(c => {
                    const l = s.msgs[c.chat] ?? []; const last = l[l.length - 1]; const un = unreadOf(s, c.chat)
                    const preview = !last ? 'No messages yet' : `${last.from === 'me' ? 'You: ' : c.group && last.by ? `${last.by}: ` : ''}${last.body || (last.file ? (last.file.mime.startsWith('audio/') ? '🎤 Voice message' : last.file.mime.startsWith('image/') ? '🖼️ Photo' : `📎 ${last.file.name}`) : '')}`
                    return (
                      <button key={c.chat} type="button" className={`sp-row${open === c.chat ? ' on' : ''}`} aria-label={c.group ? `Group ${c.name}` : `Chat with ${c.name}`} onClick={() => setOpen(c.chat)}>
                        {c.group ? <GroupFace g={c.group} /> : <Face p={c.peer!} />}
                        <span className="sp-who"><b>{c.name}</b><small>{preview}</small></span>
                        <span className="sp-meta">{last && <small>{clock(last.at)}</small>}{un > 0 && <i className="sp-badge">{un}</i>}</span>
                      </button>)
                  })}
              </>)}

            {tab === 'friends' && (list.length === 0
              ? <Empty icon={<Users size={24} />} title={s.friends.length ? 'No match' : 'No friends yet'} text={s.friends.length ? 'Nobody matches your search.' : 'Paste a friend’s UID above to send them a request. Your own UID is at the top.'} />
              : list.map(f => (
                <div key={f.id} className={`sp-row${open === f.id ? ' on' : ''}`}>
                  <button type="button" className="sp-open" aria-label={`Chat with ${f.name}`} onClick={() => { setOpen(f.id); setTab('chats') }}>
                    <Face p={f} />
                    <span className="sp-who"><b>{f.name}</b><small>{f.premium ? 'Premium' : 'Offline name'}</small></span>
                  </button>
                  <button type="button" className="nb sp-ib" aria-label={`Message ${f.name}`} title="Message" onClick={() => { setOpen(f.id); setTab('chats') }}><MessageCircle size={16} /></button>
                  <button type="button" className="nb sp-ib sp-del" aria-label={`Remove ${f.name}`} title="Remove friend" onClick={() => setRemoving(f)}><Trash2 size={16} /></button>
                </div>)))}

            {tab === 'requests' && (
              <>
                <h3 className="sp-sec">Received <i>{s.incoming.length}</i></h3>
                {s.incoming.length === 0
                  ? <p className="sp-none">No requests right now. When a player adds your UID, they show up here.</p>
                  : s.incoming.map((r: Req) => (
                    <div key={r.id} className="sp-row req">
                      <Face p={r.peer} />
                      <span className="sp-who"><b>{r.peer.name}</b><small>Wants to be your friend · {ago(r.at)}</small></span>
                      <button type="button" className="nb sp-ib yes" aria-label={`Accept ${r.peer.name}`} title="Accept" disabled={!!busyReq[r.id]} onClick={() => void act(r.id, accept, `You and ${r.peer.name} are friends now`)}><Check size={17} strokeWidth={2.6} /></button>
                      <button type="button" className="nb sp-ib no" aria-label={`Decline ${r.peer.name}`} title="Decline" disabled={!!busyReq[r.id]} onClick={() => void act(r.id, decline, 'Request declined')}><X size={17} strokeWidth={2.6} /></button>
                    </div>))}
                <h3 className="sp-sec">Sent <i>{s.outgoing.length}</i></h3>
                {s.outgoing.length === 0
                  ? <p className="sp-none">You have no waiting requests. Add a friend on the Friends tab.</p>
                  : s.outgoing.map((r: Req) => (
                    <div key={r.id} className="sp-row req">
                      <Face p={r.peer} />
                      <span className="sp-who"><b>{label(r.peer)}</b><small>Waiting for them · {ago(r.at)}</small></span>
                      <button type="button" className="nb sp-pill sm" disabled={!!busyReq[r.id]} onClick={() => void act(r.id, resendRequest, 'Request sent again')}>Resend</button>
                      <button type="button" className="nb sp-pill sm" disabled={!!busyReq[r.id]} onClick={() => void act(r.id, cancelRequest, 'Request cancelled')}>Cancel</button>
                    </div>))}
              </>)}
          </div>
        </aside>

        <section className="sp-chat" aria-label="Conversation">
          {peer
            ? <Conversation key={peer.id} chat={peer.id} title={peer.name} sub={peer.premium ? 'Premium' : 'Offline name'} face={<Face p={peer} size={40} />} msgs={s.msgs[peer.id] ?? []}
                actions={<button type="button" className="nb sp-ib sp-del" aria-label={`Remove ${peer.name}`} title="Remove friend" onClick={() => setRemoving(peer)}><Trash2 size={16} /></button>} />
            : group
              ? <Conversation key={group.chat} chat={group.chat} title={group.name} sub={group.members.map(m => m.name).join(', ')} face={<GroupFace g={group} size={40} />} msgs={s.msgs[group.chat] ?? []} group
                  actions={<><button type="button" className="nb sp-ib" aria-label="Add people" title="Add people" onClick={() => setAddTo(group)}><UserPlus size={16} /></button><button type="button" className="nb sp-ib sp-del" aria-label={`Leave ${group.name}`} title="Leave group" onClick={() => setLeaving(group)}><LogOut size={16} /></button></>} />
              : <Empty icon={<MessageCircle size={28} />} title="Pick a chat" text={s.friends.length ? 'Open a friend or a group to read and write messages.' : 'Add a friend by UID, and once they accept you can chat.'} />}
        </section>
      </div>
      <small className="sp-foot"><Lock size={12} aria-hidden="true" /> Messages are encrypted between you and your friend, and saved on this PC only.</small>

      {newGroup && <GroupPicker title="New group" cta="Create group" named friends={s.friends} onClose={() => setNewGroup(false)} onDone={async (name, ids) => { const r = await createGroup(name, ids); toast(r.ok ? r.text : r.error); if (r.ok) { setNewGroup(false); setTab('chats') } }} />}
      {addTo && <GroupPicker title={`Add people to ${addTo.name}`} cta="Add" friends={s.friends.filter(f => !addTo.members.some(m => m.uid === f.uid))} onClose={() => setAddTo(null)} onDone={async (_n, ids) => { const ok = await addToGroup(addTo.id, ids); toast(ok ? 'People added' : 'Could not add them. Try again.'); if (ok) setAddTo(null) }} />}
      {leaving && (
        <ConfirmDialog title="Are you sure you want to leave this group?" icon={<LogOut size={26} />} confirmLabel="Yes, leave" cancelLabel="No, stay"
          onCancel={() => setLeaving(null)} onConfirm={async () => { const g = leaving; setLeaving(null); if (await leaveGroup(g.id)) { if (open === g.chat) setOpen(null); toast(`You left ${g.name}`) } }}
          subject={<><GroupFace g={leaving} size={28} /><b>{leaving.name}</b></>}>
          <p>The group chat is deleted from this PC. Someone has to add you again if you want to come back.</p>
        </ConfirmDialog>)}
      {removing && (
        <ConfirmDialog title="Are you sure you want to remove this friend?" icon={<Trash2 size={26} />} confirmLabel="Yes, remove" cancelLabel="No, keep them" busy={removeBusy}
          onCancel={() => setRemoving(null)} onConfirm={() => void doRemove()}
          subject={<><Face p={removing} size={28} /><b>{removing.name}</b></>}>
          <p>{removing.name} will no longer be your friend and your chat with them is deleted from this PC. You can send a new request later.</p>
        </ConfirmDialog>)}
    </div>
  )
}

/** Choose friends (and, for a new group, a name). */
function GroupPicker({ title, cta, named, friends, onClose, onDone }: { title: string; cta: string; named?: boolean; friends: Friend[]; onClose: () => void; onDone: (name: string, ids: string[]) => Promise<void> }) {
  const [name, setName] = useState('')
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const ok = picked.size > 0 && (!named || name.trim().length > 0)
  return (
    <Modal title={title} subtitle={named ? 'Pick a name and the friends to put in it.' : 'Pick the friends to add.'} onClose={onClose}
      footer={<><Btn className="big" onClick={onClose}>Cancel</Btn><span className="spacer" /><Btn v="primary" className="big" disabled={!ok || busy} onClick={() => { setBusy(true); void onDone(name, [...picked]).finally(() => setBusy(false)) }}>{busy ? 'Working…' : cta}</Btn></>}>
      {named && <input className="ap-input sp-gname" aria-label="Group name" placeholder="Group name" maxLength={40} value={name} onChange={e => setName(e.target.value)} autoFocus />}
      <div className="sp-pick" role="group" aria-label="Friends">
        {friends.length === 0 && <p className="sp-none">No friends to pick from.</p>}
        {friends.map(f => (
          <label key={f.id} className="sp-pickrow">
            <input type="checkbox" checked={picked.has(f.id)} onChange={() => setPicked(p => { const n = new Set(p); if (n.has(f.id)) n.delete(f.id); else n.add(f.id); return n })} />
            <Face p={f} size={32} /><span className="sp-who"><b>{f.name}</b></span>
          </label>))}
      </div>
    </Modal>)
}

/** A file, picture, GIF or voice message inside a bubble. Files are fetched sealed from the relay once, then kept on this PC. */
function FileBody({ f }: { f: FileRef }) {
  const [url, setUrl] = useState<string | null | undefined>(undefined)
  useEffect(() => { if (f.id === 'pending') return; let live = true; setUrl(undefined); void fileUrl(f).then(u => { if (live) setUrl(u) }); return () => { live = false } }, [f.id]) // eslint-disable-line react-hooks/exhaustive-deps
  if (f.id === 'pending') return <span className="sp-file"><FileText size={18} aria-hidden="true" /><span><b>{f.name}</b><small>Uploading…</small></span></span>
  if (url === undefined) return <span className="sp-file"><FileText size={18} aria-hidden="true" /><span><b>{f.name}</b><small>Loading…</small></span></span>
  if (url === null) return <span className="sp-file gone"><FileText size={18} aria-hidden="true" /><span><b>{f.name}</b><small>No longer available (the relay keeps files for a few hours)</small></span></span>
  if (f.mime.startsWith('image/')) return <a href={url} download={f.name} className="sp-imglink" title={`${f.name} · click to save`}><img className="sp-img" src={url} alt={f.name} /></a>
  if (f.mime.startsWith('audio/')) return <span className="sp-voice"><audio controls preload="metadata" src={url} aria-label="Voice message" />{f.dur ? <small>{Math.floor(f.dur / 60)}:{String(Math.round(f.dur % 60)).padStart(2, '0')}</small> : null}</span>
  return <a className="sp-file" href={url} download={f.name}><FileText size={18} aria-hidden="true" /><span><b>{f.name}</b><small>{bytesLabel(f.size)} · click to save</small></span><Download size={16} aria-hidden="true" /></a>
}

function Conversation({ chat, title, sub, face, msgs, actions, group }: { chat: string; title: string; sub: string; face: React.ReactNode; msgs: Msg[]; actions: React.ReactNode; group?: boolean }) {
  const [text, setText] = useState('')
  const [emoji, setEmoji] = useState(false)
  const [eTab, setETab] = useState(0)
  const [secs, setSecs] = useState(0)   // > 0 while a voice message is being recorded
  const scroller = useRef<HTMLDivElement>(null)
  const stick = useRef(true)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const gifRef = useRef<HTMLInputElement>(null)
  const rec = useRef<{ mr: MediaRecorder; stream: MediaStream; chunks: Blob[]; t0: number; timer: ReturnType<typeof setInterval>; keep: boolean } | null>(null)
  useEffect(() => { inputRef.current?.focus() }, [])
  useEffect(() => () => { const r = rec.current; if (r) { r.keep = false; clearInterval(r.timer); try { r.mr.stop() } catch { /* already stopped */ } r.stream.getTracks().forEach(t => t.stop()) } }, [])
  // The newest message stays in view, unless the player scrolled up to read older ones.
  useLayoutEffect(() => { const el = scroller.current; if (el && stick.current) el.scrollTop = el.scrollHeight }, [msgs.length, msgs[msgs.length - 1]?.id])
  useEffect(() => { if (document.visibilityState === 'visible') markSeen(chat) }, [msgs.length, chat])
  useEffect(() => { const f = () => markSeen(chat); window.addEventListener('focus', f); return () => window.removeEventListener('focus', f) }, [chat])

  const send = async () => {
    const body = text.trim(); if (!body) return
    setText(''); setEmoji(false); stick.current = true
    await sendMessage(chat, body)
    inputRef.current?.focus()
  }
  const sendFile = async (file: File | undefined, asGif = false) => {
    if (!file) return
    if (file.size > MAX_FILE) { toast(`That file is ${bytesLabel(file.size)}. The limit is 5 MB.`); return }
    if (asGif && file.type !== 'image/gif') { toast('Pick a GIF file'); return }
    const att: Attach = { name: file.name.slice(0, 80), mime: file.type || 'application/octet-stream', bytes: new Uint8Array(await file.arrayBuffer()) }
    const caption = text.trim(); setText(''); setEmoji(false); stick.current = true
    await sendMessage(chat, caption, undefined, att)
  }
  const record = async () => {
    if (rec.current) return
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { toast('Voice messages are not available on this PC'); return }
    let stream: MediaStream
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }) } catch { toast('PvpRac needs microphone access to record a voice message'); return }
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'].find(m => MediaRecorder.isTypeSupported(m)) ?? ''
    const mr = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined)
    const r = { mr, stream, chunks: [] as Blob[], t0: Date.now(), timer: setInterval(() => { const n = Math.floor((Date.now() - r.t0) / 1000) + 1; setSecs(n); if (n > 120) stopRec(true) }, 250), keep: true }
    rec.current = r; setSecs(1)
    mr.ondataavailable = e => { if (e.data.size) r.chunks.push(e.data) }
    mr.onstop = async () => {
      clearInterval(r.timer); stream.getTracks().forEach(t => t.stop()); rec.current = null; setSecs(0)
      if (!r.keep) return
      const type = (mr.mimeType || mime || 'audio/webm').split(';')[0]
      const blob = new Blob(r.chunks, { type })
      const dur = Math.max(1, Math.round((Date.now() - r.t0) / 1000))
      if (blob.size < 200) { toast('That recording was empty'); return }
      if (blob.size > MAX_FILE) { toast('That voice message is too long'); return }
      stick.current = true
      await sendMessage(chat, '', undefined, { name: `voice-message.${type.includes('ogg') ? 'ogg' : type.includes('mp4') ? 'm4a' : 'webm'}`, mime: type, bytes: new Uint8Array(await blob.arrayBuffer()), dur })
    }
    mr.start()
  }
  function stopRec(keep: boolean) { const r = rec.current; if (!r) return; r.keep = keep; try { r.mr.stop() } catch { /* already stopped */ } }
  const retry = (m: Msg) => { stick.current = true; void sendMessage(chat, m.body, m.id) }
  let day = ''
  return (
    <>
      <header className="sp-chead">
        {face}
        <span className="sp-who"><b>{title}</b><small>{sub}</small></span>
        {actions}
      </header>
      <div className="sp-msgs" ref={scroller} onScroll={e => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60 }} role="log" aria-live="polite" aria-label={`Messages in ${title}`}>
        {msgs.length === 0 && <p className="sp-none mid">No messages yet. Say hi!</p>}
        {msgs.map(m => {
          const d = dayName(m.at); const head = d !== day; day = d
          const mine = m.from === 'me'
          return (
            <div key={m.id} className="sp-line">
              {head && <div className="sp-day"><span>{d}</span></div>}
              <div className={`sp-msg2${mine ? ' me' : ''}${m.pending ? ' wait' : ''}${m.failed ? ' bad' : ''}${m.file ? ' hasfile' : ''}`}>
                {group && !mine && m.by && <b className="sp-by">{m.by}</b>}
                {m.file && <FileBody f={m.file} />}
                {m.body && <p>{m.body}</p>}
                <small>{m.failed ? <>Not sent · <button type="button" className="sp-link" onClick={() => retry(m)}>Retry</button> · <button type="button" className="sp-link" onClick={() => discardMessage(chat, m.id)}>Delete</button></> : m.pending ? 'Sending…' : clock(m.at)}</small>
              </div>
            </div>)
        })}
      </div>
      {emoji && (
        <div className="sp-emoji" role="dialog" aria-label="Emoji">
          <div className="sp-etabs">{EMOJI.map((g, i) => <button key={g.name} type="button" className={i === eTab ? 'on' : ''} onClick={() => setETab(i)}>{g.name}</button>)}</div>
          <div className="sp-egrid">{EMOJI[eTab].list.map(e => <button key={e} type="button" aria-label={e} onClick={() => { setText(t => (t + e).slice(0, MAX_LEN)); inputRef.current?.focus() }}>{e}</button>)}</div>
        </div>)}
      {secs > 0 ? (
        <div className="sp-compose sp-recording" role="status" aria-label="Recording a voice message">
          <span className="sp-recdot" aria-hidden="true" /><b>Recording</b><span className="sp-rect">{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}</span><span className="spacer" />
          <button type="button" className="nb sp-ib" aria-label="Cancel recording" title="Cancel" onClick={() => stopRec(false)}><X size={17} /></button>
          <button type="button" className="nb sp-send" aria-label="Send voice message" title="Send" onClick={() => stopRec(true)}><Send size={18} /></button>
        </div>
      ) : (
        <form className="sp-compose" onSubmit={e => { e.preventDefault(); void send() }}>
          <input ref={fileRef} type="file" hidden aria-label="Attach a file" onChange={e => { void sendFile(e.target.files?.[0]); e.target.value = '' }} />
          <input ref={gifRef} type="file" accept="image/gif" hidden aria-label="Attach a GIF" onChange={e => { void sendFile(e.target.files?.[0], true); e.target.value = '' }} />
          <button type="button" className="nb sp-ib" aria-label="Attach a file" title="Attach a file (5 MB)" onClick={() => fileRef.current?.click()}><Paperclip size={17} /></button>
          <button type="button" className="nb sp-ib sp-gifbtn" aria-label="Send a GIF" title="Send a GIF" onClick={() => gifRef.current?.click()}>GIF</button>
          <button type="button" className={`nb sp-ib${emoji ? ' on' : ''}`} aria-label="Emoji" aria-expanded={emoji} title="Emoji" onClick={() => setEmoji(v => !v)}><Smile size={17} /></button>
          <textarea ref={inputRef} aria-label={`Message ${title}`} placeholder={`Message ${title}`} rows={1} maxLength={MAX_LEN} value={text}
            onChange={e => setText(e.target.value)}
            onPaste={e => { const f = [...e.clipboardData.files][0]; if (f) { e.preventDefault(); void sendFile(f) } }}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send() } }} />
          {text.trim()
            ? <button type="submit" className="nb sp-send" aria-label="Send" title="Send"><Send size={18} /></button>
            : <button type="button" className="nb sp-send" aria-label="Record a voice message" title="Record a voice message" onClick={() => void record()}><Mic size={18} /></button>}
          {text.length > MAX_LEN - 100 && <small className="sp-count">{text.length}/{MAX_LEN}</small>}
        </form>)}
    </>
  )
}
