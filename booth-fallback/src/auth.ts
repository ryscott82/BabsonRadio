// Firebase ID token check (RS256 on WebCrypto, Google's public keys cached for the max-age they are served with) and the access level.
import { computeAccess, type Access } from '../../babsonsound-web/lib/accessCore.ts'
import { Fs, type Doc } from './firestore.ts'
import { HttpError } from './http.ts'
import { b64u, fromUtf8, unb64u, utf8 } from './util.ts'

const JWK_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'

export interface Claims { uid: string; email?: string; email_verified?: boolean; graceUntil?: number; exp: number; [k: string]: unknown }

let keys: { at: number; maxAge: number; byKid: Map<string, CryptoKey> } | null = null

async function loadKeys(f: typeof fetch, now: number): Promise<Map<string, CryptoKey>> {
  if (keys && now - keys.at < keys.maxAge) return keys.byKid
  const r = await f(JWK_URL)
  if (!r.ok) throw new Error(`Google keys unavailable (${r.status})`)
  const maxAge = Number(/max-age=(\d+)/.exec(r.headers.get('cache-control') ?? '')?.[1] ?? 3600) * 1000
  const j = await r.json() as { keys: (JsonWebKey & { kid: string })[] }
  const byKid = new Map<string, CryptoKey>()
  for (const k of j.keys) byKid.set(k.kid, await crypto.subtle.importKey('jwk', k, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']))
  keys = { at: now, maxAge, byKid }
  return byKid
}
export const resetKeys = () => { keys = null }

const seen = new Map<string, Claims>()

/** Verifies a Firebase ID token: signature, aud and iss = the project, exp, iat, auth_time, sub. Throws HttpError 401. */
export async function verifyIdToken(token: string, project: string, now = Date.now(), f: typeof fetch = (...a) => fetch(...a)): Promise<Claims> {
  const bad = () => new HttpError(401, 'Your session expired. Please sign in again.')
  const hit = seen.get(token)
  if (hit && hit.exp * 1000 > now) return hit
  const parts = token.split('.')
  if (parts.length !== 3) throw bad()
  let head: { alg?: string; kid?: string }, c: Record<string, unknown>
  try { head = JSON.parse(fromUtf8(unb64u(parts[0]))); c = JSON.parse(fromUtf8(unb64u(parts[1]))) } catch { throw bad() }
  if (head.alg !== 'RS256' || !head.kid) throw bad()
  let key: CryptoKey | undefined
  try { key = (await loadKeys(f, now)).get(head.kid) } catch { throw new HttpError(503, 'Sign-in check is unavailable. Try again in a minute.', 'BR-SRV-008') }
  if (!key) throw bad()
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, unb64u(parts[2]), utf8(`${parts[0]}.${parts[1]}`))
  if (!ok) throw bad()
  const sec = Math.floor(now / 1000), skew = 300
  if (c.aud !== project || c.iss !== `https://securetoken.google.com/${project}`) throw bad()
  if (typeof c.exp !== 'number' || c.exp <= sec || typeof c.iat !== 'number' || c.iat > sec + skew) throw bad()
  if (typeof c.auth_time === 'number' && c.auth_time > sec + skew) throw bad()
  if (typeof c.sub !== 'string' || !c.sub || c.sub.length > 128) throw bad()
  const out: Claims = { ...c, uid: c.sub, exp: c.exp as number } as Claims
  if (seen.size > 200) seen.clear()
  seen.set(token, out)
  return out
}

export async function requireUser(req: Request, project: string, now = Date.now(), f?: typeof fetch): Promise<Claims> {
  const m = (req.headers.get('authorization') ?? '').match(/^Bearer (.+)$/i)
  if (!m) throw new HttpError(401, 'Sign in required.')
  return verifyIdToken(m[1], project, now, f)
}

const accessCache = new Map<string, { at: number; a: Access; doc: Doc | null }>()
export const forgetAccess = () => accessCache.clear()

/** Same rules as accessOf in lib/server/access.ts (the shared computeAccess). One Firestore read, cached ~45 s. An invite waiting for a first-time account is not claimed here; that happens on the site. */
export async function accessOf(fs: Fs, c: Claims, ownerEmails: string, now = Date.now()): Promise<{ access: Access; doc: Doc | null }> {
  const hit = accessCache.get(c.uid)
  if (hit && now - hit.at < 45_000) return { access: hit.a, doc: hit.doc }
  const doc = await fs.get(`users/${c.uid}`)
  const field = (k: string) => doc?.get(k)
  const { access } = computeAccess({
    uid: c.uid, tokenEmail: c.email, docEmail: field('email'), role: field('role'), emailVerified: c.email_verified === true, graceUntil: c.graceUntil,
    demo: field('demo') === true, field, owners: ownerEmails.split(',').map(s => s.trim().toLowerCase()).filter(Boolean), now,
  })
  if (accessCache.size > 500) accessCache.clear()
  accessCache.set(c.uid, { at: now, a: access, doc })
  return { access, doc }
}
export { b64u }
