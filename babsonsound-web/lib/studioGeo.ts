// Is a phone near the studio? Used when someone scans the studio door QR, so a scan from the couch does not sign anyone in.
// Only the answer is kept (near, far or unknown, and the distance rounded to 10 m); the coordinates are never stored.

export type GeoMode = 'off' | 'warn' | 'require'
export interface GeoConfig { mode: GeoMode; lat: number; lng: number; radiusM: number }
export type GeoResult = { status: 'ok' | 'far' | 'unknown'; meters: number | null }

/** From env vars STUDIO_GEO_MODE (off | warn | require), STUDIO_LAT, STUDIO_LNG, STUDIO_RADIUS_M. Off unless a real position is set. */
export function geoConfig(env: Record<string, string | undefined>): GeoConfig {
  const lat = Number(env.STUDIO_LAT), lng = Number(env.STUDIO_LNG), r = Number(env.STUDIO_RADIUS_M)
  const mode = env.STUDIO_GEO_MODE === 'warn' || env.STUDIO_GEO_MODE === 'require' ? env.STUDIO_GEO_MODE : 'off'
  const valid = env.STUDIO_LAT && env.STUDIO_LNG && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
  return { mode: valid ? mode : 'off', lat: valid ? lat : 0, lng: valid ? lng : 0, radiusM: Number.isFinite(r) && r >= 30 && r <= 5000 ? r : 150 }
}

export function distanceM(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const rad = (d: number) => (d * Math.PI) / 180, R = 6_371_000
  const h = Math.sin(rad(bLat - aLat) / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(rad(bLng - aLng) / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** A phone's reading: within the radius plus its own reported accuracy (capped at 200 m) counts as near. Missing or unreadable = unknown. */
export function checkLocation(cfg: GeoConfig, raw: unknown): GeoResult {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const lat = Number(o.lat), lng = Number(o.lng), acc = Number(o.accuracy)
  if (o.lat == null || o.lng == null || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return { status: 'unknown', meters: null }
  const m = distanceM(cfg.lat, cfg.lng, lat, lng)
  const slack = Number.isFinite(acc) ? Math.min(Math.max(acc, 0), 200) : 0
  return { status: m <= cfg.radiusM + slack ? 'ok' : 'far', meters: Math.round(m / 10) * 10 }
}

/** What to do with a reading in each mode: let them in, let them in but record it, or turn them away. */
export function allowed(cfg: GeoConfig, r: GeoResult): boolean { return cfg.mode !== 'require' || r.status === 'ok' }
