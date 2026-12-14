import test from 'node:test'
import assert from 'node:assert/strict'
import { portalSearch } from './portalSearch.ts'

test('E-board search finds its own pages, title matches first', () => {
  const r = portalSearch('eboard', false, 'show requests')
  assert.ok(r.length > 0)
  assert.equal(r[0].href, '/admin/slots')
})

test('settings show up for Admins only', () => {
  assert.ok(portalSearch('eboard', true, 'auto dj').some(h => h.href.startsWith('/admin/expert?focus=')))
  assert.ok(!portalSearch('eboard', false, 'auto dj').some(h => h.href.startsWith('/admin/expert?focus=')))
})

test('BabsonARTS search stays inside its portal for non-admins', () => {
  const r = portalSearch('arts', false, 'quiet')
  assert.ok(r.some(h => h.href === '/arts/quiet-hours'))
  assert.ok(r.every(h => !h.href.startsWith('/admin/expert')))
})

test('an empty search finds nothing, and results are capped', () => {
  assert.deepEqual(portalSearch('eboard', true, '   '), [])
  assert.ok(portalSearch('eboard', true, 'a', 5).length <= 5)
})
