import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { QR_BASE, eventSlug, exportBlockers, qrTarget } from './posterRules.ts'
import { cleanEventCode, cleanQrTarget, qrDestination, QR_DEFAULT_TARGET } from './qrRedirect.ts'
import type { Hit } from './posterMaker.ts'

const sp = (o: Record<string, unknown> = {}) => ({ format: 'print' as const, look: 'sound' as const, hidden: {}, moves: {}, qrUrl: '', ...o })
const foot: Hit = { id: 'footer', x: 100, y: 1200, w: 800, h: 200 }

test('a poster with its footer on the page may be exported', () => {
  assert.deepEqual(exportBlockers(sp(), [foot], 1000, 1400), [])
  assert.deepEqual(exportBlockers(sp({ format: 'post' }), [foot], 1000, 1400), [])
})

test('no export when the logo footer is hidden, missing, off the page or too small', () => {
  assert.equal(exportBlockers(sp({ hidden: { footer: true } }), [], 1000, 1400).length, 1)
  assert.match(exportBlockers(sp(), [], 1000, 1400)[0], /not on the poster/)
  assert.match(exportBlockers(sp(), [{ ...foot, x: 700 }], 1000, 1400)[0], /off the page/)
  assert.match(exportBlockers(sp({ moves: { footer: { dx: 0, dy: 0, scale: 0.3 } } }), [foot], 1000, 1400)[0], /too small/)
})

test('print posters always point at babsonradio.com; the standard code is /qr1 with the event code', () => {
  assert.equal(qrTarget({ qrUrl: '' }), QR_BASE)
  assert.equal(qrTarget({ qrUrl: '', qrEvent: 'studio-night' }), `${QR_BASE}?e=studio-night`)
  assert.deepEqual(exportBlockers(sp({ qrUrl: 'https://babsonradio.com/events' }), [foot], 1000, 1400), [])
  assert.match(exportBlockers(sp({ qrUrl: 'https://example.com/x' }), [foot], 1000, 1400)[0], /babsonradio\.com/)
  assert.equal(exportBlockers(sp({ format: 'post', qrUrl: 'https://example.com/x' }), [foot], 1000, 1400).length, 0) // QR is ignored off print
  assert.equal(eventSlug('Studio Night: Fall!'), 'studio-night-fall')
})

test('the redirect only goes to our site, Belong or Babson, and an event can have its own address', () => {
  assert.equal(cleanQrTarget('https://belong.babson.edu/event/123'), 'https://belong.babson.edu/event/123')
  assert.equal(cleanQrTarget('http://babsonradio.com'), null)
  assert.equal(cleanQrTarget('https://evil.example/?u=babsonradio.com'), null)
  assert.equal(cleanQrTarget('javascript:alert(1)'), null)
  assert.equal(cleanEventCode('Studio Night!?'), 'studionight')
  const doc = { target: 'https://babsonradio.com/events', events: { 'studio-night': 'https://belong.babson.edu/e/9', bad: 'https://evil.example' } }
  assert.equal(qrDestination(doc, 'studio-night'), 'https://belong.babson.edu/e/9')
  assert.equal(qrDestination(doc, 'bad'), 'https://babsonradio.com/events')
  assert.equal(qrDestination(doc, ''), 'https://babsonradio.com/events')
  assert.equal(qrDestination(null, 'x'), QR_DEFAULT_TARGET)
})

test('the poster maker enforces the rules on every way out, and the redirect is staff only', () => {
  const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
  const page = read('app/admin/poster-maker/page.tsx')
  assert.match(page, /exportBlockers\(/)
  assert.equal((page.match(/blockers\.length/g) ?? []).length >= 8, true)
  assert.match(page, /if \(id === 'footer'\) return/)
  assert.match(read('lib/posterMaker.ts'), /const url = qrTarget\(sp\)/)
  assert.match(read('app/api/admin/qr/route.ts'), /requireDirector/)
  assert.match(read('firestore.rules'), /match \/qrScans\/\{id\}\s+\{ allow read, write: if false; \}/)
})
test('the logo size rules: refuse under 30 px, warn under 40 px, keep clear space', async () => {
  const { logoSize, logoHeight, LOGO_CLEAR_SPACE } = await import('./posterRules.ts')
  assert.equal(logoSize({ look: 'sound', format: 'post', moves: {} } as never), 'ok')
  assert.equal(logoSize({ look: 'sound', format: 'post', moves: { footer: { dx: 0, dy: 0, scale: 0.15 } } } as never), 'refuse')
  assert.equal(logoSize({ look: 'sound', format: 'post', moves: { footer: { dx: 0, dy: 0, scale: 0.25 } } } as never), 'warn')
  assert.equal(logoSize({ look: 'sound', format: 'print', moves: { footer: { dx: 0, dy: 0, scale: 0.3 } } } as never), 'refuse')
  assert.ok(logoHeight({ look: 'radio', format: 'print', moves: {} } as never) > 0.4 * 96)
  assert.equal(LOGO_CLEAR_SPACE, 0.25)
})
