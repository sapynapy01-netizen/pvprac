import { useSyncExternalStore } from 'react'
import type { DiscordUser, PublicAccount } from '@shared/types'

/** Who owns the coins, cosmetics and quest progress on screen.
 *  - A Microsoft account owns them on its own (identity = its UUID); nothing extra is needed.
 *  - An offline ("cracked") account owns nothing until a Discord account is linked to it; the items then belong to that Discord
 *    account, so another offline account on the same PC never sees them.
 *  Everything is stored on this device until PvpRac has servers. */
export type Access = 'premium' | 'linked' | 'locked' | 'none'
export interface Identity { account: PublicAccount | null; key: string | null; access: Access; discord: DiscordUser | null }

const NONE: Identity = { account: null, key: null, access: 'none', discord: null }
const LINKS = 'pvprac-links-v1'
type Links = Record<string, DiscordUser>

function readLinks(): Links {
  try { const v = JSON.parse(localStorage.getItem(LINKS) ?? '{}') as unknown; return v && typeof v === 'object' ? v as Links : {} } catch { return {} }
}
let links: Links = readLinks()
let accounts: PublicAccount[] = []
let current: Identity = NONE
const subs = new Set<() => void>()
const emit = () => subs.forEach(f => f())

function resolve(account: PublicAccount | null): Identity {
  if (!account) return NONE
  const discord = links[account.id] ?? null
  if (account.type === 'msa') return { account, key: `msa:${account.uuid}`, access: 'premium', discord }
  return discord ? { account, key: `dc:${discord.id}`, access: 'linked', discord } : { account, key: null, access: 'locked', discord: null }
}
const sig = (i: Identity) => `${i.account?.id}|${i.account?.type}|${i.account?.uuid}|${i.account?.name}|${i.key}|${i.discord?.id}|${i.discord?.username}`

/** Called by the app whenever the signed-in accounts or the selected account change. */
export function setActiveAccount(account: PublicAccount | null, all: PublicAccount[]) {
  accounts = all
  const next = resolve(account)
  if (sig(next) === sig(current)) return
  current = next; emit()
}

export const getActive = () => current
export const subscribeIdentity = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
export const useIdentity = (): Identity => useSyncExternalStore(subscribeIdentity, getActive)

function save() { try { localStorage.setItem(LINKS, JSON.stringify(links)) } catch { /* storage unavailable */ } }
const refresh = (accountId: string) => { if (current.account?.id === accountId) { current = resolve(current.account); emit() } }

export type LinkResult = { ok: true; user: DiscordUser } | { ok: false; reason: 'closed' | 'taken' | 'noaccount'; by?: string }

/** Links the Discord account that is signed in to the Discord app on this PC. No login window and no token are involved,
 *  so this shows which account is on this PC, it is not proof of who is at the keyboard. */
export async function linkDiscord(accountId: string): Promise<LinkResult> {
  const acc = accounts.find(a => a.id === accountId)
  if (!acc) return { ok: false, reason: 'noaccount' }
  let u: DiscordUser | null = null
  try { u = await window.api.discord.user() } catch { u = null }
  if (!u) return { ok: false, reason: 'closed' }
  if (acc.type === 'offline') {
    // One Discord account belongs to one offline account on this PC, so a second offline account cannot take its items.
    const other = accounts.find(a => a.id !== acc.id && a.type === 'offline' && links[a.id]?.id === u!.id)
    if (other) return { ok: false, reason: 'taken', by: other.name }
  }
  links = { ...links, [accountId]: u }; save(); refresh(accountId)
  return { ok: true, user: u }
}

/** Removes the link. An offline account is locked again (its items stay saved under the Discord account and come back when it is linked again). */
export function unlinkDiscord(accountId: string) {
  const { [accountId]: _gone, ...rest } = links
  void _gone
  links = rest; save(); refresh(accountId)
}

/** The data that existed before accounts owned their own items (0.9.4 and older) goes to the first account that unlocks, once. */
export function claimLegacy(key: string): boolean {
  try {
    const owner = localStorage.getItem('pvprac-legacy-owner')
    if (!owner) { localStorage.setItem('pvprac-legacy-owner', key); return true }
    return owner === key
  } catch { return false }
}
