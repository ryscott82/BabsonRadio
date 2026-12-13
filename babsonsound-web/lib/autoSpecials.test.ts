import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_CONFIG, activeMainPlaylists, planAutoBlocks, sanitizeConfig, setShare, mixOf, type AutoConfig,
} from './autoschedule.ts'
import { SPECIAL_PRESETS, activeSpecial, coversDay, describeWhen, easterOf, levelFromShare, sanitizeSpecials, sharesFromLevels, type AutoSpecial, type SpecialWhen } from './autoSpecials.ts'

const HOUR = 3_600_000
const PL = (...n: string[]) => n.map(name => ({ name }))
const sp = (o: Partial<AutoSpecial> & Pick<AutoSpecial, 'id' | 'when'>): AutoSpecial => ({ name: o.id, playlist: 'Holiday Classics', share: 1, ...o })
const at = (y: number, m: number, d: number, minutes = 600) => ({ y, m, d, minutes })

const cfgWith = (extra: Record<string, unknown> = {}): AutoConfig => sanitizeConfig({
  ...DEFAULT_CONFIG, timezone: 'UTC',
  playlists: [{ name: 'Pop Hits' }, { name: 'Jazz House' }, { name: 'Holiday Classics', special: true }],
  mix: { 'pop hits': { morning: 0.5, afternoon: 0.5, evening: 0.5, weekdayNight: 0.5, weekendNight: 0.5 }, 'jazz house': { morning: 0.5, afternoon: 0.5, evening: 0.5, weekdayNight: 0.5, weekendNight: 0.5 } },
  ...extra,
})
const plan = (cfg: AutoConfig, from: number, hours: number, busy: { startMs: number; endMs: number }[] = []) =>
  planAutoBlocks({ cfg, fromMs: from, untilMs: from + hours * HOUR, busy, weekly: [] })

test('date rules: fixed days, a range, nth weekday, last weekday, Easter, and a range over New Year', () => {
  assert.ok(coversDay({ type: 'days', from: [10, 31], to: [10, 31] }, 2026, 10, 31))
  assert.ok(!coversDay({ type: 'days', from: [10, 31], to: [10, 31] }, 2026, 10, 30))
  const xmas = { type: 'days', from: [12, 1], to: [12, 25] } as SpecialWhen
  assert.ok(coversDay(xmas, 2026, 12, 1) && coversDay(xmas, 2031, 12, 25) && !coversDay(xmas, 2026, 12, 26))
  const winter = { type: 'days', from: [12, 20], to: [1, 5] } as SpecialWhen
  assert.ok(coversDay(winter, 2026, 12, 31) && coversDay(winter, 2027, 1, 3) && !coversDay(winter, 2027, 1, 6))
  const once = { type: 'days', from: [12, 20], to: [1, 5], year: 2026 } as SpecialWhen
  assert.ok(coversDay(once, 2026, 12, 25) && coversDay(once, 2027, 1, 2) && !coversDay(once, 2028, 1, 2) && !coversDay(once, 2027, 12, 25))
  const thanks = SPECIAL_PRESETS.find(p => p.key === 'thanksgiving')!.when
  assert.ok(coversDay(thanks, 2026, 11, 26) && !coversDay(thanks, 2026, 11, 19)) // 4th Thursday of Nov 2026
  const memorial = SPECIAL_PRESETS.find(p => p.key === 'memorial')!.when
  assert.ok(coversDay(memorial, 2026, 5, 25) && !coversDay(memorial, 2026, 5, 18)) // last Monday of May 2026
  assert.deepEqual(easterOf(2026), [4, 5]); assert.deepEqual(easterOf(2027), [3, 28])
  assert.ok(coversDay({ type: 'easter', offset: 0 }, 2027, 3, 28))
})

test('a special with hours, including one that runs past midnight', () => {
  const s = sp({ id: 'hw', when: { type: 'days', from: [10, 31], to: [10, 31] }, hours: { start: '18:00', end: '02:00' } })
  assert.ok(activeSpecial([s], at(2026, 10, 31, 19 * 60)))
  assert.ok(!activeSpecial([s], at(2026, 10, 31, 12 * 60)))
  assert.ok(activeSpecial([s], at(2026, 11, 1, 60)), 'the early hours after midnight still belong to Halloween night')
  assert.ok(!activeSpecial([s], at(2026, 10, 31, 60)), 'but 1am on the 31st is not')
})

test('overlaps: a one-time special beats a yearly one, and a shorter span beats a longer one', () => {
  const season = sp({ id: 'season', when: { type: 'days', from: [12, 1], to: [12, 25] } })
  const eve = sp({ id: 'eve', when: { type: 'days', from: [12, 24], to: [12, 24] } })
  assert.equal(activeSpecial([season, eve], at(2026, 12, 24))?.id, 'eve')
  assert.equal(activeSpecial([season, eve], at(2026, 12, 10))?.id, 'season')
  const party = sp({ id: 'party', when: { type: 'days', from: [12, 1], to: [12, 31], year: 2026 } })
  assert.equal(activeSpecial([eve, party], at(2026, 12, 24))?.id, 'party')
  assert.equal(activeSpecial([{ ...eve, enabled: false }], at(2026, 12, 24)), undefined)
})

test('the planner plays the special playlist all day on a special day, and the normal mix otherwise', () => {
  const cfg = cfgWith({ specials: [sp({ id: 'eve', when: { type: 'days', from: [12, 24], to: [12, 24] } })] })
  const day = plan(cfg, Date.UTC(2026, 11, 24), 24)
  assert.ok(day.length && day.every(b => b.label === 'Holiday Classics' && b.ruleId === 'special:eve'))
  const other = plan(cfg, Date.UTC(2026, 11, 22), 24)
  assert.ok(other.every(b => b.label !== 'Holiday Classics'))
})

