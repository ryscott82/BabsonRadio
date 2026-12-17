import test from 'node:test'
import assert from 'node:assert/strict'
import { handle } from '../src/index.ts'
import { forgetAccess, resetKeys, verifyIdToken } from '../src/auth.ts'
import { resetCaches, type Env } from '../src/routes.ts'
import { ts, type Fs } from '../src/firestore.ts'
import { attestSig, verifyToken } from '../src/tokens.ts'
import { verifyToken as siteVerify } from '../../babsonsound-web/lib/booth.ts'
import { FakeFs, idToken, keyFetcher, makeKeys, type TestKeys } from './fakes.ts'

const SECRET = 's'.repeat(40)
const NOW = Date.UTC(2026, 11, 16, 20, 0, 0)
const env = (o: Partial<Env> = {}): Env => ({ FIREBASE_SERVICE_ACCOUNT_JSON: '{}', STUDIO_PC_SECRET: SECRET, BOOTH_EMERGENCY_PIN: '123456', OWNER_EMAILS: '', FORCE_FALLBACK: '1', ...o })

let keys: TestKeys
test.before(async () => { keys = await makeKeys() })
test.beforeEach(() => { resetKeys(); forgetAccess(); resetCaches() })

async function nonce(now = NOW) { const n = `${now}.abcDEF123456`; return { nonce: n, sig: await attestSig(SECRET, n) } }
function setup(uid: string, userDoc: Record<string, unknown> | null, e = env()) {
  const fs = new FakeFs()
  if (userDoc) fs.seed(`users/${uid}`, { email: 'sam@babson.edu', firstName: 'Sam', lastName: 'Host', ...userDoc })
  const fetcher = keyFetcher(keys, async () => new Response('unused', { status: 500 }))
  const call = async (method: string, path: string, body?: unknown, opts: { token?: string | null; headers?: Record<string, string> } = {}) => {
    const token = opts.token === undefined ? await idToken(keys, { sub: uid, email: 'sam@babson.edu', email_verified: true }, NOW) : opts.token
    const req = new Request('https://babsonradio.com/api/' + path, {
      method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}), ...opts.headers }, body: body === undefined ? undefined : JSON.stringify(body),
    })
    const res = await handle(req, e, fetcher, NOW, () => fs as unknown as Fs)
    return { status: res.status, body: await res.json().catch(() => null) as Record<string, any> }
  }
  return { fs, call }
}
const slot = (fs: FakeFs, uid: string, startOffMin: number, endOffMin: number) =>
  fs.seed('airSlots/a1', { requesterUid: uid, title: 'My Show', startAt: ts(NOW + startOffMin * 60_000), endAt: ts(NOW + endOffMin * 60_000) })

test('session: a trained host with a show booked now can go live, and gets a token the site code accepts', async () => {
  const { fs, call } = setup('u1', { level: 'student', radioTrained: true })
  slot(fs, 'u1', -10, 50)
  const r = await call('POST', 'booth/session', await nonce())
  assert.equal(r.status, 200)
  assert.equal(r.body.canGoLive, true); assert.equal(r.body.show.title, 'My Show'); assert.equal(r.body.untrained, false); assert.equal(r.body.name, 'Sam Host')
  const c = siteVerify(SECRET, r.body.token, NOW)
  assert.equal(c?.u, 'u1'); assert.equal(c?.l, true); assert.equal(c?.s, r.body.sessionId)
  assert.equal((await verifyToken(SECRET, r.body.token, NOW))?.u, 'u1')
  assert.ok(fs.docs.get(`boothSessions/${r.body.sessionId}`), 'session written'); assert.equal(fs.docs.get('boothCrew/current')?.driverUid, 'u1')
  assert.ok([...fs.docs.keys()].some(k => k.startsWith('boothEvents/')), 'sign_in logged')
})

test('session: trained but no show booked and never hosted: cannot go live, told why', async () => {
  const { call } = setup('u2', { level: 'student', radioTrained: true, hostedLive: false })
  const r = await call('POST', 'booth/session', await nonce())
  assert.equal(r.body.canGoLive, false); assert.equal(r.body.reason, "You don't have a show booked right now."); assert.equal(r.body.canRequest, true)
})

