import { useSyncExternalStore } from 'react'
import type { PublicAccount } from '@shared/types'
import { getPvUser, setSessionScope, subscribePv, type PvUser } from './pvauth'

/** Who owns the coins, cosmetics and quest progress on screen: the signed-in PvpRac account, never the Minecraft name.
 *  - A PvpRac account is linked to ONE Minecraft account (IGN) at a time. On that IGN it has its coins and items.
 *  - To use it on another IGN, press "Transfer to this IGN" in the PvpRac account window: the account moves, its coins and items go with it.
 *  - An IGN can belong to only one PvpRac account on this PC.
 *  Everything is stored on this device until PvpRac has servers, so this is enforced per PC, not across PCs. */
export type Access = 'account' | 'locked' | 'none'
export type Why = 'signin' | 'other-ign' | 'taken' | 'unlinked' | null
export interface Identity {
  account: PublicAccount | null; pv: PvUser | null; key: string | null; access: Access; why: Why
  /** The IGN this PvpRac account is linked to. */ boundName: string | null
  /** For "taken": the PvpRac account that owns the selected IGN. */ takenBy: string | null
}

const NONE: Identity = { account: null, pv: null, key: null, access: 'none', why: null, boundName: null, takenBy: null }
const BINDS = 'pvprac-ign-v1'
const RELEASED = 'pvprac-released-v1'   // PvpRac accounts that let go of their Minecraft name on purpose: they are not linked again until they transfer
const OLD_LINKS = 'pvprac-links-v1'   // 0.9.17 and older: Discord links. Only read once to bring their coins and items along.
interface Bind { id: string; uuid: string; name: string; by: string }
type Binds = Record<string, Bind>

function readBinds(): Binds {
  try { const v = JSON.parse(localStorage.getItem(BINDS) ?? '{}') as unknown; return v && typeof v === 'object' ? v as Binds : {} } catch { return {} }
}
let binds: Binds = readBinds()
const readReleased = (): Record<string, true> => { try { const v = JSON.parse(localStorage.getItem(RELEASED) ?? '{}') as unknown; return v && typeof v === 'object' ? v as Record<string, true> : {} } catch { return {} } }
const setReleased = (pvId: string, on: boolean) => { const r = readReleased(); if (on) r[pvId] = true; else delete r[pvId]; try { localStorage.setItem(RELEASED, JSON.stringify(r)) } catch { /* storage unavailable */ } }
let accounts: PublicAccount[] = []
let selected: PublicAccount | null = null
let current: Identity = NONE
const subs = new Set<() => void>()
const emit = () => subs.forEach(f => f())
const saveBinds = () => { try { localStorage.setItem(BINDS, JSON.stringify(binds)) } catch { /* storage unavailable */ } }

/** Stores register a function that moves everything saved under one identity key to another. */
const migrators: Array<(from: string, to: string) => void> = []
export const onMigrate = (fn: (from: string, to: string) => void) => { migrators.push(fn) }

const ownerOf = (accountId: string, exceptPv?: string): [string, Bind] | null =>
  Object.entries(binds).find(([pvId, b]) => b.id === accountId && pvId !== exceptPv && accounts.some(a => a.id === b.id)) ?? null
const hasData = (key: string) => { try { for (let i = 0; i < localStorage.length; i++) if (localStorage.key(i)?.endsWith(`:${key}`)) return true } catch { /* ignore */ } return false }

/** The first time a PvpRac account takes an IGN, whatever that IGN already had (its Microsoft id, or a Discord id linked in older versions) moves to the account. */
function bringAlong(pvId: string, acc: PublicAccount) {
  const to = `pv:${pvId}`
  const from: string[] = []
  try { const old = JSON.parse(localStorage.getItem(OLD_LINKS) ?? '{}') as Record<string, { id?: string }>; const d = old[acc.id]?.id; if (d) from.push(`dc:${d}`) } catch { /* ignore */ }
  if (acc.type === 'msa') from.push(`msa:${acc.uuid}`)
  for (const f of from) if (hasData(f)) for (const m of migrators) { try { m(f, to) } catch { /* keep going */ } }
}

function ensureBound() {
  const pv = getPvUser(); if (!pv || !selected) return
  const b = binds[pv.id]
  if (b && accounts.some(a => a.id === b.id)) {
    if (b.id === selected.id && (b.name !== selected.name || b.uuid !== selected.uuid || b.by !== pv.name)) { binds = { ...binds, [pv.id]: { id: selected.id, uuid: selected.uuid, name: selected.name, by: pv.name } }; saveBinds() }
    return
  }
  // First sign-in (or its IGN was removed from the launcher): the account takes the selected IGN, unless another PvpRac account already has it.
  if (readReleased()[pv.id] || ownerOf(selected.id, pv.id)) return
  binds = { ...binds, [pv.id]: { id: selected.id, uuid: selected.uuid, name: selected.name, by: pv.name } }; saveBinds()
  bringAlong(pv.id, selected)
}

