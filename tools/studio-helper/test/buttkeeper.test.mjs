import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createButtKeeper } from '../lib/buttkeeper.mjs'

function rig(over = {}) {
  let t = 0, up = false, restarts = 0
  const k = createButtKeeper({
    status: () => (up ? Promise.resolve({}) : Promise.reject(new Error('No butt instance running'))),
    restart: async () => { restarts++; return over.comesBack === false ? 'no-answer' : (up = true, 'started') },
    restarting: () => false, standDown: () => !!over.standDown, now: () => t,
  })
  return { k, at: s => { t = s * 1000 }, up: v => { up = v }, restarts: () => restarts }
}

test('a BUTT that stops answering is brought back after 45 s, not before', async () => {
  const r = rig()
  r.at(0); assert.equal(await r.k.tick(), 'down')
  r.at(30); assert.equal(await r.k.tick(), 'down')
  assert.equal(r.restarts(), 0)
  r.at(45); assert.equal(await r.k.tick(), 'restart:started')
  r.at(60); assert.equal(await r.k.tick(), 'ok')
  assert.equal(r.restarts(), 1)
})

test('a BUTT that answers is left alone', async () => {
  const r = rig(); r.up(true)
  for (let s = 0; s < 600; s += 15) { r.at(s); assert.equal(await r.k.tick(), 'ok') }
  assert.equal(r.restarts(), 0)
})

test('if it does not come back, each try waits longer (1, 2, 4 minutes...)', async () => {
  const r = rig({ comesBack: false })
  const tries = []
  for (let s = 0; s <= 1200; s += 15) { r.at(s); if ((await r.k.tick()).startsWith('restart')) tries.push(s) }
  assert.deepEqual(tries.slice(0, 4), [45, 105, 225, 465])
})

test('stands down while the booth panel is closed by an admin, or during a restart', async () => {
  const r = rig({ standDown: true })
  r.at(0); await r.k.tick(); r.at(100); assert.equal(await r.k.tick(), 'standing-down')
  assert.equal(r.restarts(), 0)
  const busy = createButtKeeper({ status: () => Promise.reject(new Error('x')), restart: async () => 'x', restarting: () => true, standDown: () => false, now: () => 0 })
  assert.equal(await busy.tick(), 'wait')
})
