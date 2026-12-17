// A small Firestore REST client (fetch + WebCrypto only), with a service account kept as a Worker secret.
import { importPrivateKey, signJwt } from './util.ts'

export class Ts { ms: number; constructor(ms: number) { this.ms = ms } toMillis() { return this.ms } }
export const ts = (ms: number) => new Ts(ms)

export type Data = Record<string, unknown>
export interface Doc { id: string; path: string; data: Data; updateTime: string; get(k: string): unknown }

// ── value codec ──
export function enc(v: unknown): unknown {
  if (v === null || v === undefined) return { nullValue: null }
  if (v instanceof Ts) return { timestampValue: new Date(v.ms).toISOString() }
  if (typeof v === 'boolean') return { booleanValue: v }
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }
  if (typeof v === 'string') return { stringValue: v }
  if (Array.isArray(v)) return { arrayValue: { values: v.map(enc) } }
  return { mapValue: { fields: encFields(v as Data) } }
}
export function encFields(o: Data): Record<string, unknown> {
  const f: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(o)) if (v !== undefined) f[k] = enc(v)
  return f
}
export function dec(v: Record<string, unknown>): unknown {
  if ('nullValue' in v) return null
  if ('booleanValue' in v) return v.booleanValue
  if ('integerValue' in v) return Number(v.integerValue)
  if ('doubleValue' in v) return Number(v.doubleValue)
  if ('timestampValue' in v) return new Ts(Date.parse(String(v.timestampValue)))
  if ('stringValue' in v) return v.stringValue
  if ('arrayValue' in v) return (((v.arrayValue as { values?: Record<string, unknown>[] }).values) ?? []).map(dec)
  if ('mapValue' in v) return decFields((v.mapValue as { fields?: Record<string, Record<string, unknown>> }).fields ?? {})
  return null
}
export function decFields(f: Record<string, Record<string, unknown>>): Data {
  const o: Data = {}
  for (const [k, v] of Object.entries(f)) o[k] = dec(v)
  return o
}
const mk = (id: string, path: string, data: Data, updateTime: string): Doc => ({ id, path, data, updateTime, get: k => data[k] })

export interface Write {
  path: string
  /** Replace the whole document. */
  set?: Data
  /** Change only these top-level fields (creates the document if it is missing, unless mustExist). */
  merge?: Data
  /** Top-level fields to remove. */
  remove?: string[]
  /** Add to number fields, atomically (FieldValue.increment). */
  inc?: Record<string, number>
  /** Add elements to array fields if missing (FieldValue.arrayUnion). */
  union?: Record<string, unknown[]>
  /** Fields set to the server's clock. */
  serverTime?: string[]
  mustExist?: boolean
  mustNotExist?: boolean
  /** Fail if the document changed since this read (optimistic transaction). */
  updateTime?: string
  del?: boolean
}

export class PreconditionFailed extends Error {}
export class FsError extends Error { status: number; constructor(status: number, msg: string) { super(msg); this.status = status } }

export interface FsEnv { FIREBASE_SERVICE_ACCOUNT_JSON: string; FIREBASE_PROJECT_ID?: string }
interface Sa { client_email: string; private_key: string; project_id: string }

let tokenCache: { value: string; exp: number; email: string } | null = null
const GLOBAL = globalThis as unknown as { __fsKey?: Promise<CryptoKey> }