test('session: a trained member who has gone live before may go live with no show on air (open floor)', async () => {
  const { call } = setup('u3', { level: 'student', radioTrained: true, hostedLive: true })
  assert.equal((await call('POST', 'booth/session', await nonce())).body.canGoLive, true)
})

test('session: open floor is closed while a scheduled show is on air', async () => {
  const { fs, call } = setup('u3', { level: 'student', radioTrained: true, hostedLive: true })
  fs.seed('airSlots/other', { requesterUid: 'someone-else', title: 'Other Show', startAt: ts(NOW - 600_000), endAt: ts(NOW + 600_000) })
  assert.equal((await call('POST', 'booth/session', await nonce())).body.canGoLive, false)
})

test('session: untrained student sees the training, not the panel', async () => {
  const { call } = setup('u4', { level: 'student' })
  const r = await call('POST', 'booth/session', await nonce())
  assert.equal(r.body.untrained, true); assert.equal(r.body.canGoLive, false); assert.equal(r.body.canRecord, false)
  assert.match(r.body.reason, /training/)
})

test('session: E-board and admins can always go live and (admins) exit the panel; guests are refused', async () => {
  const a = setup('u5', { level: 'admin' }); const ra = await a.call('POST', 'booth/session', await nonce())
  assert.equal(ra.body.canGoLive, true); assert.equal(siteVerify(SECRET, ra.body.token, NOW)?.x, true)
  const g = setup('u6', { level: 'student' }, env()); g.fs.seed('users/u6', { email: 'x@gmail.com', level: 'guest' })
  const rg = await g.call('POST', 'booth/session', await nonce(), { token: await idToken(keys, { sub: 'u6', email: 'x@gmail.com', email_verified: true }, NOW) })
  assert.equal(rg.status, 403); assert.equal(rg.body.code, 'BR-PERM-001')
})

test('session: refuses a request that did not come from the studio PC, and one with no sign-in', async () => {
  const { call } = setup('u1', { level: 'student', radioTrained: true })
  const bad = await call('POST', 'booth/session', { nonce: `${NOW}.abcDEF123456`, sig: 'f'.repeat(64) })
  assert.equal(bad.status, 403); assert.equal(bad.body.code, 'BR-BTH-001')
  const none = await call('POST', 'booth/session', await nonce(), { token: null })
  assert.equal(none.status, 401)
})

test('event: an explicit rating during the station\'s clean hours is recorded as sent (the clean-hours rule lives on the booth page, not in this route)', async () => {
  const { fs, call } = setup('u1', { level: 'student', radioTrained: true })
  slot(fs, 'u1', -10, 50)
  const s = (await call('POST', 'booth/session', await nonce())).body
  const cleanHour = Date.UTC(2026, 11, 16, 15, 0, 0) // 10 AM Eastern, a weekday
  assert.ok(cleanHour > 0)
  const r = await call('POST', 'booth/event', { sessionId: s.sessionId, kind: 'rating', rating: 'explicit' })
  assert.deepEqual(r.body, { ok: true })
  assert.equal(fs.docs.get(`boothSessions/${s.sessionId}`)?.rating, 'explicit')
})

test('event: live_start counts and starts the on-air clock; live_stop adds the time; a song with a blocked word is refused', async () => {
  const { fs, call } = setup('u1', { level: 'student', radioTrained: true })
  const s = (await call('POST', 'booth/session', await nonce())).body
  await call('POST', 'booth/event', { sessionId: s.sessionId, kind: 'live_start' })
  const mid = fs.docs.get(`boothSessions/${s.sessionId}`)!
  assert.equal(mid.liveCount, 1); assert.ok(mid.liveSince); assert.equal(fs.docs.get('users/u1')?.hostedLive, true)
  await call('POST', 'booth/event', { sessionId: s.sessionId, kind: 'live_stop' })
  assert.equal(fs.docs.get(`boothSessions/${s.sessionId}`)?.liveSince, undefined)
  fs.seed('config/blockedWords', { words: ['zzbadword'], level: 'explicit' })
  const bad = await call('POST', 'booth/event', { sessionId: s.sessionId, kind: 'song', title: 'zzbadword', artist: 'x' })
  assert.equal(bad.status, 400); assert.equal(bad.body.code, 'BR-HST-004')
  const ok = await call('POST', 'booth/event', { sessionId: s.sessionId, kind: 'song', title: 'Fine Song', artist: 'Fine Band' })
  assert.equal(ok.body.text, 'Fine Band - Fine Song'); assert.match(ok.body.sig, /^[0-9a-f]{64}$/)
  const other = await call('POST', 'booth/event', { sessionId: 'nope', kind: 'gap' })
  assert.equal(other.status, 404); assert.equal(other.body.code, 'BR-BTH-003')
})

