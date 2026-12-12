// The print QR code: every print poster points at babsonradio.com/qr1, a redirect that staff can repoint (for example to the event's
// registration page) without reprinting. /qr1?e=<event code> can go to its own address, and scans are counted per code.
// Pure rules (no server code) so they are tested. Stored in config/qrRedirect: { target, events: { code: url }, updatedAt, updatedBy }.

export const QR_DEFAULT_TARGET = 'https://babsonradio.com/events'
const HOSTS = ['babsonradio.com', 'www.babsonradio.com', 'belong.babson.edu', 'babson.edu', 'www.babson.edu']

/** An address a QR code may send people to: https, on our site, Belong or Babson. Anything else is refused (no open redirects). */
export function cleanQrTarget(v: unknown): string | null {
  if (typeof v !== 'string') return null
  try {
    const u = new URL(v.trim())
    return u.protocol === 'https:' && HOSTS.includes(u.hostname) ? u.toString() : null
  } catch { return null }
}

/** An event code as it appears in /qr1?e=...: lowercase letters, digits and dashes. */
export const cleanEventCode = (v: unknown): string => (typeof v === 'string' ? v.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40) : '')

/** Where a scan goes: the event's own address if it has one, otherwise the main target, otherwise the events page. */
export function qrDestination(doc: { target?: unknown; events?: unknown } | null | undefined, code: string): string {
  const events = (doc?.events && typeof doc.events === 'object' ? doc.events : {}) as Record<string, unknown>
  return (code && cleanQrTarget(events[code])) || cleanQrTarget(doc?.target) || QR_DEFAULT_TARGET
}
