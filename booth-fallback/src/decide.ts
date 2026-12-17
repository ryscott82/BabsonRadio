// When does a booth request go to the fallback? Only after the origin (Vercel) fails. Pure, so it is tested without a network.

export type Reason = string

export interface OriginResult {
  /** HTTP status, or 0 when there was no answer (network error / timeout). */
  status: number
  timedOut?: boolean
  networkError?: boolean
  /** The origin's content-type. The app answers its own errors as JSON, a platform page (Vercel's paused or rate-limit page) is HTML or text. */
  contentType?: string
}

/** The reason to answer in the Worker, or null to pass the origin's answer on. */
export function fallbackReason(r: OriginResult, forced: boolean): Reason | null {
  if (forced) return 'forced'
  if (r.timedOut) return 'timeout'
  if (r.networkError || r.status === 0) return 'network'
  if (r.status === 402) return 'origin-402'
  if (r.status === 429) return /json/i.test(r.contentType ?? '') ? null : 'origin-429' // an app answer ("too many tries") stays; a platform 429 is replayed
  if (r.status >= 500) return `origin-${r.status}`
  return null
}

/** After a timeout the origin may still finish the request, so only calls that are harmless to do twice are replayed. Hard failures (402, 429, 5xx, network down) mean it was not done. */
const REPLAY_AFTER_TIMEOUT = new Set([
  'GET booth/idle', 'GET booth/studio-status', 'GET booth/live', 'GET words/check', 'POST booth/session', 'POST booth/check-text', 'POST booth/bypass',
  'POST booth/studio-checkin', 'POST booth/recordings/start', 'POST booth/recordings/complete', 'POST booth/takeover',
])
export const mayReplay = (key: string, reason: Reason) => reason !== 'timeout' || REPLAY_AFTER_TIMEOUT.has(key)

/** "POST booth/session" for POST https://babsonradio.com/api/booth/session, or null when the path is not a booth route. */
export function routeKey(method: string, url: string): string | null {
  const p = new URL(url).pathname.replace(/\/+$/, '')
  const m = /^\/api\/((?:booth\/[a-z-]+(?:\/[a-z]+)?)|words\/check)$/.exec(p)
  return m ? `${method.toUpperCase()} ${m[1]}` : null
}
