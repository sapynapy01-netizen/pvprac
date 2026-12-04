import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { MessageCircle, Maximize2, Minimize2, Minus, Plus, Search, Trash2, UserPlus, Users } from 'lucide-react'
import { Head } from './Head'
import { addFriend, removeFriend, useFriends } from '../lib/friends'
import { toast } from '../lib/toast'

/** The Social window: Chats and Friends, opened from Home. Friends are kept on this device until PvpRac servers launch. */
export function SocialPanel({ onClose }: { onClose: () => void }) {
  const friends = useFriends()
  const [tab, setTab] = useState<'chats' | 'friends'>('friends')
  const [big, setBig] = useState(false)
  const [q, setQ] = useState('')
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [err, setErr] = useState('')
  const nameRef = useRef<HTMLInputElement>(null)

  useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }; addEventListener('keydown', h); return () => removeEventListener('keydown', h) }, [onClose])
  useEffect(() => { if (adding) nameRef.current?.focus() }, [adding])

  const shown = useMemo(() => friends.filter(f => f.name.toLowerCase().includes(q.trim().toLowerCase())), [friends, q])
  const startAdd = () => { setTab('friends'); setAdding(true); setErr('') }
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const m = addFriend(name)
    if (m) { setErr(m); return }
    toast(`${name.trim().replace(/^@/, '')} added to your friends`); setName(''); setErr(''); setAdding(false)
  }

  return createPortal(
    <section className={`social${big ? ' big' : ''}`} role="dialog" aria-label="Social">
      <header>
        <b>Social</b><span className="spacer" />
        <button type="button" className="nb soc-ib" aria-label={big ? 'Make smaller' : 'Make bigger'} title={big ? 'Make smaller' : 'Make bigger'} onClick={() => setBig(b => !b)}>{big ? <Minimize2 size={15} /> : <Maximize2 size={15} />}</button>
        <button type="button" className="nb soc-ib" aria-label="Close Social" title="Close" onClick={onClose}><Minus size={16} /></button>
      </header>
      <div className="soc-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'chats'} className={tab === 'chats' ? 'on' : ''} onClick={() => setTab('chats')}>Chats <i>0</i></button>
        <button type="button" role="tab" aria-selected={tab === 'friends'} className={tab === 'friends' ? 'on' : ''} onClick={() => setTab('friends')}>Friends <i>{friends.length}</i></button>
      </div>
      <div className="soc-bar">
        <label className="soc-search"><Search size={17} aria-hidden="true" /><input aria-label={tab === 'chats' ? 'Search chats' : 'Search friends'} placeholder={tab === 'chats' ? 'Search chats' : 'Search friends'} value={q} onChange={e => setQ(e.target.value)} /></label>
        <button type="button" className="nb soc-add" aria-label="Add friend" title="Add friend" onClick={startAdd}><Plus size={20} /></button>
      </div>
      {adding && (
        <form className="soc-addform" onSubmit={submit}>
          <input ref={nameRef} aria-label="Minecraft name" placeholder="Minecraft name" maxLength={17} spellCheck={false} value={name} onChange={e => { setName(e.target.value); setErr('') }} />
          <button type="submit" className="nb primary">Add</button>
          <button type="button" className="nb" onClick={() => { setAdding(false); setErr(''); setName('') }}>Cancel</button>
          {err && <small className="soc-err" role="alert">{err}</small>}
        </form>)}
      <div className="soc-list">
        {tab === 'chats'
          ? <div className="soc-empty"><span aria-hidden="true"><MessageCircle size={22} /></span><b>No chats yet</b><small>Add a friend to start a conversation. Chat opens when PvpRac servers launch.</small><button type="button" className="nb" onClick={startAdd}><UserPlus size={16} /> Add a friend</button></div>
          : friends.length === 0
            ? <div className="soc-empty"><span aria-hidden="true"><Users size={22} /></span><b>No friends yet</b><small>Press + and type a Minecraft name to add your first friend.</small><button type="button" className="nb" onClick={startAdd}><UserPlus size={16} /> Add a friend</button></div>
            : shown.length === 0
              ? <div className="soc-empty"><b>No friends match “{q}”</b></div>
              : shown.map(f => (
                <div key={f.name} className="soc-row">
                  <span className="soc-av"><Head size={40} /><i className="soc-dot" aria-hidden="true" /></span>
                  <span className="soc-txt"><b>{f.name}</b><small>Added {new Date(f.added).toLocaleDateString()}</small></span>
                  <button type="button" className="nb ghost soc-rm" aria-label={`Remove ${f.name}`} title="Remove friend" onClick={() => removeFriend(f.name)}><Trash2 size={15} /></button>
                </div>))}
      </div>
      <footer>Preview: friends are saved on this device until PvpRac servers launch.</footer>
    </section>, document.body)
}