function resolve(account: PublicAccount | null): Identity {
  const pv = getPvUser()
  if (!account) return { ...NONE, pv }
  if (!pv) return { account, pv: null, key: null, access: 'locked', why: 'signin', boundName: null, takenBy: null }
  const b = binds[pv.id]
  if (b && b.id === account.id) return { account, pv, key: `pv:${pv.id}`, access: 'account', why: null, boundName: b.name, takenBy: null }
  if (b && accounts.some(a => a.id === b.id)) return { account, pv, key: null, access: 'locked', why: 'other-ign', boundName: accounts.find(a => a.id === b.id)?.name ?? b.name, takenBy: null }
  const o = ownerOf(account.id, pv.id)
  return { account, pv, key: null, access: 'locked', why: o ? 'taken' : 'unlinked', boundName: null, takenBy: o ? o[1].by : null }
}
const sig = (i: Identity) => `${i.account?.id}|${i.account?.name}|${i.pv?.id}|${i.key}|${i.access}|${i.why}|${i.boundName}|${i.takenBy}`

function recompute() {
  ensureBound()
  const next = resolve(selected)
  if (sig(next) === sig(current)) return
  current = next; emit()
}

/** Called by the app whenever the Minecraft accounts or the selected account change. */
export function setActiveAccount(account: PublicAccount | null, all: PublicAccount[]) { accounts = all; selected = account; setSessionScope(account?.id ?? ''); recompute() }
subscribePv(recompute)

export const getActive = () => current
export const subscribeIdentity = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
export const useIdentity = (): Identity => useSyncExternalStore(subscribeIdentity, getActive)

/** The IGN the signed-in PvpRac account is linked to (null when signed out or not linked yet). */
export function linkedIgn(): { id: string; name: string } | null {
  const pv = getPvUser(); const b = pv ? binds[pv.id] : null
  return b && accounts.some(a => a.id === b.id) ? { id: b.id, name: accounts.find(a => a.id === b.id)?.name ?? b.name } : null
}
/** The Minecraft account (with its UUID) the signed-in PvpRac account is linked to, whichever account is selected right now. */
export function linkedAccount(): PublicAccount | null {
  const pv = getPvUser(); const b = pv ? binds[pv.id] : null
  return b ? accounts.find(a => a.id === b.id) ?? null : null
}
/** Which PvpRac account (by name) owns a Minecraft account on this PC, if it is not the signed-in one. */
export function takenByOther(accountId: string): string | null { const pv = getPvUser(); const o = ownerOf(accountId, pv?.id); return o ? o[1].by : null }

export type TransferResult = 'ok' | 'taken' | 'noaccount' | 'signin'
/** "Transfer to this IGN": the signed-in PvpRac account (with its coins and items) moves to another Minecraft account. */
export function transferTo(accountId: string): TransferResult {
  const pv = getPvUser(); if (!pv) return 'signin'
  const acc = accounts.find(a => a.id === accountId); if (!acc) return 'noaccount'
  if (ownerOf(acc.id, pv.id)) return 'taken'
  binds = { ...binds, [pv.id]: { id: acc.id, uuid: acc.uuid, name: acc.name, by: pv.name } }; saveBinds(); setReleased(pv.id, false)
  recompute(); emit()
  return 'ok'
}

/** "Release claim": the signed-in PvpRac account lets go of its Minecraft name. Its coins and items stay on the account until it is transferred to a name again. */
export function releaseLink(): boolean {
  const pv = getPvUser(); if (!pv || !binds[pv.id]) return false
  const { [pv.id]: _gone, ...rest } = binds; void _gone
  binds = rest; saveBinds(); setReleased(pv.id, true)
  recompute(); emit()
  return true
}

/** The data that existed before accounts owned their own items (0.9.4 and older) goes to the first account that unlocks, once. */
export function claimLegacy(key: string): boolean {
  try {
    const owner = localStorage.getItem('pvprac-legacy-owner')
    if (!owner) { localStorage.setItem('pvprac-legacy-owner', key); return true }
    return owner === key
  } catch { return false }
}
/** The old data follows its owner when the owner moves to another key. */
export function moveLegacy(from: string, to: string) {
  try { if (localStorage.getItem('pvprac-legacy-owner') === from) localStorage.setItem('pvprac-legacy-owner', to) } catch { /* storage unavailable */ }
}