export class Fs {
  readonly sa: Sa
  readonly project: string
  private fetcher: typeof fetch
  constructor(env: FsEnv, fetcher: typeof fetch = (...a) => fetch(...a)) {
    this.fetcher = fetcher
    this.sa = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON) as Sa
    this.project = env.FIREBASE_PROJECT_ID || this.sa.project_id
  }
  private get root() { return `projects/${this.project}/databases/(default)/documents` }
  private url(suffix: string) { return `https://firestore.googleapis.com/v1/${suffix}` }

  async key(): Promise<CryptoKey> { return (GLOBAL.__fsKey ??= importPrivateKey(this.sa.private_key)) }

  /** An OAuth access token for Firestore, cached in a global for about 55 minutes. */
  async accessToken(now = Date.now()): Promise<string> {
    if (tokenCache && tokenCache.exp > now && tokenCache.email === this.sa.client_email) return tokenCache.value
    // A new isolate would pay for an RSA signature (a few ms of the 10 ms budget); the data center's cache lets the next one reuse the token.
    const shared = typeof caches !== 'undefined' ? (caches as unknown as { default?: Cache }).default : undefined
    const cacheKey = new Request(`https://fs-token.invalid/${encodeURIComponent(this.sa.client_email)}`)
    const hit = shared ? await shared.match(cacheKey).catch(() => undefined) : undefined
    if (hit) {
      const j = await hit.json().catch(() => null) as { v?: string; exp?: number } | null
      if (j?.v && (j.exp ?? 0) > now + 60_000) { tokenCache = { value: j.v, exp: j.exp!, email: this.sa.client_email }; return j.v }
    }
    const iat = Math.floor(now / 1000)
    const jwt = await signJwt(await this.key(), { alg: 'RS256', typ: 'JWT' }, {
      iss: this.sa.client_email, scope: 'https://www.googleapis.com/auth/datastore', aud: 'https://oauth2.googleapis.com/token', iat, exp: iat + 3600,
    })
    const r = await this.fetcher('https://oauth2.googleapis.com/token', {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: `grant_type=${encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')}&assertion=${jwt}`,
    })
    if (!r.ok) throw new FsError(r.status, 'Could not get a Google access token.')
    const j = await r.json() as { access_token: string }
    tokenCache = { value: j.access_token, exp: now + 55 * 60_000, email: this.sa.client_email }
    if (shared) await shared.put(cacheKey, new Response(JSON.stringify({ v: j.access_token, exp: tokenCache.exp }), { headers: { 'cache-control': 'max-age=3000' } })).catch(() => {})
    return j.access_token
  }

  private async call(suffix: string, body: unknown): Promise<Response> {
    const r = await this.fetcher(this.url(suffix), {
      method: 'POST', headers: { authorization: `Bearer ${await this.accessToken()}`, 'content-type': 'application/json' }, body: JSON.stringify(body),
    })
    return r
  }

  private toDoc(d: { name: string; fields?: Record<string, Record<string, unknown>>; updateTime?: string }): Doc {
    const path = d.name.split('/documents/')[1]
    return mk(path.split('/').pop()!, path, decFields(d.fields ?? {}), d.updateTime ?? '')
  }

  /** Several documents in one call. Missing ones come back as null, in the same order. */
  async getAll(paths: string[]): Promise<(Doc | null)[]> {
    if (!paths.length) return []
    const r = await this.call(`${this.root}:batchGet`, { documents: paths.map(p => `${this.root}/${p}`) })
    if (!r.ok) throw new FsError(r.status, `Firestore read failed (${r.status}).`)
    const rows = await r.json() as { found?: { name: string; fields?: Record<string, Record<string, unknown>>; updateTime?: string }; missing?: string }[]
    const by = new Map<string, Doc>()
    for (const row of rows) if (row.found) { const d = this.toDoc(row.found); by.set(d.path, d) }
    return paths.map(p => by.get(p) ?? null)
  }
  async get(path: string): Promise<Doc | null> { return (await this.getAll([path]))[0] }

  /** One structured query. `where` is AND-ed. */
  async query(q: { from: string; where?: { field: string; op: 'EQUAL' | 'GREATER_THAN' | 'GREATER_THAN_OR_EQUAL' | 'LESS_THAN' | 'ARRAY_CONTAINS'; value: unknown }[]; orderBy?: { field: string; desc?: boolean }; limit?: number }): Promise<Doc[]> {
    const filters = (q.where ?? []).map(w => ({ fieldFilter: { field: { fieldPath: w.field }, op: w.op, value: enc(w.value) } }))
    const sq: Record<string, unknown> = { from: [{ collectionId: q.from }] }
    if (filters.length === 1) sq.where = filters[0]
    else if (filters.length > 1) sq.where = { compositeFilter: { op: 'AND', filters } }
    if (q.orderBy) sq.orderBy = [{ field: { fieldPath: q.orderBy.field }, direction: q.orderBy.desc ? 'DESCENDING' : 'ASCENDING' }]
    if (q.limit) sq.limit = q.limit
    const r = await this.call(`${this.root}:runQuery`, { structuredQuery: sq })
    if (!r.ok) throw new FsError(r.status, `Firestore query failed (${r.status}).`)
    const rows = await r.json() as { document?: { name: string; fields?: Record<string, Record<string, unknown>>; updateTime?: string } }[]
    return rows.filter(x => x.document).map(x => this.toDoc(x.document!))
  }

  /** All writes in one atomic commit. Throws PreconditionFailed when a precondition (exists, not exists, updateTime) does not hold. */
  async commit(writes: Write[]): Promise<void> {
    const body = {
      writes: writes.map(w => {
        const name = `${this.root}/${w.path}`
        if (w.del) return { delete: name, ...(w.mustExist ? { currentDocument: { exists: true } } : {}) }
        const fields = w.set ?? w.merge ?? {}
        const out: Record<string, unknown> = { update: { name, fields: encFields(fields) } }
        if (w.merge || w.remove || w.inc || w.serverTime || w.union) out.updateMask = { fieldPaths: [...Object.keys(w.merge ?? {}), ...(w.remove ?? [])] }
        const transforms = [
          ...Object.entries(w.inc ?? {}).map(([f, n]) => ({ fieldPath: f, increment: enc(n) })),
          ...Object.entries(w.union ?? {}).map(([f, vals]) => ({ fieldPath: f, appendMissingElements: { values: vals.map(enc) } })),
          ...(w.serverTime ?? []).map(f => ({ fieldPath: f, setToServerValue: 'REQUEST_TIME' })),
        ]
        if (transforms.length) out.updateTransforms = transforms
        const cur: Record<string, unknown> = {}
        if (w.mustExist) cur.exists = true
        if (w.mustNotExist) cur.exists = false
        if (w.updateTime) cur.updateTime = w.updateTime
        if (Object.keys(cur).length) out.currentDocument = cur
        return out
      }),
    }
    const r = await this.call(`${this.root}:commit`, body)
    if (r.ok) return
    if (r.status === 409 || r.status === 400 || r.status === 404) {
      const t = await r.text()
      if (/FAILED_PRECONDITION|ALREADY_EXISTS|NOT_FOUND|ABORTED/.test(t)) throw new PreconditionFailed(t.slice(0, 200))
    }
    if (r.status === 409) throw new PreconditionFailed('conflict')
    throw new FsError(r.status, `Firestore write failed (${r.status}).`)
  }

  /** A new document id, the same shape as the Admin SDK's (20 letters and digits). */
  newId(): string {
    const a = new Uint8Array(20); crypto.getRandomValues(a)
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
    return [...a].map(x => chars[x % chars.length]).join('')
  }
  async add(collection: string, data: Data): Promise<string> {
    const id = this.newId()
    await this.commit([{ path: `${collection}/${id}`, set: data, mustNotExist: true }])
    return id
  }
}
