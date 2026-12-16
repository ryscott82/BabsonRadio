import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { fileFor, firebaseConfig, fromLocalPage, KEY_STANDIN, proxy, serveFile, withKey } from '../lib/localpage.mjs'

const www = mkdtempSync(join(tmpdir(), 'www-'))
mkdirSync(join(www, '_next', 'static'), { recursive: true })
writeFileSync(join(www, 'booth.html'), '<!DOCTYPE html><html><head><title>x</title></head><body></body></html>')
writeFileSync(join(www, '_next', 'static', 'a.js'), `const k="${KEY_STANDIN}"`)

const fakeRes = () => { const r = { code: 0, h: {}, body: '' }; r.writeHead = (c, h) => { r.code = c; r.h = h }; r.end = b => { r.body += b ? String(b) : '' }; r.on = r.once = r.emit = () => r; r.write = b => { r.body += b; return true }; return r }

test('only files inside www are served, /booth is the page', () => {
  assert.equal(fileFor(www, '/booth'), join(www, 'booth.html'))
  assert.equal(fileFor(www, '/_next/static/a.js'), join(www, '_next', 'static', 'a.js'))
  assert.equal(fileFor(www, '/../helper.mjs'), null)
  assert.equal(fileFor(www, '/%2e%2e/.env'), null)
  assert.equal(fileFor(www, '/x%00'), null)
})

test('only the page the helper served gets the files and the website calls', () => {
  assert.equal(fromLocalPage({ origin: 'http://127.0.0.1:7781' }, 7781), true)
  assert.equal(fromLocalPage({ origin: 'https://evil.example' }, 7781), false)
  assert.equal(fromLocalPage({ origin: 'https://babsonradio.com' }, 7781), false)
  assert.equal(fromLocalPage({ 'sec-fetch-site': 'same-origin' }, 7781), true)
  assert.equal(fromLocalPage({ 'sec-fetch-site': 'cross-site' }, 7781), false)
  assert.equal(fromLocalPage({}, 7781), false)
})

test('the page code gets the real Firebase web key in place of the stand-in', () => {
  const cfg = firebaseConfig({ FIREBASE_API_KEY: 'AIzaReal' })
  assert.equal(cfg.projectId, 'babson-radio'); assert.equal(cfg.authDomain, 'babson-radio.firebaseapp.com')
  assert.equal(withKey(`a="${KEY_STANDIN}"`, cfg), 'a="AIzaReal"')
  const r = fakeRes()
  assert.equal(serveFile(www, '/_next/static/a.js', r, cfg), true)
  assert.equal(r.body, 'const k="AIzaReal"')
  const p = fakeRes()
  assert.equal(serveFile(www, '/booth', p, cfg), true)
  assert.equal(p.code, 200); assert.match(p.h['permissions-policy'], /microphone=\(self\)/)
  assert.equal(serveFile(www, '/nope.js', fakeRes(), cfg), false)
})

test('/api calls go to the website with the page headers, and a dead network says so', async () => {
  const req = Readable.from([Buffer.from('{"a":1}')]); req.method = 'POST'; req.url = '/api/booth/session?x=1'
  req.headers = { authorization: 'Bearer t', 'content-type': 'application/json', cookie: 'no', 'x-booth-nonce': 'n' }
  let seen
  const r = fakeRes()
  await proxy(req, r, 'https://site.example', async (u, o) => { seen = { u, o }; return new Response('{"ok":true}', { status: 200, headers: { 'content-type': 'application/json' } }) })
  assert.equal(seen.u, 'https://site.example/api/booth/session?x=1')
  assert.equal(seen.o.headers.authorization, 'Bearer t'); assert.equal(seen.o.headers.cookie, undefined); assert.equal(seen.o.headers['x-booth-nonce'], 'n')
  assert.equal(String(seen.o.body), '{"a":1}'); assert.equal(r.code, 200); assert.equal(r.body, '{"ok":true}')
  const req2 = Readable.from([]); req2.method = 'GET'; req2.url = '/api/booth/idle'; req2.headers = {}
  const r2 = fakeRes()
  await proxy(req2, r2, 'https://site.example', async () => { throw new Error('offline') })
  assert.equal(r2.code, 502); assert.match(r2.body, /BR-BTH-005/)
})
