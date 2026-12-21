// Tests for backup-site/worker.js (the babsonradio.com failover Worker) with a fake fetch.   node --test tools/mac-server/test/worker.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import worker from '../../../backup-site/worker.js'

const BACKUP = 'https://babsonradio-backup.pages.dev'
const MAC = 'https://origin-backup.babsonradio.com'

function fakeFetch(routes) {
  const calls = []
  globalThis.fetch = async (input, init = {}) => {
    const isReq = input instanceof Request
    const url = isReq ? input.url : String(input)
    const method = init.method || (isReq ? input.method : 'GET')
    const body = init.body !== undefined ? init.body : (isReq ? input.body : undefined)
    calls.push({ url, method, headers: new Headers(init.headers || (isReq ? input.headers : {})), body: body ? await new Response(body).text() : '' })
    for (const [prefix, fn] of routes) if (url.startsWith(prefix)) return fn(url)
    throw new Error('no route ' + url)
  }
  return calls
}
const page = (path = '/') => new Request('https://babsonradio.com' + path, { headers: { accept: 'text/html' } })
const ok = text => () => new Response(text, { status: 200 })
const paused = () => new Response('paused', { status: 402 })
const down = () => { throw new Error('offline') }

test('Vercel up: the page comes straight from Vercel, the Mac is never asked', async () => {
  const calls = fakeFetch([['https://babsonradio.com', ok('vercel')], [MAC, ok('mac')]])
  const r = await worker.fetch(page(), { BACKUP_URL: BACKUP, ORIGIN_BACKUP_URL: MAC })
  assert.equal(await r.text(), 'vercel')
  assert.equal(calls.length, 1)
})

test('Vercel paused, Mac up: the page comes from the Mac', async () => {
  const calls = fakeFetch([['https://babsonradio.com', paused], [MAC, ok('mac')], [BACKUP, ok('static')]])
  const r = await worker.fetch(page('/events?x=1'), { BACKUP_URL: BACKUP, ORIGIN_BACKUP_URL: MAC })
  assert.equal(await r.text(), 'mac')
  assert.equal(r.headers.get('x-served-by'), 'mac')
  assert.equal(calls[1].url, MAC + '/events?x=1')
  assert.equal(calls[1].headers.get('x-forwarded-host'), 'babsonradio.com')
})

test('Vercel paused, Mac asleep: the static backup page', async () => {
  fakeFetch([['https://babsonradio.com', paused], [MAC, down], [BACKUP, ok('static')]])
  const r = await worker.fetch(page(), { BACKUP_URL: BACKUP, ORIGIN_BACKUP_URL: MAC })
  assert.equal(await r.text(), 'static')
  assert.equal(r.headers.get('x-backup-site'), '1')
})

test('Vercel paused, Mac answers 502 (tunnel up, app down): the static backup page', async () => {
  fakeFetch([['https://babsonradio.com', paused], [MAC, () => new Response('bad gateway', { status: 502 })], [BACKUP, ok('static')]])
  const r = await worker.fetch(page(), { BACKUP_URL: BACKUP, ORIGIN_BACKUP_URL: MAC })
  assert.equal(await r.text(), 'static')
})

test('Without ORIGIN_BACKUP_URL the worker behaves as before: API calls pass straight through, pages fall back to static', async () => {
  const calls = fakeFetch([['https://babsonradio.com', paused], [BACKUP, ok('static')]])
  const api = await worker.fetch(new Request('https://babsonradio.com/api/nowplaying'), { BACKUP_URL: BACKUP })
  assert.equal(api.status, 402)
  const r = await worker.fetch(page(), { BACKUP_URL: BACKUP })
  assert.equal(await r.text(), 'static')
  assert.ok(!calls.some(c => c.url.startsWith(MAC)))
})

test('API POST while Vercel is paused goes to the Mac with its body', async () => {
  const calls = fakeFetch([['https://babsonradio.com', paused], [MAC, () => Response.json({ ok: true })]])
  const req = new Request('https://babsonradio.com/api/likes', { method: 'POST', body: '{"song":1}', headers: { 'content-type': 'application/json' } })
  const r = await worker.fetch(req, { BACKUP_URL: BACKUP, ORIGIN_BACKUP_URL: MAC })
  assert.deepEqual(await r.json(), { ok: true })
  assert.equal(calls[1].method, 'POST')
  assert.equal(calls[1].body, '{"song":1}')
})

test('API call with both down returns a 503 JSON error, never the backup page', async () => {
  fakeFetch([['https://babsonradio.com', down], [MAC, down]])
  const r = await worker.fetch(new Request('https://babsonradio.com/api/nowplaying'), { BACKUP_URL: BACKUP, ORIGIN_BACKUP_URL: MAC })
  assert.equal(r.status, 503)
  assert.match(r.headers.get('content-type'), /json/)
})

test('A redirect from the Mac points back at babsonradio.com, not the tunnel hostname', async () => {
  fakeFetch([['https://babsonradio.com', paused], [MAC, () => new Response(null, { status: 307, headers: { location: MAC + '/auth?next=%2Fstudio' } })]])
  const r = await worker.fetch(page('/studio'), { BACKUP_URL: BACKUP, ORIGIN_BACKUP_URL: MAC })
  assert.equal(r.status, 307)
  assert.equal(r.headers.get('location'), 'https://babsonradio.com/auth?next=%2Fstudio')
})

test('Requests to the Mac hostname itself pass straight through (no loop)', async () => {
  const calls = fakeFetch([[MAC, ok('mac direct')]])
  const r = await worker.fetch(new Request(MAC + '/', { headers: { accept: 'text/html' } }), { BACKUP_URL: BACKUP, ORIGIN_BACKUP_URL: MAC })
  assert.equal(await r.text(), 'mac direct')
  assert.equal(calls.length, 1)
})

test('/br-backup/ files still come from the Pages project', async () => {
  const calls = fakeFetch([[BACKUP, ok('img')]])
  await worker.fetch(new Request('https://babsonradio.com/br-backup/img/beaver.png'), { BACKUP_URL: BACKUP, ORIGIN_BACKUP_URL: MAC })
  assert.equal(calls[0].url, BACKUP + '/br-backup/img/beaver.png')
})
