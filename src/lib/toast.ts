import { useEffect, useState } from 'react'

let current = ''
let timer: ReturnType<typeof setTimeout> | undefined
const subs = new Set<(m: string) => void>()

/** Shows a short message in the bottom-right corner. */
export function toast(message: string) {
  current = message
  subs.forEach(f => f(current))
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => { current = ''; subs.forEach(f => f('')) }, 3300)
}

export function useToast() {
  const [m, setM] = useState(current)
  useEffect(() => { subs.add(setM); return () => { subs.delete(setM) } }, [])
  return m
}
