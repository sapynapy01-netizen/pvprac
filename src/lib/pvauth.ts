import { useEffect, useState } from 'react'

/** The PvpRac account: sign-in goes through Supabase (public project URL and publishable key; no secret lives in the launcher). */
export const SUPABASE_URL = 'https://pmgfhsiphcruakgahwno.supabase.co'
export const SUPABASE_KEY = 'sb_publishable_q2ieNhnAZ-h1PL_6wla7dA_FMPHGsBG'

export type Provider = 'google' | 'discord'
export interface PvUser { id: string; email: string; name: string; provider: string }
interface Session { access_token: string; refresh_token: string; expires_at: number; user: PvUser }

/** Every Minecraft account has its own PvpRac account (its own sign-in, coins and friends). `scope` is the Minecraft account in use. */
const LEGACY = 'pvprac-session-v1'   // 0.9.21 and older: one sign-in for the whole launcher
const PREFIX = 'pvprac-session-v2:'
let scope = ''
const KEY_NOW = () => (scope ? PREFIX + scope : LEGACY)
const subs = new Set<() => void>()

function parse(raw: string | null): Session | null {
  try { const v = JSON.parse(raw ?? 'null'); return v && v.user && typeof v.access_token === 'string' ? v as Session : null } catch { return null }
}
function read(): Session | null { try { return parse(localStorage.getItem(KEY_NOW())) } catch { return null } }
function write(s: Session | null) { try { if (s) localStorage.setItem(KEY_NOW(), JSON.stringify(s)); else localStorage.removeItem(KEY_NOW()) } catch { /* storage unavailable */ } }
const emit = () => subs.forEach(f => f())

/** The launcher tells us which Minecraft account is in use; the PvpRac sign-in follows it. An old single sign-in moves to the account it was linked to. */
export function setSessionScope(id: string) {
  if (id === scope) return
  scope = id
  try {
    const old = parse(localStorage.getItem(LEGACY))
    if (old && id) {
      const binds = JSON.parse(localStorage.getItem('pvprac-ign-v1') ?? '{}') as Record<string, { id?: string }>
      const bound = binds[old.user.id]?.id
      if (!bound || bound === id) { if (!localStorage.getItem(PREFIX + id)) localStorage.setItem(PREFIX + id, JSON.stringify(old)); localStorage.removeItem(LEGACY) }
    }
  } catch { /* storage unavailable */ }
  emit()
}
export const getPvUser = (): PvUser | null => read()?.user ?? null

export function subscribePv(f: () => void) { subs.add(f); return () => { subs.delete(f) } }
export function usePvUser(): PvUser | null {
  const [u, setU] = useState<PvUser | null>(() => getPvUser())
  useEffect(() => { const f = () => setU(getPvUser()); subs.add(f); return () => { subs.delete(f) } }, [])
  return u
}

export function signOut() { write(null); emit() }
/** Asks the app to open the PvpRac account window (used by the "sign in" prompts on Store, Rewards and Wardrobe). */
export const openSignInDialog = () => window.dispatchEvent(new Event('pvprac:signin'))

let attempt = 0
export function cancelSignIn() { attempt++; void window.api.pvauth.cancel().catch(() => undefined) }

/** Starts a sign-in: opens the browser and returns the sign-in link right away (so it can be copied if the tab gets closed) and a promise that
 *  finishes when the browser comes back. Throws a readable message on failure or cancel. */
export async function beginSignIn(provider: Provider): Promise<{ url: string; done: Promise<PvUser> }> {
  const mine = ++attempt
  const s = await window.api.pvauth.start()
  const qs = new URLSearchParams({ provider, redirect_to: `http://127.0.0.1:${s.port}/callback`, code_challenge: s.challenge, code_challenge_method: 's256' })
  const url = `${SUPABASE_URL}/auth/v1/authorize?${qs.toString()}`
  const done = (async () => {
    const q = new URLSearchParams(await window.api.pvauth.wait())
    if (mine !== attempt) throw new Error('Sign-in cancelled.')
    const err = q.get('error_description') ?? q.get('error')
    if (err) throw new Error(err.replace(/\+/g, ' '))
    const code = q.get('code')
    if (!code) throw new Error('The sign-in did not come back with a code. Try again.')
    const r = await window.api.pvauth.exchange(SUPABASE_URL, SUPABASE_KEY, code, s.verifier) as {
      access_token?: string; refresh_token?: string; expires_in?: number
      user?: { id?: string; email?: string; user_metadata?: Record<string, string | undefined>; app_metadata?: { provider?: string } }
    }
    if (!r.access_token || !r.user?.id) throw new Error('Sign-in failed. Try again.')
    const m = r.user.user_metadata ?? {}
    const user: PvUser = { id: r.user.id, email: r.user.email ?? '', name: m.full_name ?? m.name ?? m.user_name ?? m.preferred_username ?? (r.user.email ?? 'Player').split('@')[0], provider: r.user.app_metadata?.provider ?? provider }
    write({ access_token: r.access_token, refresh_token: r.refresh_token ?? '', expires_at: Date.now() + (r.expires_in ?? 3600) * 1000, user })
    emit()
    return user
  })()
  void window.api.openExternal(url)
  return { url, done }
}