test('check-text: clean text passes, text with a blocked word is refused without repeating it', async () => {
  const { fs, call } = setup('u1', { level: 'student' })
  fs.seed('config/blockedWords', { words: ['zzbadword'], level: 'explicit' })
  assert.deepEqual((await call('POST', 'booth/check-text', { texts: ['Learn to DJ night', 'Sam'] })).body, { ok: true })
  const r = await call('POST', 'booth/check-text', { texts: ['hello zzbadword'] })
  assert.equal(r.status, 400); assert.equal(r.body.code, 'BR-HST-004'); assert.ok(!JSON.stringify(r.body).includes('zzbadword'))
})

test('words/check: trained members get the tier; untrained members are refused', async () => {
  const t = setup('u1', { level: 'student', radioTrained: true }); t.fs.seed('config/blockedWords', { words: ['zzbadword'], level: 'explicit' })
  assert.deepEqual((await t.call('GET', 'words/check?q=hello+there')).body, { tier: 'clean' })
  assert.deepEqual((await t.call('GET', 'words/check?q=zzbadword')).body, { tier: 'explicit' })
  const u = setup('u7', { level: 'student' })
  assert.equal((await u.call('GET', 'words/check?q=hello')).status, 403)
})

test('the routes that need the site answer 503 BR-BTH-006 with the agreed message', async () => {
  const { call } = setup('u1', { level: 'student', radioTrained: true })
  for (const [m, p] of [['POST', 'booth/door'], ['POST', 'booth/door-claim'], ['POST', 'booth/guest'], ['POST', 'booth/guest-add'], ['POST', 'booth/live-request'], ['GET', 'booth/live-request']] as const) {
    const r = await call(m, p, m === 'POST' ? {} : undefined)
    assert.equal(r.status, 503, p); assert.equal(r.body.code, 'BR-BTH-006')
    assert.equal(r.body.error, 'This needs babsonradio.com, which is down right now. It works again when the site is back.')
  }
})

test('studio-status, idle and studio-checkin answer from Firestore', async () => {
  const { fs, call } = setup('u1', { level: 'student', radioTrained: true })
  fs.seed('studioBookings/b1', { uid: 'u1', name: 'Sam Host', status: 'booked', startAt: ts(NOW + 5 * 60_000), endAt: ts(NOW + 65 * 60_000) })
  const h = await nonce()
  const hdr = { 'x-booth-nonce': h.nonce, 'x-booth-sig': h.sig }
  const st = await call('GET', 'booth/studio-status', undefined, { token: null, headers: hdr })
  assert.equal(st.body.nextBooking.name, 'Sam'); assert.equal(st.body.bookings.length, 1)
  fs.seed('airSlots/a9', { requesterUid: 'u9', title: 'Late Night', hostName: 'Pat', category: 'Music', startAt: ts(NOW + 3_600_000), endAt: ts(NOW + 7_200_000) })
  const id = await call('GET', 'booth/idle', undefined, { token: null, headers: hdr })
  assert.equal(id.body.items[0].title, 'Late Night'); assert.deepEqual(id.body.items[0].hosts, ['Pat'])
  const ci = await call('POST', 'booth/studio-checkin', {})
  assert.deepEqual(ci.body, { ok: true, checkedIn: true, bookingId: 'b1' })
  assert.equal(fs.docs.get('studioBookings/b1')?.status, 'checked-in')
  assert.deepEqual((await call('POST', 'booth/studio-checkin', {})).body, { ok: true, checkedIn: false, bookingId: 'b1' })
})

