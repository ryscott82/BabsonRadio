import test from 'node:test'
import assert from 'node:assert/strict'
import { buildAppConfig } from './appConfig.ts'
import { APP_ROWS } from './appConfigRows.ts'
import { BY_KEY, planPatch, defaultsOf } from './adminSettings.ts'

test('an empty document gives safe defaults: nothing blocks the app, everything is on', () => {
  const c = buildAppConfig({})
  assert.equal(c.schema, 1)
  assert.equal(c.rev, 0)
  assert.equal(c.update.minVersion, 0)
  assert.equal(c.maintenance.on, false)
  assert.equal(c.tabs[0].id, 'live')
  assert.ok(c.tabs.every(t => t.visible))
  assert.equal(c.features.reactions, true)
  assert.equal(c.features.eqMode, 'spectrum')
  assert.ok(c.library.categories.every(x => x.visible))
})

test('stored values come through, bad values fall back to the default', () => {
  const c = buildAppConfig({ rev: 7, update: { minVersion: 12 }, maintenance: { on: true, message: 'Back at 3' }, tabs: { library: false }, features: { reactions: false, eqMode: 'nope' }, limits: { listenRefreshSec: 5 } })
  assert.equal(c.rev, 7)
  assert.equal(c.update.minVersion, 12)
  assert.equal(c.maintenance.on, true)
  assert.equal(c.tabs.find(t => t.id === 'library')?.visible, false)
  assert.equal(c.features.reactions, false)
  assert.equal(c.features.eqMode, 'spectrum')
  assert.equal(c.limits.listenRefreshSec, 720)
})

test('every app row is in the settings table with the app store, and the keys are unique', () => {
  assert.equal(new Set(APP_ROWS.map(r => r.key)).size, APP_ROWS.length)
  for (const r of APP_ROWS) { assert.equal(r.store, 'app'); assert.ok(BY_KEY.get(r.key), r.key) }
})

test('a patch can turn a tab off and is checked against the table', () => {
  const ok = planPatch(defaultsOf(), { 'app.tab.library': false })
  assert.equal(ok.errors.length, 0)
  assert.equal(ok.changes.length, 1)
  assert.ok(planPatch(defaultsOf(), { 'app.update.minVersion': -1 }).errors.length > 0)
})
