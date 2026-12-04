import { useEffect, useState } from 'react'

/** A friend you added by Minecraft name. Until PvpRac servers launch the list is kept on this device only. */
export interface Friend { name: string; added: number }

const KEY = 'pvprac-friends-v1'
const subs = new Set<() => void>()

function read(): Friend[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((f): f is Friend => !!f && typeof f.name === 'string' && typeof f.added === 'number') : []
  } catch { return [] }
}
function write(list: Friend[]) {
  try { localStorage.setItem(KEY, JSON.stringify(list)) } catch { /* storage unavailable */ }
  subs.forEach(f => f())
}

export const NAME_RE = /^[A-Za-z0-9_]{3,16}$/

/** Adds a friend; returns an error message, or '' when it worked. */
export function addFriend(raw: string): string {
  const name = raw.trim().replace(/^@/, '')
  if (!name) return 'Type a Minecraft name first.'
  if (!NAME_RE.test(name)) return 'Names are 3-16 letters, numbers or underscores.'
  const list = read()
  if (list.some(f => f.name.toLowerCase() === name.toLowerCase())) return `${name} is already your friend.`
  if (list.length >= 100) return 'Your friends list is full (100).'
  write([{ name, added: Date.now() }, ...list])
  return ''
}

export function removeFriend(name: string) { write(read().filter(f => f.name !== name)) }

export function useFriends(): Friend[] {
  const [list, setList] = useState<Friend[]>(read)
  useEffect(() => { const f = () => setList(read()); subs.add(f); return () => { subs.delete(f) } }, [])
  return list
}
