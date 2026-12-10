import test from 'node:test'
import assert from 'node:assert/strict'
import { ARTS_MENU, EBOARD_MENU, backHome, can, canGrant, canOpenPortal, homeOf, isPeopleStaff, portalsFor, shellFor, strikeKindsFor } from './portals.ts'

test('who opens which portal', () => {
  assert.deepEqual(portalsFor('admin'), ['admin', 'eboard', 'arts'])
  assert.deepEqual(portalsFor('director'), ['eboard'])
  assert.deepEqual(portalsFor('arts'), ['arts'])
  assert.deepEqual(portalsFor('student'), [])
  assert.deepEqual(portalsFor('whatever'), [])
  assert.equal(canOpenPortal('director', 'admin'), false)
  assert.equal(canOpenPortal('arts', 'eboard'), false)
  assert.equal(homeOf('director'), '/eboard'); assert.equal(homeOf('arts'), '/arts'); assert.equal(homeOf('admin'), '/eboard'); assert.equal(homeOf('guest'), null)
  assert.equal(shellFor('director'), 'eboard'); assert.equal(backHome('student'), '/')
})

test('only admins and BabsonARTS grant staff roles; E-board never do', () => {
  for (const t of ['arts', 'director', 'admin']) {
    assert.equal(canGrant('admin', t), true); assert.equal(canGrant('arts', t), true); assert.equal(canGrant('director', t), false)
    assert.equal(canGrant('student', t), false)
  }
  assert.equal(canGrant('admin', 'student'), false)
})

test('bans are for BabsonARTS and Admins; E-board can issue plain strikes', () => {
  assert.deepEqual(strikeKindsFor('director'), ['strike'])
  assert.deepEqual(strikeKindsFor('arts'), ['strike', 'ban-studio', 'ban-semester'])
  assert.deepEqual(strikeKindsFor('admin'), ['strike', 'ban-studio', 'ban-semester'])
  assert.deepEqual(strikeKindsFor('student'), [])
  assert.equal(can('director', 'banStudio'), false)
})

test('E-board get the shared people tools plus shows, posters and events, but not server or password powers', () => {
  for (const p of ['permissions', 'trainings', 'strikes', 'histories', 'quietHours', 'notes', 'approveShows', 'posters', 'events', 'instagram'] as const) assert.equal(can('director', p), true, p)
  for (const p of ['server', 'passwords', 'expert', 'grantStaff', 'banStudio', 'excuseStrike'] as const) assert.equal(can('director', p), false, p)
  assert.equal(can('arts', 'posters'), true) // both E-board and BabsonARTS use the poster maker
  assert.equal(can('arts', 'approveShows'), false)
  assert.equal(can('admin', 'server'), true)
  assert.equal(isPeopleStaff('arts') && isPeopleStaff('director') && isPeopleStaff('admin'), true)
  assert.equal(isPeopleStaff('student'), false)
})

test('menus: no admin-only page for E-board, no all caps, no word settings', () => {
  const all = [...EBOARD_MENU, ...ARTS_MENU].flatMap(g => [g.title, ...g.links.flatMap(l => [l.title, l.text])])
  for (const s of all) { assert.notEqual(s, s.toUpperCase().replace(/[^A-Z]/g, '') ? s.toUpperCase() : '', s); assert.equal(/settings/i.test(s), false, s) }
  const hrefs = EBOARD_MENU.flatMap(g => g.links.map(l => l.href))
  for (const bad of ['/admin/server-load', '/admin/expert', '/admin/users', '/admin/listening-limits', '/admin/launch-email', '/admin/tests', '/admin/media']) assert.equal(hrefs.includes(bad), false, bad)
  assert.equal(ARTS_MENU.flatMap(g => g.links).some(l => l.href === '/arts/bans'), true)
  assert.equal(hrefs.includes('/arts/bans'), false)
})

import { readFileSync } from 'node:fs'
import { canDeleteNote, importantNotes, shapeNote } from './staffNotes.ts'
import { contentWord, shapeProfile } from './userProfile.ts'
const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

test('notes: writer, BabsonARTS and Admins can remove; important notes expire after two weeks', () => {
  assert.equal(canDeleteNote('director', 'a', 'a'), true)
  assert.equal(canDeleteNote('director', 'a', 'b'), false)
  assert.equal(canDeleteNote('arts', 'a', 'b'), true)
  assert.equal(canDeleteNote('admin', 'a', 'b'), true)
  const now = Date.now()
  const n = (id: string, important: boolean, age: number) => shapeNote(id, { text: 'x', important, at: now - age })
  assert.deepEqual(importantNotes([n('old', true, 20 * 86_400_000), n('plain', false, 1000), n('new', true, 1000)], now).map(x => x.id), ['new'])
})

test('history marks each show clean or explicit allowed', () => {
  assert.equal(contentWord(true), 'Clean'); assert.equal(contentWord(false), 'Explicit allowed'); assert.equal(contentWord(undefined), '')
  const p = shapeProfile({ firstName: 'A', level: 'student' }, [{ id: '1', title: 't', startAt: 1, type: 'live', status: 'approved', cleanHours: false }], 0)
  assert.equal(p.shows[0].content, 'Explicit allowed')
})

test('server wiring: bans need BabsonARTS, staff roles need BabsonARTS, people tools open to all three', () => {
  assert.match(src('app/api/admin/strikes/add/route.ts'), /kind !== 'manual'\) await requireArts/)
  assert.match(src('app/api/arts/staff/route.ts'), /requireArts/)
  for (const f of ['app/api/portal/people/route.ts', 'app/api/portal/quiet-hours/route.ts', 'app/api/portal/notes/route.ts', 'app/api/admin/training/route.ts', 'app/api/admin/users/profile/route.ts']) assert.match(src(f), /requirePeopleStaff/, f)
  // the portal people route can never change a role, only badges
  assert.doesNotMatch(src('app/api/portal/people/route.ts'), /update\.level/)
  // quiet hours touch one setting only
  assert.match(src('app/api/portal/quiet-hours/route.ts'), /const KEY = 'studio\.quiet'/)
})

import { developerLinks } from './developerLinks.ts'
test('Developer settings group: admin-only pages, none of the E-board pages, no duplicates', () => {
  const hrefs = developerLinks().map(l => l.href)
  for (const h of ['/admin/server-load', '/admin/expert', '/admin/users', '/admin/listening-limits', '/admin/launch-email']) assert.ok(hrefs.includes(h), h)
  const eb = new Set(EBOARD_MENU.flatMap(g => g.links.map(l => l.href)))
  for (const h of hrefs) assert.equal(eb.has(h), false, h)
  assert.equal(new Set(hrefs).size, hrefs.length)
})

test('instant approval and scheduling events are for E-board and Admins only', () => {
  assert.equal(can('director', 'instantApprove'), true)
  assert.equal(can('admin', 'instantApprove'), true)
  for (const l of ['guest', 'student', 'arts']) assert.equal(can(l, 'instantApprove'), false, l)
  for (const l of ['guest', 'student', 'arts']) assert.equal(can(l, 'events'), false, l)
  assert.equal(can('director', 'events'), true)
})