test('bypass with the emergency PIN opens the booth; a wrong PIN is refused', async () => {
  const { call } = setup('u1', null)
  const n = await nonce()
  const ok = await call('POST', 'booth/bypass', { ...n, pin: '123456' }, { token: null })
  assert.equal(ok.body.canGoLive, true); assert.equal(siteVerify(SECRET, ok.body.token, NOW)?.u, 'studio-pc')
  const bad = await call('POST', 'booth/bypass', { ...n, pin: '000000' }, { token: null })
  assert.equal(bad.status, 403)
})

test('recordings: start is idempotent by id, complete saves the file, a live one asks the PC to retry for the library entry', async () => {
  const { fs, call } = setup('u1', { level: 'student', radioTrained: true, studioTrained: true })
  const s = (await call('POST', 'booth/session', await nonce())).body
  const h = await nonce(), hdr = { 'x-booth-nonce': h.nonce, 'x-booth-sig': h.sig }
  const live = { hosts: ['Sam'], description: 'Hi', category: 'Music', rating: 'clean', startedAt: NOW - 3_600_000, endedAt: NOW }
  const a = await call('POST', 'booth/recordings/start', { id: 'rec1234567890ab', title: 'Friday show', token: s.token, live }, { token: null, headers: hdr })
  assert.equal(a.body.id, 'rec1234567890ab'); assert.equal(fs.docs.get('recordings/rec1234567890ab')?.status, 'recording')
  const again = await call('POST', 'booth/recordings/start', { id: 'rec1234567890ab', title: 'Friday show', token: s.token, live }, { token: null, headers: hdr })
  assert.equal(again.body.id, 'rec1234567890ab')
  const done = await call('POST', 'booth/recordings/complete', { id: 'rec1234567890ab', azuracastPath: 'Recordings/friday.mp3', durationSec: 3600, token: s.token }, { token: null, headers: hdr })
  assert.equal(done.status, 503); assert.match(done.body.error, /recording is saved/)
  const rec = fs.docs.get('recordings/rec1234567890ab')!
  assert.equal(rec.status, 'uploaded'); assert.equal(rec.azuracastPath, 'Recordings/friday.mp3')
  const wrong = await call('POST', 'booth/recordings/complete', { id: 'rec1234567890ab', azuracastPath: '../x', durationSec: 5, token: s.token }, { token: null, headers: hdr })
  assert.equal(wrong.status, 400)
})

test('handle: a healthy origin is passed through untouched and Firestore is never touched', async () => {
  let built = 0
  const req = new Request('https://babsonradio.com/api/booth/idle', { headers: { 'x-booth-nonce': 'n' } })
  const res = await handle(req, env({ FORCE_FALLBACK: '' }), (async () => new Response('{"origin":true}', { status: 200 })) as typeof fetch, NOW, () => { built++; return new FakeFs() as unknown as Fs })
  assert.equal(res.status, 200); assert.deepEqual(await res.json(), { origin: true }); assert.equal(built, 0)
})

test('handle: origin 402, 5xx and network errors are answered by the fallback; app 4xx is not', async () => {
  for (const [label, f, expect] of [
    ['402', async () => new Response('paused', { status: 402, headers: { 'content-type': 'text/html' } }), 'fallback'],
    ['500', async () => new Response('x', { status: 500 }), 'fallback'],
    ['network', async () => { throw new TypeError('fetch failed') }, 'fallback'],
    ['app 403', async () => new Response('{"error":"no","code":"BR-PERM-001"}', { status: 403, headers: { 'content-type': 'application/json' } }), 'origin'],
  ] as const) {
    const fs = new FakeFs(); fs.seed('config/booth', {})
    const h = await nonce(), req = new Request('https://babsonradio.com/api/booth/studio-status', { headers: { 'x-booth-nonce': h.nonce, 'x-booth-sig': h.sig } })
    let built = 0
    const res = await handle(req, env({ FORCE_FALLBACK: '' }), f as unknown as typeof fetch, NOW, () => { built++; return fs as unknown as Fs })
    assert.equal(built, expect === 'fallback' ? 1 : 0, label)
    if (expect === 'origin') assert.equal(res.status, 403); else assert.equal(res.status, 200, label)
  }
})

