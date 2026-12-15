// "Download my data": pure helpers (no server imports, so tests can run them). The server side is lib/server/dataExport.ts.

/** How long the emailed file stays available. */
export const EXPORT_KEEP_DAYS = 30
export const EXPORT_KEEP_MS = EXPORT_KEEP_DAYS * 24 * 60 * 60 * 1000
/** One request per person per day. */
export const EXPORT_COOLDOWN_MS = 24 * 60 * 60 * 1000

/** Profile fields never put in the file: encrypted blobs, lookup hashes, internal flags. Phone and birthday are added back, decrypted, by the server. */
export const PROFILE_HIDDEN = ['ageData', 'phoneEncrypted', 'phoneHash', 'phoneNumber', 'phoneVerified', 'inviteChecked', 'roleNeedsVerify', 'verifyReminderAt'] as const

/** Turns Firestore values (Timestamps, nested objects) into plain JSON. Anything with toMillis becomes an ISO date. */
export function jsonSafe(v: unknown): unknown {
  if (v === null || v === undefined) return null
  if (typeof v === 'object') {
    const o = v as { toMillis?: () => number }
    if (typeof o.toMillis === 'function') return new Date(o.toMillis()).toISOString()
    if (Array.isArray(v)) return v.map(jsonSafe)
    return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, jsonSafe(x)]))
  }
  return v
}

export function cleanProfile(data: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, x] of Object.entries(data)) if (!(PROFILE_HIDDEN as readonly string[]).includes(k)) out[k] = jsonSafe(x)
  return out
}

/** Whether a new export may be made now. `lastAt` is the previous request time in ms (or null). Returns the wait in ms, 0 = go ahead. */
export const exportWaitMs = (lastAt: number | null, now: number) => (lastAt === null ? 0 : Math.max(0, lastAt + EXPORT_COOLDOWN_MS - now))
