// Test doubles: an in-memory Firestore with the same methods the routes use, and Google's signing keys for Firebase ID tokens.
import { Ts, PreconditionFailed, type Data, type Doc, type Write } from '../src/firestore.ts'
import { b64u, signJwt } from '../src/util.ts'

export class FakeFs {
  docs = new Map<string, Data>()
  versions = new Map<string, number>()
  reads = 0
  commits = 0
  project = 'babson-radio'
  sa = { client_email: 'svc@babson-radio.iam.gserviceaccount.com', private_key: '', project_id: 'babson-radio' }
  private cryptoKey: Promise<CryptoKey> | null = null
  key() { return (this.cryptoKey ??= crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, false, ['sign']).then(k => (k as CryptoKeyPair).privateKey)) }
  newId() { return 'id' + Math.random().toString(36).slice(2, 12).padEnd(10, 'x') + 'AAAAAAAA' }
  seed(path: string, data: Data) { this.docs.set(path, data); this.versions.set(path, 1) }
  private doc(path: string): Doc | null {
    const d = this.docs.get(path)
    return d ? { id: path.split('/').pop()!, path, data: d, updateTime: String(this.versions.get(path) ?? 1), get: k => d[k] } : null
  }
  async get(path: string) { this.reads++; return this.doc(path) }
  async getAll(paths: string[]) { this.reads++; return paths.map(p => this.doc(p)) }
  async add(collection: string, data: Data) { const id = this.newId(); this.seed(`${collection}/${id}`, data); return id }
  async query(q: { from: string; where?: { field: string; op: string; value: unknown }[]; orderBy?: { field: string; desc?: boolean }; limit?: number }) {
    this.reads++
    const ms = (v: unknown) => (v instanceof Ts ? v.ms : v)
    let rows = [...this.docs.keys()].filter(p => p.startsWith(q.from + '/') && p.split('/').length === 2).map(p => this.doc(p)!)
    for (const w of q.where ?? []) {
      rows = rows.filter(d => {
        const v = ms(d.get(w.field)), t = ms(w.value)
        if (w.op === 'EQUAL') return v === t
        if (w.op === 'GREATER_THAN') return (v as number) > (t as number)
        if (w.op === 'GREATER_THAN_OR_EQUAL') return (v as number) >= (t as number)
        if (w.op === 'LESS_THAN') return (v as number) < (t as number)
        if (w.op === 'ARRAY_CONTAINS') return Array.isArray(v) && v.includes(t)
        return true
      })
    }
    if (q.orderBy) { const f = q.orderBy.field, s = q.orderBy.desc ? -1 : 1; rows.sort((a, b) => (((ms(a.get(f)) as number) ?? 0) - ((ms(b.get(f)) as number) ?? 0)) * s) }
    return q.limit ? rows.slice(0, q.limit) : rows
  }
  async commit(writes: Write[]) {
    this.commits++
    for (const w of writes) {
      const cur = this.docs.get(w.path)
      if (w.del) { if (w.mustExist && !cur) throw new PreconditionFailed('missing'); this.docs.delete(w.path); continue }
      if (w.mustNotExist && cur) throw new PreconditionFailed('exists')
      if (w.mustExist && !cur) throw new PreconditionFailed('missing')
      if (w.updateTime && String(this.versions.get(w.path)) !== w.updateTime) throw new PreconditionFailed('changed')
      let next: Data = w.set ? { ...w.set } : { ...(cur ?? {}), ...(w.merge ?? {}) }
      for (const f of w.remove ?? []) delete next[f]
      for (const [f, n] of Object.entries(w.inc ?? {})) next[f] = (Number(next[f]) || 0) + n
      for (const [f, vals] of Object.entries(w.union ?? {})) next[f] = [...new Set([...((next[f] as unknown[]) ?? []), ...vals])]
      this.docs.set(w.path, next); this.versions.set(w.path, (this.versions.get(w.path) ?? 0) + 1)
    }
  }
}
export interface TestKeys { kid: string; priv: CryptoKey; jwks: { keys: (JsonWebKey & { kid: string })[] } }
export async function makeKeys(kid = 'k1'): Promise<TestKeys> {
  const kp = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']) as CryptoKeyPair
  const jwk = await crypto.subtle.exportKey('jwk', kp.publicKey)
  return { kid, priv: kp.privateKey, jwks: { keys: [{ ...jwk, kid, alg: 'RS256', use: 'sig' }] } }
}
export async function idToken(k: TestKeys, claims: Record<string, unknown>, now = Date.now(), project = 'babson-radio'): Promise<string> {
  const s = Math.floor(now / 1000)
  return signJwt(k.priv, { alg: 'RS256', kid: k.kid, typ: 'JWT' }, { aud: project, iss: `https://securetoken.google.com/${project}`, iat: s - 10, auth_time: s - 10, exp: s + 3000, sub: 'u1', ...claims })
}
/** A fetch that answers Google's key list and passes everything else to `rest`. */
export const keyFetcher = (k: TestKeys, rest: (req: Request | string, init?: RequestInit) => Promise<Response>): typeof fetch =>
  (async (input: Request | string | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    if (url.includes('service_accounts/v1/jwk')) return new Response(JSON.stringify(k.jwks), { headers: { 'cache-control': 'public, max-age=20000' } })
    return rest(input as Request | string, init)
  }) as typeof fetch
export { b64u }
