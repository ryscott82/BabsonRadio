// Small WebCrypto helpers. No Node APIs: this runs on Cloudflare Workers (free plan, 10 ms CPU per request).
const te = new TextEncoder(), td = new TextDecoder()

export const utf8 = (s: string) => te.encode(s)
export const fromUtf8 = (b: ArrayBuffer | Uint8Array) => td.decode(b)

export function b64u(b: ArrayBuffer | Uint8Array | string): string {
  const u = typeof b === 'string' ? te.encode(b) : b instanceof Uint8Array ? b : new Uint8Array(b)
  let s = ''
  for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i])
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
export function unb64u(s: string): Uint8Array<ArrayBuffer> {
  const p = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)
  const bin = atob(p)
  const u = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i)
  return u
}
export const hex = (b: ArrayBuffer | Uint8Array) => [...(b instanceof Uint8Array ? b : new Uint8Array(b))].map(x => x.toString(16).padStart(2, '0')).join('')

const keyCache = new Map<string, Promise<CryptoKey>>()
function hmacKey(secret: string): Promise<CryptoKey> {
  let k = keyCache.get(secret)
  if (!k) { k = crypto.subtle.importKey('raw', te.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); keyCache.set(secret, k) }
  return k
}
export async function hmac(secret: string, msg: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(secret), te.encode(msg)))
}
/** Constant-time compare (the length is not secret). */
export function same(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  let d = 0
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]
  return d === 0
}
export const sameText = (a: string, b: string) => same(te.encode(a), te.encode(b))

/** PKCS8 PEM -> CryptoKey for RS256 signing. */
export function importPrivateKey(pem: string): Promise<CryptoKey> {
  const der = Uint8Array.from(atob(pem.replace(/-----[A-Z ]+-----/g, '').replace(/\s+/g, '')), c => c.charCodeAt(0))
  return crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'])
}
export async function signJwt(key: CryptoKey, header: object, claims: object): Promise<string> {
  const head = b64u(JSON.stringify(header)) + '.' + b64u(JSON.stringify(claims))
  return head + '.' + b64u(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, te.encode(head)))
}