test('handle: the body is sent to the origin, then replayed once to the fallback', async () => {
  const fs = new FakeFs(); const seen: string[] = []
  const f = (async (r: Request) => { seen.push(await r.text()); return new Response('x', { status: 502 }) }) as unknown as typeof fetch
  const req = new Request('https://babsonradio.com/api/booth/check-text', { method: 'POST', headers: { authorization: 'Bearer ' + await idToken(keys, { sub: 'u1', email: 'sam@babson.edu', email_verified: true }, NOW), 'content-type': 'application/json' }, body: JSON.stringify({ texts: ['hello'] }) })
  const res = await handle(req, env({ FORCE_FALLBACK: '' }), keyFetcher(keys, f as never), NOW, () => fs as unknown as Fs)
  assert.deepEqual(seen, ['{"texts":["hello"]}']); assert.equal(res.status, 200); assert.deepEqual(await res.json(), { ok: true })
})

test('handle: after a timeout an event is not replayed (the origin may still finish it)', async () => {
  const f = (async () => { throw Object.assign(new Error('t'), { name: 'TimeoutError' }) }) as unknown as typeof fetch
  let built = 0
  const req = new Request('https://babsonradio.com/api/booth/event', { method: 'POST', body: '{}' })
  const res = await handle(req, env({ FORCE_FALLBACK: '' }), f, NOW, () => { built++; return new FakeFs() as unknown as Fs })
  assert.equal(res.status, 503); assert.equal(built, 0)
})

test('handle: FORCE_FALLBACK=1 never calls the origin; other paths always go straight to the site', async () => {
  let calls = 0
  const f = (async () => { calls++; return new Response('site') }) as unknown as typeof fetch
  const { fs } = setup('u1', { level: 'student' })
  const forced = await handle(new Request('https://babsonradio.com/api/booth/door', { method: 'POST', body: '{}' }), env(), f, NOW, () => fs as unknown as Fs)
  assert.equal(forced.status, 503); assert.equal(calls, 0)
  const other = await handle(new Request('https://babsonradio.com/api/shows'), env(), f, NOW, () => fs as unknown as Fs)
  assert.equal(await other.text(), 'site'); assert.equal(calls, 1)
})

test('verifyIdToken checks signature, audience, issuer, expiry and issue time', async () => {
  const f = keyFetcher(keys, async () => new Response('', { status: 500 }))
  const ok = await idToken(keys, { sub: 'u1' }, NOW)
  assert.equal((await verifyIdToken(ok, 'babson-radio', NOW, f)).uid, 'u1')
  const cases: [string, string][] = [
    ['wrong audience', await idToken(keys, { aud: 'other' }, NOW)],
    ['wrong issuer', await idToken(keys, { iss: 'https://securetoken.google.com/other' }, NOW)],
    ['expired', await idToken(keys, { exp: Math.floor(NOW / 1000) - 5 }, NOW)],
    ['issued in the future', await idToken(keys, { iat: Math.floor(NOW / 1000) + 3600 }, NOW)],
    ['auth_time in the future', await idToken(keys, { auth_time: Math.floor(NOW / 1000) + 3600 }, NOW)],
    ['no subject', await idToken(keys, { sub: '' }, NOW)],
    ['tampered', ok.slice(0, -4) + 'AAAA'],
    ['garbage', 'not.a.jwt'],
  ]
  for (const [label, t] of cases) await assert.rejects(() => verifyIdToken(t, 'babson-radio', NOW, f), /sign in again/i, label)
  const other = await makeKeys('k2')
  const foreign = await idToken(other, {}, NOW)
  await assert.rejects(() => verifyIdToken(foreign, 'babson-radio', NOW, f), /sign in again/i, 'a kid Google does not publish')
})
