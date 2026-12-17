// Booth tokens, the same formats as babsonsound-web/lib/booth.ts (and the studio helper's helper.mjs), on WebCrypto.
import { b64u, fromUtf8, hex, hmac, same, unb64u, utf8 } from './util.ts'

export const TOKEN_TTL_MS = 15 * 60_000
export const NONCE_MAX_AGE_MS = 2 * 60_000
export const BYPASS_UID = 'studio-pc'

export interface BoothClaims { u: string; n: string; s: string; l: boolean; r?: boolean; x?: boolean; exp: number }

export async function signToken(secret: string, c: BoothClaims): Promise<string> {
  const body = b64u(JSON.stringify(c))
  return `${body}.${b64u(await hmac(secret, `ctl:${body}`))}`
}

async function parse(secret: string, token: string): Promise<BoothClaims | null> {
  const [body, sig, extra] = String(token || '').split('.')
  if (!body || !sig || extra !== undefined) return null
  let given: Uint8Array
  try { given = unb64u(sig) } catch { return null }
  if (!same(given, await hmac(secret, `ctl:${body}`))) return null
  try {
    const c = JSON.parse(fromUtf8(unb64u(body))) as BoothClaims
    return typeof c.exp === 'number' && typeof c.u === 'string' ? c : null
  } catch { return null }
}
export async function verifyToken(secret: string, token: string, now = Date.now()): Promise<BoothClaims | null> {
  const c = await parse(secret, token)
  return c && c.exp > now ? c : null
}
/** The claims of a token this site signed, even an expired one (the caller decides how old is too old). */
export const readToken = parse

export async function attestOk(secret: string, nonce: string, sig: string, now = Date.now()): Promise<boolean> {
  const m = /^(\d{12,14})\.[A-Za-z0-9]{8,64}$/.exec(nonce)
  if (!m || Math.abs(now - Number(m[1])) > NONCE_MAX_AGE_MS) return false
  if (!/^[0-9a-f]{64}$/.test(sig)) return false
  const given = new Uint8Array(32)
  for (let i = 0; i < 32; i++) given[i] = parseInt(sig.slice(i * 2, i * 2 + 2), 16)
  return same(given, await hmac(secret, `attest:${nonce}`))
}
export const attestSig = async (secret: string, nonce: string) => hex(await hmac(secret, `attest:${nonce}`))
/** The signature on text that passed the word filter; the helper only puts a typed title on the stream with it. */
export const cleanSig = async (secret: string, text: string) => hex(await hmac(secret, `clean:${text}`))
export { utf8 }
