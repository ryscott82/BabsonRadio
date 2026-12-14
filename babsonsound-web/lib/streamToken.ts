import { createHmac, timingSafeEqual } from 'node:crypto'

// A short-lived link to one episode's audio. The site checks who may listen, then hands the browser this link; the stream route only
// checks the link. It stops working after TTL, so a copied link cannot be shared around for long.
export const STREAM_TTL_MS = 15 * 60_000
const secret = () => process.env.STREAM_SECRET || process.env.CRON_SECRET || ''
const mac = (id: string, exp: number) => createHmac('sha256', secret()).update(`ep-stream:${id}:${exp}`).digest('base64url')

export function signStream(id: string, now = Date.now()): string | null {
  if (!secret()) return null
  const exp = now + STREAM_TTL_MS
  return `${exp}.${mac(id, exp)}`
}

export function verifyStream(id: string, token: string, now = Date.now()): boolean {
  if (!secret()) return false
  const [e, sig] = String(token ?? '').split('.')
  const exp = Number(e)
  if (!Number.isFinite(exp) || exp < now || exp > now + STREAM_TTL_MS + 60_000 || !sig) return false
  const want = Buffer.from(mac(id, exp)), got = Buffer.from(sig)
  return want.length === got.length && timingSafeEqual(want, got)
}
