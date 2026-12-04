import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Check, Copy, MessageCircle, Search, Send, Trash2, UserPlus, Users, X, Inbox, RotateCw, WifiOff } from 'lucide-react'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { Head } from '../components/Head'
import { toast } from '../lib/toast'
import { copyText } from '../lib/clip'
import { usePvUser } from '../lib/pvauth'
import { MAX_LEN, accept, discardMessage, dropRequest, isOnline, markSeen, sendMessage, sendRequest, startSocial, unreadOf, usePeerSkin, useSocial, type Friend, type Msg, type Peer, type Req } from '../lib/social'

type Tab = 'chats' | 'friends' | 'requests'
const fmtUid = (u: string) => (u.length === 32 ? `${u.slice(0, 8)}-${u.slice(8, 12)}-${u.slice(12, 16)}-${u.slice(16, 20)}-${u.slice(20)}` : u)
const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
const dayName = (t: number) => { const d = new Date(t), n = new Date(); const same = (a: Date, b: Date) => a.toDateString() === b.toDateString(); const y = new Date(n.getTime() - 864e5); return same(d, n) ? 'Today' : same(d, y) ? 'Yesterday' : d.toLocaleDateString([], { day: 'numeric', month: 'long', year: d.getFullYear() === n.getFullYear() ? undefined : 'numeric' }) }
const ago = (t: number) => { if (!t) return 'Offline'; const m = Math.floor((Date.now() - t) / 60000); return m < 1 ? 'Just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : `${Math.floor(m / 1440)} d ago` }

/** A player's face with a presence dot (green is not in the theme: lit = online, dim = offline). */
function Face({ p, size = 44, dot = true }: { p: Peer; size?: number; dot?: boolean }) {
  const skin = usePeerSkin(p)
  return <span className="sp-av" style={{ width: size, height: size }}><Head skinUrl={skin} size={size} />{dot && <i className={`sp-dot${isOnline(p) ? ' on' : ''}`} aria-label={isOnline(p) ? 'Online' : 'Offline'} />}</span>
}

function Empty({ icon, title, text, children }: { icon: React.ReactNode; title: string; text: string; children?: React.ReactNode }) {
  return <div className="sp-empty"><span aria-hidden="true">{icon}</span><b>{title}</b><small>{text}</small>{children}</div>
}

/** Social: chats, friends and friend requests between PvpRac players. */
export function Social({ onAccounts, onSignIn }: { onAccounts: () => void; onSignIn: () => void }) {
  const pv = usePvUser()
  const s = useSocial()
  const [tab, setTab] = useState<Tab>('chats')
  const [open, setOpen] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [uid, setUid] = useState('')
  const [adding, setAdding] = useState(false)
  const [addMsg, setAddMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [removing, setRemoving] = useState<Friend | null>(null)
  const [removeBusy, setRemoveBusy] = useState(false)
  const [pending, setPending] = useState<Record<number, boolean>>({})

  useEffect(() => startSocial(true), [])
  const ready = s.status === 'ready'
  const lastAt = (id: string) => { const l = s.msgs[id]; return l && l.length ? l[l.length - 1].at : 0 }
  const friends = useMemo(() => [...s.friends].sort((a, b) => lastAt(b.userId) - lastAt(a.userId) || a.name.localeCompare(b.name)), [s.friends, s.msgs]) // eslint-disable-line react-hooks/exhaustive-deps
  const match = (p: Peer) => !q.trim() || p.name.toLowerCase().includes(q.trim().toLowerCase()) || p.uid.includes(q.trim().toLowerCase().replace(/-/g, ''))
  const chats = friends.filter(f => (s.msgs[f.userId]?.length ?? 0) > 0 && match(f))
  const list = friends.filter(match)
  const peer = open ? s.friends.find(f => f.userId === open) ?? null : null
  useEffect(() => { if (open && !peer && ready) setOpen(null) }, [open, peer, ready])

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
    const ok = await dropRequest(removing.reqId)
    setRemoveBusy(false)
    if (ok) { if (open === removing.userId) setOpen(null); toast(`${removing.name} removed from your friends`) } else toast('Could not remove them. Try again.')
    setRemoving(null)
  }
  const act = async (id: number, fn: (id: number) => Promise<boolean>, done: string) => {
    setPending(m => ({ ...m, [id]: true }))
    const ok = await fn(id)
    setPending(m => { const n = { ...m }; delete n[id]; return n })
    toast(ok ? done : 'That did not work. Try again.')
  }

  const head = <div className="sp-head"><h1 className="wtitle">Social</h1><p>Chat with your friends and manage friend requests.</p></div>

  if (!pv) return (
    <div className="page sp">{head}
      <Empty icon={<Users size={26} />} title="Sign in to use Social" text="Create a PvpRac account with Google or Discord to add friends and chat with them."><button type="button" className="nb sp-pill primary" onClick={onSignIn}><UserPlus size={16} aria-hidden="true" /> Sign in or create account</button></Empty>
    </div>)
  if (s.status === 'unlinked') return (
    <div className="page sp">{head}
      <Empty icon={<Users size={26} />} title="Link a Minecraft name first" text="Friends find you by your Minecraft UID. Add a Minecraft account and press “Transfer to this IGN” on the Accounts page."><button type="button" className="nb sp-pill primary" onClick={onAccounts}>Open Accounts</button></Empty>
    </div>)
  if (s.status === 'nosetup') return (
    <div className="page sp">{head}
      <Empty icon={<Inbox size={26} />} title="Social is not switched on yet" text="The PvpRac database needs its one-time setup (the social.sql script in the supabase folder). After it has been run, friends and chat work here." />
    </div>)
  if (s.status === 'conflict') return (
    <div className="page sp">{head}
      <Empty icon={<Users size={26} />} title="This name belongs to another account" text={s.detail || 'Another PvpRac account already uses this Minecraft name.'}><button type="button" className="nb sp-pill primary" onClick={onAccounts}>Open Accounts</button></Empty>
    </div>)
  if (!ready) return (
    <div className="page sp">{head}
      <Empty icon={s.status === 'offline' ? <WifiOff size={26} /> : <RotateCw size={26} />} title={s.status === 'offline' ? 'Cannot reach PvpRac' : 'Loading…'} text={s.status === 'offline' ? (s.detail || 'Check your connection. The launcher keeps trying.') : 'Getting your friends and messages.'} />
    </div>)

  return (
    <div className="page sp">{head}
      <div className="sp-grid">
        <aside className="sp-side" aria-label="Friends and chats">
          {s.me && (
            <div className="sp-me">
              <Face p={s.me} size={40} dot={false} />
              <span className="sp-who"><b>{s.me.name}</b><small>Your UID</small><code>{fmtUid(s.me.uid)}</code></span>
              <button type="button" className="nb sp-ib" aria-label="Copy your UID" title="Copy your UID" onClick={() => void copyUid()}><Copy size={16} /></button>
            </div>)}
          <div className="sp-tabs" role="tablist">
            {([['chats', 'Chats', MessageCircle, 0], ['friends', 'Friends', Users, s.friends.length], ['requests', 'Requests', Inbox, s.incoming.length]] as const).map(([id, label, Ico, n]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>
                <Ico size={16} aria-hidden="true" /><span>{label}</span>{n > 0 && <i>{n}</i>}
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
            {tab === 'chats' && (chats.length === 0
              ? <Empty icon={<MessageCircle size={24} />} title="No chats yet" text={s.friends.length ? 'Open a friend and say hi.' : 'Add a friend first, then you can chat.'}><button type="button" className="nb sp-pill" onClick={() => setTab('friends')}>{s.friends.length ? 'Open Friends' : 'Add a friend'}</button></Empty>
              : chats.map(f => {
                const l = s.msgs[f.userId]; const last = l[l.length - 1]; const un = unreadOf(s, f.userId)
                return (
                  <button key={f.userId} type="button" className={`sp-row${open === f.userId ? ' on' : ''}`} onClick={() => setOpen(f.userId)}>
                    <Face p={f} />
                    <span className="sp-who"><b>{f.name}</b><small>{last.from === s.me?.userId ? 'You: ' : ''}{last.body}</small></span>
                    <span className="sp-meta"><small>{clock(last.at)}</small>{un > 0 && <i className="sp-badge">{un}</i>}</span>
                  </button>)
              }))}

            {tab === 'friends' && (list.length === 0
              ? <Empty icon={<Users size={24} />} title={s.friends.length ? 'No match' : 'No friends yet'} text={s.friends.length ? 'Nobody matches your search.' : 'Paste a friend’s UID above to send them a request. Your own UID is at the top.'} />
              : list.map(f => (
                <div key={f.userId} className={`sp-row${open === f.userId ? ' on' : ''}`}>
                  <button type="button" className="sp-open" aria-label={`Chat with ${f.name}`} onClick={() => { setOpen(f.userId); setTab('chats') }}>
                    <Face p={f} />
                    <span className="sp-who"><b>{f.name}</b><small>{isOnline(f) ? 'Online' : `Last seen ${ago(f.lastSeen)}`} · {f.premium ? 'Premium' : 'Offline name'}</small></span>
                  </button>
                  <button type="button" className="nb sp-ib" aria-label={`Message ${f.name}`} title="Message" onClick={() => { setOpen(f.userId); setTab('chats') }}><MessageCircle size={16} /></button>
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
                      <button type="button" className="nb sp-ib yes" aria-label={`Accept ${r.peer.name}`} title="Accept" disabled={!!pending[r.id]} onClick={() => void act(r.id, accept, `You and ${r.peer.name} are friends now`)}><Check size={17} strokeWidth={2.6} /></button>
                      <button type="button" className="nb sp-ib no" aria-label={`Decline ${r.peer.name}`} title="Decline" disabled={!!pending[r.id]} onClick={() => void act(r.id, dropRequest, 'Request declined')}><X size={17} strokeWidth={2.6} /></button>
                    </div>))}
                <h3 className="sp-sec">Sent <i>{s.outgoing.length}</i></h3>
                {s.outgoing.length === 0
                  ? <p className="sp-none">You have no waiting requests. Add a friend on the Friends tab.</p>
                  : s.outgoing.map((r: Req) => (
                    <div key={r.id} className="sp-row req">
                      <Face p={r.peer} />
                      <span className="sp-who"><b>{r.peer.name}</b><small>Waiting for them · {ago(r.at)}</small></span>
                      <button type="button" className="nb sp-pill sm" disabled={!!pending[r.id]} onClick={() => void act(r.id, dropRequest, 'Request cancelled')}>Cancel</button>
                    </div>))}
              </>)}
          </div>
        </aside>

        <section className="sp-chat" aria-label="Conversation">
          {peer && s.me
            ? <Conversation key={peer.userId} peer={peer} me={s.me.userId} msgs={s.msgs[peer.userId] ?? []} onRemove={() => setRemoving(peer)} />
            : <Empty icon={<MessageCircle size={28} />} title="Pick a friend to chat" text={s.friends.length ? 'Your messages with a friend show up here.' : 'Add a friend by UID, and once they accept you can chat.'} />}
        </section>
      </div>
      <small className="sp-foot">Messages are only saved for you and the friend you send them to.</small>

      {removing && (
        <ConfirmDialog title="Are you sure you want to remove this friend?" icon={<Trash2 size={26} />} confirmLabel="Yes, remove" cancelLabel="No, keep them" busy={removeBusy}
          onCancel={() => setRemoving(null)} onConfirm={() => void doRemove()}
          subject={<><Face p={removing} size={28} dot={false} /><b>{removing.name}</b></>}>
          <p>{removing.name} will no longer be your friend, and you will not be able to message each other. You can send a new request later.</p>
        </ConfirmDialog>)}
    </div>
  )
}

function Conversation({ peer, me, msgs, onRemove }: { peer: Friend; me: string; msgs: Msg[]; onRemove: () => void }) {
  const [text, setText] = useState('')
  const scroller = useRef<HTMLDivElement>(null)
  const stick = useRef(true)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { inputRef.current?.focus() }, [])
  // The newest message stays in view, unless the player scrolled up to read older ones.
  useLayoutEffect(() => { const el = scroller.current; if (el && stick.current) el.scrollTop = el.scrollHeight }, [msgs.length, msgs[msgs.length - 1]?.id])
  useEffect(() => { if (document.visibilityState === 'visible') markSeen(peer.userId) }, [msgs.length, peer.userId])
  useEffect(() => { const f = () => markSeen(peer.userId); window.addEventListener('focus', f); return () => window.removeEventListener('focus', f) }, [peer.userId])

  const send = async () => {
    const body = text.trim(); if (!body) return
    setText(''); stick.current = true
    await sendMessage(peer.userId, body)
    inputRef.current?.focus()
  }
  const retry = (m: Msg) => { stick.current = true; void sendMessage(peer.userId, m.body, m.id) }
  let day = ''
  return (
    <>
      <header className="sp-chead">
        <Face p={peer} size={40} />
        <span className="sp-who"><b>{peer.name}</b><small>{isOnline(peer) ? 'Online' : `Last seen ${ago(peer.lastSeen)}`}</small></span>
        <button type="button" className="nb sp-ib sp-del" aria-label={`Remove ${peer.name}`} title="Remove friend" onClick={onRemove}><Trash2 size={16} /></button>
      </header>
      <div className="sp-msgs" ref={scroller} onScroll={e => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60 }} role="log" aria-live="polite" aria-label={`Messages with ${peer.name}`}>
        {msgs.length === 0 && <p className="sp-none mid">No messages yet. Say hi to {peer.name}!</p>}
        {msgs.map(m => {
          const d = dayName(m.at); const head = d !== day; day = d
          const mine = m.from === me
          return (
            <div key={m.id} className="sp-line">
              {head && <div className="sp-day"><span>{d}</span></div>}
              <div className={`sp-msg2${mine ? ' me' : ''}${m.pending ? ' wait' : ''}${m.failed ? ' bad' : ''}`}>
                <p>{m.body}</p>
                <small>{m.failed ? <>Not sent · <button type="button" className="sp-link" onClick={() => retry(m)}>Retry</button> · <button type="button" className="sp-link" onClick={() => discardMessage(peer.userId, m.id)}>Delete</button></> : m.pending ? 'Sending…' : clock(m.at)}</small>
              </div>
            </div>)
        })}
      </div>
      <form className="sp-compose" onSubmit={e => { e.preventDefault(); void send() }}>
        <textarea ref={inputRef} aria-label={`Message ${peer.name}`} placeholder={`Message ${peer.name}`} rows={1} maxLength={MAX_LEN} value={text}
          onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send() } }} />
        <button type="submit" className="nb sp-send" aria-label="Send" title="Send" disabled={!text.trim()}><Send size={18} /></button>
        {text.length > MAX_LEN - 150 && <small className="sp-count">{text.length}/{MAX_LEN}</small>}
      </form>
    </>
  )
}
