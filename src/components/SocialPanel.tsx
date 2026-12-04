import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Copy, MessageCircle, Maximize2, Minimize2, Minus, Plus, Search, Trash2, UserPlus, Users } from 'lucide-react'
import { Head } from './Head'
import { addFriend, dashedUid, removeFriend, useFriends, useFriendSkin, type Friend } from '../lib/friends'
import { useIdentity } from '../lib/identity'
import { copyText } from '../lib/clip'
import { toast } from '../lib/toast'

function FriendRow({ f }: { f: Friend }) {
  const skin = useFriendSkin(f)
  return (
    <div className="soc-row">
      <span className="soc-av"><Head skinUrl={skin} size={40} /><i className="soc-dot" aria-hidden="true" /></span>
      <span className="soc-txt"><b>{f.name}</b><small>{f.premium ? 'Premium' : 'Offline'} · {dashedUid(f.uid).slice(0, 8)}…</small></span>
      <button type="button" className="nb ghost soc-rm" aria-label={`Remove ${f.name}`} title="Remove friend" onClick={() => removeFriend(f.uid)}><Trash2 size={15} /></button>
    </div>)
}

/** The Social window: Chats and Friends, opened from Home. Friends are added by UID and kept on this device until PvpRac servers launch. */
export function SocialPanel({ onClose }: { onClose: () => void }) {
  const friends = useFriends()
  const idn = useIdentity()
  const myUid = idn.account ? dashedUid(idn.account.uuid) : ''
  const [tab, setTab] = useState<'chats' | 'friends'>('friends')
  const [big, setBig] = useState(false)
  const [q, setQ] = useState('')
  const [adding, setAdding] = useState(false)
  const [uid, setUid] = useState('')
  const [name, setName] = useState('')
  const [needName, setNeedName] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const uidRef = useRef<HTMLInputElement>(null)

  useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }; addEventListener('keydown', h); return () => removeEventListener('keydown', h) }, [onClose])
  useEffect(() => { if (adding) uidRef.current?.focus() }, [adding])

  const shown = useMemo(() => friends.filter(f => f.name.toLowerCase().includes(q.trim().toLowerCase())), [friends, q])
  const startAdd = () => { setTab('friends'); setAdding(true); setErr('') }
  const stopAdd = () => { setAdding(false); setErr(''); setUid(''); setName(''); setNeedName(false) }
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); if (busy) return
    setBusy(true); setErr('')
    const r = await addFriend(uid, needName ? name : '', idn.account?.uuid)
    setBusy(false)
    if (r.ok) { toast(`${r.friend.name} added to your friends`); stopAdd(); return }
    if (r.needsName) setNeedName(true)
    setErr(r.error)
  }
  const copyMine = async () => toast(await copyText(myUid) ? 'Your UID is copied' : 'Could not copy')

  return createPortal(
    <section className={`social${big ? ' big' : ''}`} role="dialog" aria-label="Social">
      <header>
        <b>Social</b><span className="spacer" />
        <button type="button" className="nb soc-ib" aria-label={big ? 'Make smaller' : 'Make bigger'} title={big ? 'Make smaller' : 'Make bigger'} onClick={() => setBig(b => !b)}>{big ? <Minimize2 size={15} /> : <Maximize2 size={15} />}</button>
        <button type="button" className="nb soc-ib" aria-label="Close Social" title="Close" onClick={onClose}><Minus size={16} /></button>
      </header>
      {myUid && (
        <div className="soc-me">
          <span><small>Your UID</small><code>{myUid}</code></span>
          <button type="button" className="nb soc-copy" aria-label="Copy your UID" title="Copy your UID" onClick={() => void copyMine()}><Copy size={15} /></button>
        </div>)}
      <div className="soc-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'chats'} className={tab === 'chats' ? 'on' : ''} onClick={() => setTab('chats')}>Chats <i>0</i></button>
        <button type="button" role="tab" aria-selected={tab === 'friends'} className={tab === 'friends' ? 'on' : ''} onClick={() => setTab('friends')}>Friends <i>{friends.length}</i></button>
      </div>
      <div className="soc-bar">
        <label className="soc-search"><Search size={17} aria-hidden="true" /><input aria-label={tab === 'chats' ? 'Search chats' : 'Search friends'} placeholder={tab === 'chats' ? 'Search chats' : 'Search friends'} value={q} onChange={e => setQ(e.target.value)} /></label>
        <button type="button" className="nb soc-add" aria-label="Add friend" title="Add friend" onClick={startAdd}><Plus size={20} /></button>
      </div>
      {adding && (
        <form className="soc-addform" onSubmit={e => void submit(e)}>
          <input ref={uidRef} aria-label="Friend UID" placeholder="Paste their UID" spellCheck={false} value={uid} onChange={e => { setUid(e.target.value); setErr(''); setNeedName(false) }} />
          <button type="submit" className="nb primary" disabled={busy}>{busy ? 'Looking…' : 'Add'}</button>
          <button type="button" className="nb" onClick={stopAdd}>Cancel</button>
          {needName && <input aria-label="Their name" placeholder="Their Minecraft name" maxLength={16} spellCheck={false} value={name} onChange={e => setName(e.target.value)} />}
          {err && <small className="soc-err" role="alert">{err}</small>}
          {!err && <small className="soc-hint">They find their UID on their Profile page and in this window.</small>}
        </form>)}
      <div className="soc-list">
        {tab === 'chats'
          ? <div className="soc-empty"><span aria-hidden="true"><MessageCircle size={22} /></span><b>No chats yet</b><small>Add a friend to start a conversation. Chat opens when PvpRac servers launch.</small><button type="button" className="nb" onClick={startAdd}><UserPlus size={16} /> Add a friend</button></div>
          : friends.length === 0
            ? <div className="soc-empty"><span aria-hidden="true"><Users size={22} /></span><b>No friends yet</b><small>Press + and paste a friend’s UID to add them.</small><button type="button" className="nb" onClick={startAdd}><UserPlus size={16} /> Add a friend</button></div>
            : shown.length === 0
              ? <div className="soc-empty"><b>No friends match “{q}”</b></div>
              : shown.map(f => <FriendRow key={f.uid} f={f} />)}
      </div>
      <footer>Preview: friends are saved on this device until PvpRac servers launch.</footer>
    </section>, document.body)
}
