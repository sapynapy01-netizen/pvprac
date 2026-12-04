/** The small amount of cryptography behind friends and chat. Nothing here talks to a server.
 *  - Every PvpRac account makes a key pair on this PC (ECDH P-256). The public half is shared with a friend request.
 *  - Two friends each combine their own private key with the other's public key and get the SAME secret. From it come the AES key that
 *    seals every message and the name of the private "room" the messages travel in. Nobody else can work either out.
 *  Messages are sealed with AES-GCM (encrypted and tamper-proof), so the relay in the middle only ever carries unreadable text. */

const enc = new TextEncoder(), dec = new TextDecoder()
const subtle = () => { if (!globalThis.crypto?.subtle) throw new Error('This PC cannot do the encryption chat needs.'); return globalThis.crypto.subtle }

export const b64 = (u: Uint8Array): string => { let s = ''; u.forEach(b => { s += String.fromCharCode(b) }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') }
export const unb64 = (s: string): Uint8Array => { const p = s.replace(/-/g, '+').replace(/_/g, '/'); const bin = atob(p + '='.repeat((4 - p.length % 4) % 4)); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u }
const hex = (u: ArrayBuffer | Uint8Array) => [...new Uint8Array(u instanceof Uint8Array ? u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) : u)].map(b => b.toString(16).padStart(2, '0')).join('')
export const sha256hex = async (s: string | Uint8Array): Promise<string> => hex(await subtle().digest('SHA-256', typeof s === 'string' ? enc.encode(s) : (s as unknown as ArrayBuffer)))
export const randomId = (n = 12): string => b64(globalThis.crypto.getRandomValues(new Uint8Array(n)))

export interface Identity { priv: JsonWebKey; pub: string }
export async function makeIdentity(): Promise<Identity> {
  const k = await subtle().generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])
  return { priv: await subtle().exportKey('jwk', k.privateKey), pub: b64(new Uint8Array(await subtle().exportKey('raw', k.publicKey))) }
}
/** A short stable name for a public key (a friend's id on this PC). */
export const fingerprint = async (pub: string): Promise<string> => (await sha256hex(pub)).slice(0, 24)

/** Where friend requests for a player are dropped: derived from their UID, so anyone who knows the UID can send them one. */
export const inboxTopic = async (uid: string): Promise<string> => `pvprac-i-${(await sha256hex(`pvprac-inbox-v1:${uid.toLowerCase()}`)).slice(0, 40)}`

export interface Pair { key: CryptoKey; topic: string }
export async function derivePair(me: Identity, theirPub: string): Promise<Pair> {
  const priv = await subtle().importKey('jwk', me.priv, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits'])
  const pub = await subtle().importKey('raw', unb64(theirPub) as BufferSource, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const bits = await subtle().deriveBits({ name: 'ECDH', public: pub }, priv, 256)
  const base = await subtle().importKey('raw', bits, 'HKDF', false, ['deriveKey', 'deriveBits'])
  const salt = enc.encode('pvprac-chat-v1')
  const key = await subtle().deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info: enc.encode('key') }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
  const t = await subtle().deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info: enc.encode('topic') }, base, 160)
  return { key, topic: `pvprac-c-${hex(t)}` }
}

export async function seal(key: CryptoKey, obj: unknown): Promise<string> {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12))
  const ct = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj))))
  const out = new Uint8Array(iv.length + ct.length); out.set(iv); out.set(ct, iv.length)
  return b64(out)
}
/** The message inside, or null when it was not sealed with this key (someone else's text, or damaged). */
export async function open(key: CryptoKey, text: string): Promise<unknown | null> {
  try {
    const u = unb64(text.trim()); if (u.length < 29) return null
    return JSON.parse(dec.decode(await subtle().decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, key, u.slice(12))))
  } catch { return null }
}

// ---------- files, voice messages and groups
const std = (u: Uint8Array): string => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s) }
const unstd = (s: string): Uint8Array => { const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u }
/** Plain base64 of bytes, for handing a file to the Rust side. */
export const bytesToB64 = std
export const b64ToBytes = unstd

/** Seals a file with a fresh key. The relay only ever gets `data`; the key travels inside the (sealed) chat message. */
export async function sealBytes(bytes: Uint8Array): Promise<{ data: Uint8Array; key: string }> {
  const raw = globalThis.crypto.getRandomValues(new Uint8Array(32))
  const key = await subtle().importKey('raw', raw, 'AES-GCM', false, ['encrypt'])
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12))
  const ct = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv }, key, bytes as unknown as ArrayBuffer))
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12)
  return { data: out, key: b64(raw) }
}
export async function openBytes(data: Uint8Array, keyB64: string): Promise<Uint8Array | null> {
  try {
    const key = await subtle().importKey('raw', unb64(keyB64) as unknown as ArrayBuffer, 'AES-GCM', false, ['decrypt'])
    return new Uint8Array(await subtle().decrypt({ name: 'AES-GCM', iv: data.slice(0, 12) }, key, data.slice(12)))
  } catch { return null }
}
export const fileTopic = (): string => `pvprac-f-${[...globalThis.crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('')}`

/** A group is one random key shared with its members (through their private friend rooms). The key also names the group's room. */
export const newGroupKey = (): string => b64(globalThis.crypto.getRandomValues(new Uint8Array(32)))
export async function groupPair(keyB64: string): Promise<Pair> {
  const key = await subtle().importKey('raw', unb64(keyB64) as unknown as ArrayBuffer, 'AES-GCM', false, ['encrypt', 'decrypt'])
  return { key, topic: `pvprac-g-${(await sha256hex(`pvprac-group-v1:${keyB64}`)).slice(0, 40)}` }
}
