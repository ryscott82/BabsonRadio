import test from 'node:test'
import assert from 'node:assert/strict'
import { fillZoom, stageZoom } from '../components/room/stageFit.ts'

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

test('a portrait tablet zooms the room to fill the height, trimming no more than the side shelves', () => {
  const z = fillZoom(820, 1180, 1650)
  assert.ok(z > stageZoom(820, 1180) && Math.abs(z * 1650 - 1180) < 1, `zoom ${z}`)
  assert.ok((z * 1600 - 820) / 2 / z <= 258)
  assert.equal(fillZoom(1440, 900, 1650), stageZoom(1440, 900)) // landscape: unchanged
  assert.equal(fillZoom(834, 1194, 2600), stageZoom(834, 1194)) // a room taller than the window: unchanged
  assert.ok((fillZoom(820, 1180, 900) * 1600 - 820) / 2 / fillZoom(820, 1180, 900) <= 258.01) // a short room stops at the side shelves
})
