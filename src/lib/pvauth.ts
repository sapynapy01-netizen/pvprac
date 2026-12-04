import { useEffect, useState } from 'react'

/** The PvpRac account: sign-in goes through Supabase (public project URL and publishable key; no secret lives in the launcher). */
export const SUPABASE_URL = 'https://pmgfhsiphcruakgahwno.supabase.co'
export const SUPABASE_KEY = 'sb_publishable_q2ieNhnAZ-h1PL_6wla7dA_FMPHGsBG'

export type Provider = 'google' | 'discord'
export interface PvUser { id: string; email: string; name: string; provider: string }
interface Session { access_token: string; refresh_token: string; expires_at: number; user: PvUser }

const KEY = 'pvprac-session-v1'
const subs = new Set<() => void>()

function read(): Session | null {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return v && v.user && typeof v.access_token === 'string' ? v as Session : null } catch { return null }
}
const emit = () => subs.forEach(f => f())

export const getPvUser = (): PvUser | null => read()?.user ?? null

let refreshing: Promise<boolean> | null = null
/** Gets a fresh access token with the refresh token (one request at a time). Returns false when the session could not be renewed. */
export function refreshSession(): Promise<boolean> {
  if (refreshing) return refreshing
  refreshing = (async () => {
    const s = read(); if (!s?.refresh_token) return false
    try {
      const r = await window.api.pvapi.refresh(SUPABASE_URL, SUPABASE_KEY, s.refresh_token)
      const b = r.body as { access_token?: string; refresh_token?: string; expires_in?: number } | null
      if (r.status === 200 && b?.access_token) {
        try { localStorage.setItem(KEY, JSON.stringify({ ...s, access_token: b.access_token, refresh_token: b.refresh_token ?? s.refresh_token, expires_at: Date.now() + (b.expires_in ?? 3600) * 1000 })) } catch { /* storage unavailable */ }
        return true
      }
      if (r.status === 400 || r.status === 401 || r.status === 403) { signOut(); return false }   // the sign-in is no longer valid: sign in again
      return false
    } catch { return false }   // offline: keep the session and try later
  })().finally(() => { refreshing = null })
  return refreshing
}
/** The access token for the project's REST API, renewed first when it is about to run out. */
export async function accessToken(): Promise<string | null> {
  const s = read(); if (!s) return null
  if (s.expires_at - Date.now() < 60_000) await refreshSession()
  return read()?.access_token ?? null
}
export function subscribePv(f: () => void) { subs.add(f); return () => { subs.delete(f) } }
export function usePvUser(): PvUser | null {
  const [u, setU] = useState<PvUser | null>(() => getPvUser())
  useEffect(() => { const f = () => setU(getPvUser()); subs.add(f); return () => { subs.delete(f) } }, [])
  return u
}

export function signOut() { try { localStorage.removeItem(KEY) } catch { /* storage unavailable */ } emit() }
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
    try { localStorage.setItem(KEY, JSON.stringify({ access_token: r.access_token, refresh_token: r.refresh_token ?? '', expires_at: Date.now() + (r.expires_in ?? 3600) * 1000, user })) } catch { /* storage unavailable */ }
    emit()
    return user
  })()
  void window.api.openExternal(url)
  return { url, done }
}
