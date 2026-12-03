import { useState } from 'react'
import { FolderOpen, LogOut, Share2, ShieldCheck, Trash2, UserCheck, UserMinus, UserX } from 'lucide-react'
import type { HostedServer, ServerState, SharePerms, ShareStatus } from '@shared/types'
import { ConfirmDialog } from './ConfirmDialog'
import { Toggle, ghostBtn } from './ui'
import { toast } from '../lib/toast'

const clean = (e: unknown) => (e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
export const PERM_ROWS: { key: keyof SharePerms; label: string; help: string }[] = [
  { key: 'start', label: 'Start', help: 'Run the server on their PC' },
  { key: 'stop', label: 'Stop', help: 'Stop it, wherever it runs' },
  { key: 'restart', label: 'Restart', help: 'Restart it, or move it to their PC' },
  { key: 'console', label: 'See the console', help: 'Read what the server prints' },
  { key: 'commands', label: 'Send commands', help: 'Type commands like op or say' },
  { key: 'files', label: 'Files and settings', help: 'Edit config files, plugins and mods' },
  { key: 'backups', label: 'Backups', help: 'Make, restore and delete backups' }
]
/** What a newly accepted member may do until the owner changes it. */
const DEFAULTS: SharePerms = { start: true, stop: true, restart: true, console: true, commands: false, files: false, backups: false }
const short = (uid: string) => uid.length > 12 ? `${uid.slice(0, 8)}…` : uid

/** Sharing for one server: the owner puts it in a synced folder and decides what each person may do. */
export function SharePanel({ s, state, share, onChanged }: { s: HostedServer; state: ServerState; share: ShareStatus | null; onChanged: () => void }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [folder, setFolder] = useState<string | null>(null)
  const [ask, setAsk] = useState<null | { kind: 'remove'; uid: string; name: string } | { kind: 'leave' } | { kind: 'unshare' }>(null)
  const run = async (f: () => Promise<unknown>, done?: string) => {
    setBusy(true); setErr('')
    try { await f(); if (done) toast(done); onChanged() } catch (e) { setErr(clean(e)) } finally { setBusy(false) }
  }
  if (!share) return <p className="text-sm text-mist/50">Loading…</p>

  // ---- not shared yet
  if (!share.shared) {
    return (
      <div className="shr">
        <div className="shr-card">
          <span className="shr-ico"><Share2 size={22} /></span>
          <div className="shr-txt">
            <h3>Share this server</h3>
            <p>Let other players start, stop and restart it. Whoever presses Start runs the server on <b>their</b> PC, and whoever started it stops it. You decide what each person may do.</p>
            <ol className="shr-steps">
              <li>Pick a folder that syncs between your PCs (OneDrive, Dropbox, Google Drive, Syncthing or a network drive). The server is moved into it.</li>
              <li>Give the others access to that folder with your sync app, and ask them to press <b>Join shared server</b> and pick it.</li>
              <li>Accept their request here and choose what they may do.</li>
            </ol>
          </div>
          <div className="shr-act">
            <button className="btn-green" disabled={busy || state !== 'stopped'} onClick={() => run(async () => { const f = await window.api.share.pickFolder(); if (f) setFolder(f) })}><FolderOpen size={15} /> Choose a synced folder</button>
            {state !== 'stopped' && <small>Stop the server first.</small>}
          </div>
        </div>
        {err && <p role="alert" className="text-sm text-red-300">{err}</p>}
        {folder && (
          <ConfirmDialog title="Move this server into the shared folder?" icon={<Share2 />} subject={s.name} confirmLabel="Yes, share it" cancelLabel="No, cancel" busy={busy}
            onCancel={() => setFolder(null)} onConfirm={() => { const f = folder; setFolder(null); void run(() => window.api.share.enable(s.id, f), 'Server shared') }}>
            The server and its worlds are copied into <b>{folder}</b> and used from there. Everyone you accept can then start it from that folder.
          </ConfirmDialog>)}
      </div>)
  }

  // ---- shared
  const owner = !!share.isOwner
  const members = share.members ?? []
  const requests = share.requests ?? []
  const mine = share.perms
  const setPerm = (uid: string, current: SharePerms, key: keyof SharePerms, on: boolean) => run(() => window.api.share.setMember(s.id, uid, { ...current, [key]: on }))
  return (
    <div className="shr">
      <div className="shr-card">
        <span className="shr-ico"><ShieldCheck size={22} /></span>
        <div className="shr-txt">
          <h3>{owner ? 'You share this server' : share.membership === 'member' ? 'You are a member' : share.membership === 'pending' ? 'Waiting for the owner' : 'No access'}</h3>
          <p>Owner <b>{share.owner?.name}</b>{share.lock?.live ? <> · running on <b>{share.lock.mine ? 'this PC' : `${share.lock.holder}'s PC`}</b></> : ' · not running'}</p>
          {share.membership === 'pending' && <p>Your request was sent. When the owner accepts it, the buttons on this page start working.</p>}
          {share.membership === 'none' && <p>The owner removed you, or has not accepted you yet. Leave and join again to ask once more.</p>}
          {mine && (owner || share.membership === 'member') && (
            <div className="shr-chips">{PERM_ROWS.map(r => <span key={r.key} className={mine[r.key] ? 'on' : ''}>{r.label}</span>)}</div>)}
          {share.folder && <small className="shr-path" title={share.folder}>{share.folder}</small>}
        </div>
        <div className="shr-act">
          <button className={ghostBtn + ' flex items-center gap-1.5'} onClick={() => void window.api.servers.openFolder(s.id)}><FolderOpen size={14} /> Open folder</button>
          {owner
            ? <button className={ghostBtn + ' flex items-center gap-1.5'} disabled={busy || state !== 'stopped'} onClick={() => setAsk({ kind: 'unshare' })}><Trash2 size={14} /> Stop sharing</button>
            : <button className={ghostBtn + ' flex items-center gap-1.5'} disabled={busy || state !== 'stopped'} onClick={() => setAsk({ kind: 'leave' })}><LogOut size={14} /> Leave</button>}
        </div>
      </div>
      {err && <p role="alert" className="text-sm text-red-300">{err}</p>}

      {owner && requests.length > 0 && (
        <section className="shr-sec" aria-label="Requests">
          <h4>Requests <span>{requests.length}</span></h4>
          {requests.map(r => (
            <div key={r.uid} className="shr-row">
              <div className="shr-who"><b>{r.name}</b><small>UID {short(r.uid)}</small></div>
              <div className="shr-btns">
                <button className="btn-green flex items-center gap-1.5" disabled={busy} onClick={() => void run(() => window.api.share.setMember(s.id, r.uid, DEFAULTS), `${r.name} accepted`)}><UserCheck size={14} /> Accept</button>
                <button className={ghostBtn + ' flex items-center gap-1.5'} disabled={busy} onClick={() => void run(() => window.api.share.removeMember(s.id, r.uid), 'Request declined')}><UserX size={14} /> Decline</button>
              </div>
            </div>))}
        </section>)}

      {owner && (
        <section className="shr-sec" aria-label="Members">
          <h4>Members <span>{members.length}</span></h4>
          {members.length === 0 && <p className="shr-none">Nobody has joined yet. Accepted players show up here with what they may do.</p>}
          {members.map(m => (
            <div key={m.uid} className="shr-member">
              <div className="shr-row">
                <div className="shr-who"><b>{m.name}</b><small>UID {short(m.uid)}</small></div>
                <button className={ghostBtn + ' flex items-center gap-1.5'} disabled={busy} onClick={() => setAsk({ kind: 'remove', uid: m.uid, name: m.name })}><UserMinus size={14} /> Remove</button>
              </div>
              <div className="shr-perms">
                {PERM_ROWS.map(r => (
                  <label key={r.key} className="shr-perm" title={r.help}>
                    <span>{r.label}</span>
                    <Toggle on={!!m.perms[r.key]} label={`${m.name}: ${r.label}`} onChange={on => void setPerm(m.uid, m.perms, r.key, on)} />
                  </label>))}
              </div>
            </div>))}
        </section>)}

      <p className="shr-note">The launcher checks these rules before every action. The files are ordinary files in a folder, so anyone who can open that folder could change them by hand: share it with people you trust. Your sync app needs a few seconds to pass changes along, so a Stop or Restart from another PC can take that long to arrive.</p>

      {ask?.kind === 'remove' && (
        <ConfirmDialog title="Remove this player?" icon={<UserMinus />} subject={ask.name} confirmLabel="Yes, remove" cancelLabel="No, keep them" busy={busy} onCancel={() => setAsk(null)}
          onConfirm={() => { const u = ask.uid; setAsk(null); void run(() => window.api.share.removeMember(s.id, u), 'Player removed') }}>
          They can no longer start, stop or change this server. They can ask to join again.
        </ConfirmDialog>)}
      {ask?.kind === 'leave' && (
        <ConfirmDialog title="Leave this shared server?" icon={<LogOut />} subject={s.name} confirmLabel="Yes, leave" cancelLabel="No, stay" busy={busy} onCancel={() => setAsk(null)}
          onConfirm={() => { setAsk(null); void run(() => window.api.share.leave(s.id), 'Left the server') }}>
          It is taken off this PC's list. The shared folder and its files stay as they are.
        </ConfirmDialog>)}
      {ask?.kind === 'unshare' && (
        <ConfirmDialog title="Stop sharing this server?" icon={<Trash2 />} subject={s.name} confirmLabel="Yes, stop sharing" cancelLabel="No, keep sharing" busy={busy} onCancel={() => setAsk(null)}
          onConfirm={() => { setAsk(null); void run(() => window.api.share.unshare(s.id), 'Sharing stopped') }}>
          The member list and permissions are deleted. The server and its worlds stay in the folder, and it becomes yours alone again.
        </ConfirmDialog>)}
    </div>
  )
}
