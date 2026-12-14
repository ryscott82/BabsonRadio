// AzuraCast storage and renewal rules. Pure, so they are easy to test; the fetching is in lib/server/azuraStorage.ts.

export type StorageLevel = 'ok' | 'watch' | 'high' | 'critical'

/** What AzuraCast's GET /api/station/{id}/quota returns (sizes are also given as text like "1.2 GB"). */
export interface Quota { usedBytes: number; quotaBytes: number | null; usedPercent: number; numFiles: number }

export function parseQuota(raw: unknown): Quota | null {
  const r = (raw ?? {}) as Record<string, unknown>
  const used = Number(r.used_bytes), quota = r.quota_bytes == null ? null : Number(r.quota_bytes)
  if (!Number.isFinite(used)) return null
  const q = quota != null && Number.isFinite(quota) && quota > 0 ? quota : null
  const pct = q ? (used / q) * 100 : Number(r.used_percent ?? 0) || 0
  return { usedBytes: used, quotaBytes: q, usedPercent: Math.round(pct * 10) / 10, numFiles: Number(r.num_files ?? 0) || 0 }
}

export const WATCH_AT = 70, HIGH_AT = 85, CRITICAL_AT = 95
export const level = (pct: number): StorageLevel => pct >= CRITICAL_AT ? 'critical' : pct >= HIGH_AT ? 'high' : pct >= WATCH_AT ? 'watch' : 'ok'

/** Deleted recordings are kept this long, or until space runs out, whichever comes first. */
export const KEEP_DELETED_DAYS = 365
const DAY = 86_400_000

export interface DeletedItem { id: string; deletedAt: number; bytes: number }

/**
 * Which soft-deleted recordings to erase for good.
 * - Always: anything kept longer than a year.
 * - When storage is at or above HIGH_AT: oldest first, until usage would be back under TARGET_PCT (75%).
 * Never touches live library files; only the items passed in.
 */
export const TARGET_PCT = 75
export function purgePlan(items: DeletedItem[], q: Quota, now: number): { expired: string[]; forSpace: string[]; freed: number } {
  const sorted = [...items].sort((a, b) => a.deletedAt - b.deletedAt)
  const expired = sorted.filter(i => now - i.deletedAt >= KEEP_DELETED_DAYS * DAY)
  const rest = sorted.filter(i => !expired.includes(i))
  let used = q.usedBytes - expired.reduce((s, i) => s + i.bytes, 0)
  const forSpace: string[] = []
  if (q.quotaBytes && (used / q.quotaBytes) * 100 >= HIGH_AT) {
    for (const i of rest) {
      if ((used / q.quotaBytes) * 100 < TARGET_PCT) break
      forSpace.push(i.id); used -= i.bytes
    }
  }
  const freed = q.usedBytes - used
  return { expired: expired.map(i => i.id), forSpace, freed }
}

// ── Renewal reminders ──
export const RENEWAL_STAGES = [30, 14, 7, 3, 1] as const
export interface RenewalStage { days: number; banner: boolean; email: boolean; push: boolean; tone: 'heads-up' | 'soon' | 'urgent' }

/** Days left until the renewal date (station-local midnight is close enough: whole days, rounded up). */
export const daysLeft = (renewAt: number, now: number) => Math.ceil((renewAt - now) / DAY)

/** The reminder due at this many days left, or null. Banner shows from 14 days out; every account gets an email at 30, 7 and 1 days and a push at 14, 3 and 1. */
export function stageFor(days: number): RenewalStage | null {
  if (!(RENEWAL_STAGES as readonly number[]).includes(days)) return null
  return { days, banner: days <= 14, email: [30, 7, 1].includes(days), push: [14, 3, 1].includes(days), tone: days <= 1 ? 'urgent' : days <= 7 ? 'soon' : 'heads-up' }
}

/** The banner stays up every day from 14 days out until the renewal date is moved forward. */
export const bannerOn = (days: number) => days <= 14