test('a special never plays over a booked show', () => {
  const cfg = cfgWith({ specials: [sp({ id: 'eve', when: { type: 'days', from: [12, 24], to: [12, 24] } })] })
  const show = { startMs: Date.UTC(2026, 11, 24, 14), endMs: Date.UTC(2026, 11, 24, 16) }
  const day = plan(cfg, Date.UTC(2026, 11, 24), 24, [show])
  assert.ok(day.every(b => b.endMs <= show.startMs || b.startMs >= show.endMs))
})

test('a special under 100% mixes in about that share of the airtime and the rest follows the usual mix', () => {
  const cfg = cfgWith({ specials: [sp({ id: 'season', share: 0.4, when: { type: 'days', from: [12, 1], to: [12, 25] } })] })
  const blocks = plan(cfg, Date.UTC(2026, 11, 8), 24 * 7)
  const min = (l: string) => blocks.filter(b => b.label === l).reduce((a, b) => a + (b.endMs - b.startMs), 0) / HOUR
  const total = blocks.reduce((a, b) => a + (b.endMs - b.startMs), 0) / HOUR
  assert.ok(Math.abs(min('Holiday Classics') / total - 0.4) < 0.06, `holiday share ${min('Holiday Classics') / total}`)
  assert.ok(min('Pop Hits') > 0 && min('Jazz House') > 0)
})

test('special-occasion playlists stay out of the normal mix and the vote list', () => {
  const cfg = cfgWith()
  assert.deepEqual(activeMainPlaylists(cfg), ['Pop Hits', 'Jazz House'])
  assert.equal('holiday classics' in cfg.mix, false)
  for (const part of ['morning', 'afternoon', 'evening', 'weekdayNight', 'weekendNight'] as const) {
    assert.equal(Math.round((mixOf(cfg, 'Pop Hits', part) + mixOf(cfg, 'Jazz House', part)) * 100), 100)
  }
  assert.ok(plan(cfg, Date.UTC(2026, 5, 1), 24 * 3).every(b => b.label !== 'Holiday Classics'))
  const next = setShare(cfg, 'Pop Hits', 'morning', 0.7)
  assert.equal(next['pop hits'].morning, 0.7); assert.equal(next['jazz house'].morning, 0.3)
})

test('specials are cleaned on save: unknown playlist or bad dates are dropped, shares are limited', () => {
  const names = ['Holiday Classics']
  const out = sanitizeSpecials([
    { id: 'a', name: 'ok', playlist: 'holiday classics', when: { type: 'days', from: [12, 1], to: [12, 25] }, share: 5 },
    { id: 'b', playlist: 'Nope', when: { type: 'days', from: [12, 1], to: [12, 25] } },
    { id: 'c', playlist: 'Holiday Classics', when: { type: 'days', from: [2, 31], to: [3, 1] } },
    { id: 'd', playlist: 'Holiday Classics', when: { type: 'nth', month: 11, weekday: 4, nth: 4 }, share: 0, hours: { start: '18:00', end: 'x' } },
  ], names)
  assert.deepEqual(out.map(s => s.id), ['a', 'd'])
  assert.equal(out[0].playlist, 'Holiday Classics'); assert.equal(out[0].share, 1)
  assert.equal(out[1].share, 0.1); assert.equal(out[1].hours, undefined)
  assert.equal(describeWhen(out[0].when), 'Dec 1–25 · every year')
  // removing the playlist from the list drops its specials
  assert.equal(sanitizeConfig({ ...cfgWith({ specials: out }), playlists: PL('Pop Hits') , specials: out }).specials.length, 0)
})

test('the words are relative weights that adapt to the number of playlists', () => {
  assert.deepEqual(sharesFromLevels([2, 2, 2, 2]), [0.25, 0.25, 0.25, 0.25])
  assert.deepEqual(sharesFromLevels([2, 2, 2, 3]), [0.2, 0.2, 0.2, 0.4]) // Often = 4, Sometimes = 2
  assert.deepEqual(sharesFromLevels([2, 2, 2, 4]), [0.14, 0.14, 0.14, 0.58]) // Mostly = 8
  assert.deepEqual(sharesFromLevels([0, 3]), [0, 1])
  assert.deepEqual(sharesFromLevels([0, 0, 0]).map(x => Math.round(x * 100)).reduce((a, b) => a + b, 0), 100)
  for (const levels of [[1, 2, 3], [4, 4, 0, 1, 2], [2, 2, 2, 2, 2, 2, 2]]) assert.equal(Math.round(sharesFromLevels(levels).reduce((a, b) => a + b, 0) * 100), 100)
  assert.equal(levelFromShare(0, 4), 0); assert.equal(levelFromShare(0.25, 4), 2); assert.equal(levelFromShare(0.6, 4), 4)
})

test('saved words decide a part once every normal playlist has one; otherwise the numbers stay', () => {
  const words = { 'pop hits': { morning: 4, evening: 2 }, 'jazz house': { morning: 0, evening: 2 } }
  const cfg = cfgWith({ mixLevels: words })
  assert.equal(mixOf(cfg, 'Pop Hits', 'morning'), 1); assert.equal(mixOf(cfg, 'Jazz House', 'morning'), 0)
  assert.equal(mixOf(cfg, 'Pop Hits', 'evening'), 0.5)
  const partial = cfgWith({ mixLevels: { 'pop hits': { morning: 4 } } })
  assert.deepEqual(partial.mixLevels, {})
  assert.equal(mixOf(partial, 'Pop Hits', 'morning'), 0.5)
})
