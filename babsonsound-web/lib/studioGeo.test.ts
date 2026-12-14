import { test } from 'node:test'
import assert from 'node:assert/strict'
import { allowed, checkLocation, geoConfig } from './studioGeo.ts'

const env = { STUDIO_GEO_MODE: 'require', STUDIO_LAT: '42.2980', STUDIO_LNG: '-71.2640' }

test('geo check is off until a position is set', () => {
  assert.equal(geoConfig({}).mode, 'off'); assert.equal(geoConfig({ STUDIO_GEO_MODE: 'require' }).mode, 'off')
  assert.equal(geoConfig(env).mode, 'require'); assert.equal(geoConfig(env).radiusM, 150)
})
test('near, far and unknown', () => {
  const c = geoConfig(env)
  assert.equal(checkLocation(c, { lat: 42.2981, lng: -71.2641, accuracy: 20 }).status, 'ok')
  const far = checkLocation(c, { lat: 42.31, lng: -71.26, accuracy: 20 }); assert.equal(far.status, 'far'); assert.ok(far.meters! > 1000)
  assert.equal(checkLocation(c, { denied: true }).status, 'unknown'); assert.equal(checkLocation(c, null).status, 'unknown')
  assert.equal(allowed(c, far), false); assert.equal(allowed(c, checkLocation(c, {})), false)
  assert.equal(allowed({ ...c, mode: 'warn' }, far), true)
})
