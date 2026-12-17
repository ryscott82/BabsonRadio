import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { attestSig as siteAttestSig, cleanSig as siteCleanSig, signToken as siteSign, verifyAttest as siteVerifyAttest, verifyToken as siteVerify } from '../../babsonsound-web/lib/booth.ts'
import { attestOk, attestSig, cleanSig, readToken, signToken, verifyToken } from '../src/tokens.ts'

const SECRET = 'a'.repeat(40)
const claims = (o = {}) => ({ u: 'uid1', n: 'Sam Host', s: 'sess1', l: true, r: true, x: false, exp: Date.now() + 600_000, ...o })

test('a token the Worker signs verifies with the site and helper code (lib/booth.ts), byte for byte', async () => {
  const c = claims()
  const mine = await signToken(SECRET, c)
  assert.equal(mine, siteSign(SECRET, c))
  assert.deepEqual(siteVerify(SECRET, mine), c)
})

test('a token the site signs verifies in the Worker; wrong secret, tampering and expiry are refused', async () => {
  const t = siteSign(SECRET, claims())
  assert.equal((await verifyToken(SECRET, t))?.u, 'uid1')
  assert.equal(await verifyToken('b'.repeat(40), t), null)
  const [body, sig] = t.split('.')
  assert.equal(await verifyToken(SECRET, body + 'x.' + sig), null)
  assert.equal(await verifyToken(SECRET, t + '.extra'), null)
  const old = siteSign(SECRET, claims({ exp: Date.now() - 1000 }))
  assert.equal(await verifyToken(SECRET, old), null)
  assert.equal((await readToken(SECRET, old))?.u, 'uid1', 'readToken still reads an expired token (recordings retry for days)')
  assert.equal(await verifyToken(SECRET, ''), null)
})

test('the studio helper attest (same HMAC as helper.mjs) verifies in the Worker, and the reverse', async () => {
  const nonce = `${Date.now()}.abcDEF123456`
  const sig = siteAttestSig(SECRET, nonce)
  assert.equal(await attestOk(SECRET, nonce, sig), true)
  assert.equal(await attestSig(SECRET, nonce), sig)
  assert.equal(siteVerifyAttest(SECRET, nonce, await attestSig(SECRET, nonce)), true)
  assert.equal(await attestOk(SECRET, nonce, sig.replace(/.$/, c => (c === '0' ? '1' : '0'))), false)
  assert.equal(await attestOk(SECRET, `${Date.now() - 10 * 60_000}.abcDEF123456`, sig), false, 'old nonce')
  assert.equal(await attestOk(SECRET, 'nope', sig), false)
})

test('clean signatures match, so the helper puts the Worker-approved title on the stream', async () => {
  assert.equal(await cleanSig(SECRET, 'Artist - Title'), siteCleanSig(SECRET, 'Artist - Title'))
})

test('helper.mjs still uses the same message formats (guards against the two drifting apart)', () => {
  const src = readFileSync(new URL('../../tools/studio-helper/helper.mjs', import.meta.url), 'utf8')
  for (const needle of ['`ctl:${body}`', '`attest:${nonce}`', '`clean:${text}`', "createHmac('sha256', SECRET)", "Buffer.from(sig, 'base64url')"]) assert.ok(src.includes(needle), needle)
})
