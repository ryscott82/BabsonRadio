import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createMicVolume } from '../lib/micvolume.mjs'

const fake = join(dirname(fileURLToPath(import.meta.url)), 'fake-micvol.mjs')
const homeFile = () => join(mkdtempSync(join(tmpdir(), 'micvol-')), 'mic-level.json')

test('auto level moves the mic relative to where it was, and turning it off puts it back', async () => {
  const file = homeFile()
  const m = createMicVolume({ command: [process.execPath, fake], homeFile: file })
  assert.equal(await m.check(), true)
  assert.deepEqual(m.state(), { available: true, db: 0, error: '' })
  assert.equal(await m.set(2.5), 2.5)
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).homeDb, -6, 'the home level is remembered on disk')
  assert.equal(await m.set(-3), -3)
  assert.equal(m.state().db, -3)
  assert.equal(await m.set(0), 0)
  assert.equal(existsSync(file), false, 'back home: nothing to remember')
  assert.equal(await m.set(0), 0, 'off again does nothing')
  m.close()
})

test('a helper restart mid-show still knows the home level', async () => {
  const file = homeFile()
  const a = createMicVolume({ command: [process.execPath, fake], homeFile: file })
  await a.set(4)
  const b = createMicVolume({ command: [process.execPath, fake], homeFile: file }) // new tool starts at -6 again, like a level moved by hand
  assert.equal(await b.set(0), 0)
  assert.equal(existsSync(file), false)
  a.close(); b.close()
})

test('no tool (not Windows, or turned off) means auto level is simply unavailable', async () => {
  const m = createMicVolume({ command: null, homeFile: homeFile() })
  assert.equal(await m.check(), false)
  assert.equal(m.state().available, false)
  await assert.rejects(m.set(3))
})
