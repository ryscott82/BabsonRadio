export class HttpError extends Error {
  status: number
  code?: string
  constructor(status: number, message: string, code?: string) { super(message); this.status = status; this.code = code }
}
const DEFAULT_CODE: Record<number, string> = { 401: 'BR-AUTH-002', 403: 'BR-PERM-001', 404: 'BR-REQ-002', 429: 'BR-REQ-003' }
export const codeFor = (status: number, code?: string) => code ?? DEFAULT_CODE[status] ?? (status >= 500 ? 'BR-SRV-000' : 'BR-REQ-001')

/** The same JSON error shape as lib/server/http.ts: { error, code }. */
export function errorResponse(status: number, message: string, code?: string): Response {
  return new Response(JSON.stringify({ error: message, code: codeFor(status, code) }), { status, headers: { 'content-type': 'application/json' } })
}
export function json(v: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(v), { headers: { 'content-type': 'application/json', ...headers } })
}
export async function readJson(req: Request): Promise<Record<string, unknown>> {
  const b = await req.json().catch(() => null)
  if (!b || typeof b !== 'object' || Array.isArray(b)) throw new HttpError(400, 'Invalid request body.')
  return b as Record<string, unknown>
}
export const str = (v: unknown, max = 200): string => (typeof v === 'string' ? v.trim().slice(0, max) : '')
export const NEEDS_SITE = 'This needs babsonradio.com, which is down right now. It works again when the site is back.'
