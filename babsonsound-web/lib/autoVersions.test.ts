import test from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_CONFIG, azuraTarget, azuraTargets, canPlayAt, groupAzuraPlaylists, isCleanTime, planAutoBlocks, sanitizeConfig, splitAtCleanHours } from './autoschedule.ts'

const HOUR = 3_600_000
const TZ = 'America/New_York'
// Dec 15 2026, local midnight in New York = 05:00 UTC
const DAY = Date.UTC(2026, 11, 15, 5)
const cfg = sanitizeConfig({
  ...DEFAULT_CONFIG, timezone: TZ,
  playlists: [{ name: 'Pop', clean: 'Pop (Clean)', explicit: 'Pop (Explicit)' }, { name: 'Rap', explicit: 'Rap' }, { name: 'Coffee Shop Lounge' }],
  mix: {},
})

test('clean hours are 6 AM to 8 PM station time', () => {
  assert.equal(isCleanTime(cfg, DAY + 5.5 * HOUR), false)
  assert.equal(isCleanTime(cfg, DAY + 6 * HOUR), true)
  assert.equal(isCleanTime(cfg, DAY + 19.75 * HOUR), true)
  assert.equal(isCleanTime(cfg, DAY + 20 * HOUR), false)
})

test('versions: the clean one by day, the explicit one at night; explicit-only waits for night', () => {
  assert.equal(azuraTarget(cfg, 'Pop', true), 'Pop (Clean)')
  assert.equal(azuraTarget(cfg, 'Pop', false), 'Pop (Explicit)')
  assert.equal(azuraTarget(cfg, 'Rap', true), null)
  assert.equal(azuraTarget(cfg, 'Rap', false), 'Rap')
  assert.equal(azuraTarget(cfg, 'Coffee Shop Lounge', true), 'Coffee Shop Lounge')
  assert.deepEqual(azuraTargets(cfg, 'Pop'), ['Pop (Clean)', 'Pop (Explicit)'])
  assert.equal(canPlayAt(cfg, 'Rap', true), false); assert.equal(canPlayAt(cfg, 'Rap', false), true); assert.equal(canPlayAt(cfg, 'Pop', true), true)
})

test('the planner never puts an explicit-only playlist in the clean hours, and no block crosses 6 AM or 8 PM', () => {
  const blocks = planAutoBlocks({ cfg, fromMs: DAY, untilMs: DAY + 3 * 24 * HOUR, busy: [], weekly: [] })
  assert.ok(blocks.some(b => b.label === 'Rap'), 'Rap plays at night')
  for (const b of blocks) {
    if (b.label === 'Rap') for (const piece of splitAtCleanHours(cfg, b.startMs, b.endMs)) assert.equal(piece.clean, false)
  }
  // Every 15 minutes of the clean hours: never Rap.
  for (let t = DAY; t < DAY + 3 * 24 * HOUR; t += 15 * 60_000) {
    if (!isCleanTime(cfg, t)) continue
    assert.notEqual(blocks.find(b => b.startMs <= t && b.endMs > t)?.label, 'Rap')
  }
})

test('splitting a block at the clean-hour edges', () => {
  const parts = splitAtCleanHours(cfg, DAY + 19 * HOUR, DAY + 22 * HOUR)
  assert.deepEqual(parts.map(p => [(p.startMs - DAY) / HOUR, (p.endMs - DAY) / HOUR, p.clean]), [[19, 20, true], [20, 22, false]])
  assert.equal(splitAtCleanHours(cfg, DAY + 4 * HOUR, DAY + 7 * HOUR).length, 2)
  assert.equal(splitAtCleanHours(cfg, DAY + 8 * HOUR, DAY + 9 * HOUR).length, 1)
})

test('AzuraCast playlists are grouped: Clean/Explicit pairs become one, a lone Explicit is explicit-only, others keep their name', () => {
  const names = ['Backup (always on)', 'Chill R&B (Clean)', 'Chill R&B (Explicit)', 'Christmas', 'Party (Explicit)', 'Pop (Clean)', 'Pop (Explicit)', 'Rap', 'Pop Hits', 'Coffee Shop Lounge']
  const have = sanitizeConfig({ ...DEFAULT_CONFIG, playlists: [{ name: 'Pop Hits' }, { name: 'Coffee Shop Lounge' }] })
  const out = groupAzuraPlaylists(names, have)
  assert.deepEqual(out, [
    { name: 'Backup (always on)' },
    { name: 'Chill R&B', clean: 'Chill R&B (Clean)', explicit: 'Chill R&B (Explicit)' },
    { name: 'Christmas' },
    { name: 'Party', explicit: 'Party (Explicit)' },
    { name: 'Pop', clean: 'Pop (Clean)', explicit: 'Pop (Explicit)' },
    { name: 'Rap', explicit: 'Rap' },
  ])
  // Once added, they are not offered again.
  assert.deepEqual(groupAzuraPlaylists(names, sanitizeConfig({ ...DEFAULT_CONFIG, playlists: [...have.playlists, ...out] })), [])
})

test('versions survive a save; empty ones are dropped', () => {
  const c = sanitizeConfig({ ...DEFAULT_CONFIG, playlists: [{ name: 'Pop', clean: ' Pop (Clean) ', explicit: '' }] })
  assert.deepEqual(c.playlists, [{ name: 'Pop', clean: 'Pop (Clean)' }])
})
