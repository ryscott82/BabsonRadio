import test from 'node:test'
import assert from 'node:assert/strict'
import { stageZoom } from '../components/room/stageFit.ts'

test('the room is never wider than the window, so the avatar and the wall papers are never cut off', () => {
  for (const w of [800, 820, 834, 1024, 1180, 1200, 1280, 1366, 1440, 1600, 1920, 2560]) for (const h of [500, 700, 800, 1000, 1400]) for (const fit of [undefined, 900, 1100]) {
    const z = stageZoom(w, h, fit)
    assert.ok(z * 1600 <= w + 0.001 || z === 0.5, `${w}x${h} fit ${fit} zoom ${z}`)
  }
})
test('a short window shrinks a one-screen page to fit its height', () => {
  assert.ok(stageZoom(1920, 600, 900) < stageZoom(1920, 1400, 900))
  assert.equal(stageZoom(1920, 600, 900), 600 / 900)
})
