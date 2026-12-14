import 'server-only'
import { az, azuraConfigured, station } from './azuracast'
import { parseQuota, level, type Quota, type StorageLevel } from '../azuraStorage'

// How full the station's storage is. Needs the API key to have "Manage Station Media" (the same one the library uses).
export async function azStorage(): Promise<(Quota & { level: StorageLevel }) | null> {
  if (!azuraConfigured()) return null
  const q = parseQuota(await az<unknown>(`/station/${station()}/quota`))
  return q ? { ...q, level: level(q.usedPercent) } : null
}
