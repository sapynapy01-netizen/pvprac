import { useEffect, useState } from 'react'

/** The PvpRac account: sign-in goes through Supabase (public project URL and publishable key; no secret lives in the launcher). */
export const SUPABASE_URL = 'https://pmgfhsiphcruakgahwno.supabase.co'
export const SUPABASE_KEY = 'sb_publishable_q2ieNhnAZ-h1PL_6wla7dA_FMPHGsBG'

export type Provider = 'google' | 'discord' | 'azure' | 'github'
export interface PvUser { email: string; name: string; provider: string }
interface Session { access_token: string; refresh_token: string; expires_at: number; user: PvUser }

const KEY = 'pvprac-session-v1'
const subs = new Set<() => void>()

function read(): Session | null {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return v && v.user && typeof v.access_token === 'string' ? v as Session : null } catch { return null }
}
const emit = () => subs.forEach(f => f())

export function usePvUser(): PvUser | null {
  const [u, setU] = useState<PvUser | null>(() => read()?.user ?? null)
  useEffect(() => { const f = () => setU(read()?.user ?? null); subs.add(f); return () => { subs.delete(f) } }, [])
  return u
}

export function signOut() { try { localStorage.removeItem(KEY) } catch { /* storage unavailable */ } emit() }

let attempt = 0
export function cancelSignIn() { attempt++; void window.api.pvauth.cancel().catch(() => undefined) }

/** Opens the browser for the provider and waits for the sign-in to come back. Throws a readable message on failure or cancel. */
export async function signInWith(provider: Provider): Promise<PvUser> {
  const mine = ++attempt
  const s = await window.api.pvauth.start()
  const qs = new URLSearchParams({ provider, redirect_to: `http://127.0.0.1:${s.port}/callback`, code_challenge: s.challenge, code_challenge_method: 's256' })
  if (provider === 'azure') qs.set('scopes', 'email')
  await window.api.openExternal(`${SUPABASE_URL}/auth/v1/authorize?${qs.toString()}`)
  const q = new URLSearchParams(await window.api.pvauth.wait())
  if (mine !== attempt) throw new Error('Sign-in cancelled.')
  const err = q.get('error_description') ?? q.get('error')
  if (err) throw new Error(err.replace(/\+/g, ' '))
  const code = q.get('code')
  if (!code) throw new Error('The sign-in did not come back with a code. Try again.')
  const r = await window.api.pvauth.exchange(SUPABASE_URL, SUPABASE_KEY, code, s.verifier) as {
    access_token?: string; refresh_token?: string; expires_in?: number
    user?: { email?: string; user_metadata?: Record<string, string | undefined>; app_metadata?: { provider?: string } }
  }
  if (!r.access_token || !r.user) throw new Error('Sign-in failed. Try again.')
  const m = r.user.user_metadata ?? {}
  const user: PvUser = { email: r.user.email ?? '', name: m.full_name ?? m.name ?? m.user_name ?? m.preferred_username ?? (r.user.email ?? 'Player').split('@')[0], provider: r.user.app_metadata?.provider ?? provider }
  try { localStorage.setItem(KEY, JSON.stringify({ access_token: r.access_token, refresh_token: r.refresh_token ?? '', expires_at: Date.now() + (r.expires_in ?? 3600) * 1000, user })) } catch { /* storage unavailable */ }
  emit()
  return user
}
