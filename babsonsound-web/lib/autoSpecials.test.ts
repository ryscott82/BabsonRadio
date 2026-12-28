import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_CONFIG, activeMainPlaylists, inSeason, planAutoBlocks, sanitizeConfig, seedSeasons, mixOf, type AutoConfig,
} from './autoschedule.ts'
import { SPECIAL_PRESETS, activeSpecial, coversDay, describeWhen, easterOf, levelFromShare, sanitizeSpecials, sharesFromLevels, type AutoSpecial, type SpecialWhen } from './autoSpecials.ts'

const HOUR = 3_600_000
const PL = (...n: string[]) => n.map(name => ({ name }))
const sp = (o: Partial<AutoSpecial> & Pick<AutoSpecial, 'id' | 'when'>): AutoSpecial => ({ name: o.id, playlist: 'Holiday Classics', share: 1, ...o })
const at = (y: number, m: number, d: number, minutes = 600) => ({ y, m, d, minutes })

const cfgWith = (extra: Record<string, unknown> = {}): AutoConfig => sanitizeConfig({
  ...DEFAULT_CONFIG, timezone: 'UTC',
  playlists: [{ name: 'Top Hits' }, { name: 'Jazz House' }, { name: 'Holiday Classics', special: true }],
  mix: { 'top hits': { morning: 0.5, afternoon: 0.5, evening: 0.5, weekdayNight: 0.5, weekendNight: 0.5 }, 'jazz house': { morning: 0.5, afternoon: 0.5, evening: 0.5, weekdayNight: 0.5, weekendNight: 0.5 } },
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
  assert.ok(min('Top Hits') > 0 && min('Jazz House') > 0)
})

test('a seasonal playlist plays only in season, starts at Never in the mix, and is offered in votes only in season', () => {
  const cfg = cfgWith({ specials: [sp({ id: 'season', share: 0.4, when: { type: 'days', from: [12, 1], to: [12, 25] } })] })
  assert.equal(mixOf(cfg, 'Holiday Classics', 'morning'), 0)
  for (const part of ['morning', 'afternoon', 'evening', 'weekdayNight', 'weekendNight', 'overnight', 'weMorning', 'weAfternoon', 'weEvening', 'weOvernight'] as const) {
    assert.equal(Math.round((mixOf(cfg, 'Top Hits', part) + mixOf(cfg, 'Jazz House', part) + mixOf(cfg, 'Holiday Classics', part)) * 100), 100)
  }
  assert.ok(inSeason(cfg, 'Holiday Classics', 2026, 12, 10)); assert.ok(!inSeason(cfg, 'Holiday Classics', 2026, 12, 26)); assert.ok(inSeason(cfg, 'Top Hits', 2026, 12, 26))
  assert.deepEqual(activeMainPlaylists(cfg, Date.UTC(2026, 5, 1, 12)), ['Top Hits', 'Jazz House'])
  assert.deepEqual(activeMainPlaylists(cfg, Date.UTC(2026, 11, 10, 12)), ['Top Hits', 'Jazz House', 'Holiday Classics'])
  // Even set to Mostly in the grid, it never plays out of season.
  const loud = cfgWith({ specials: cfg.specials, mixLevels: Object.fromEntries(['top hits', 'jazz house', 'holiday classics'].map((k, i) => [k, { morning: i === 2 ? 4 : 2, afternoon: i === 2 ? 4 : 2, evening: i === 2 ? 4 : 2, weekdayNight: i === 2 ? 4 : 2, weekendNight: i === 2 ? 4 : 2, overnight: i === 2 ? 4 : 2 }])) })
  assert.ok(plan(loud, Date.UTC(2026, 11, 27), 48).every(b => b.label !== 'Holiday Classics'))
  assert.ok(plan(loud, Date.UTC(2026, 10, 20), 48).every(b => b.label !== 'Holiday Classics'))
  assert.ok(plan(loud, Date.UTC(2026, 11, 8), 48).some(b => b.label === 'Holiday Classics'))
})

test('Christmas and Halloween set themselves up once', () => {
  const base = sanitizeConfig({ ...DEFAULT_CONFIG, playlists: [{ name: 'Top Hits' }, { name: 'Christmas' }, { name: 'Halloween Hits' }] })
  const s = seedSeasons(base)
  assert.deepEqual(s.seeded, ['christmas', 'halloween', 'christmas-by-9pm'])
  assert.equal(s.playlists.find(p => p.name === 'Christmas')?.special, true)
  assert.deepEqual(s.specials.filter(x => x.playlist === 'Christmas').map(x => x.id), ['xmas-november', 'xmas-december', 'xmas-two-weeks', 'xmas-days'])
  // the ramp: Nov 1 one hour (noon to 1 PM), Dec 5 a third, Dec 15 half, Dec 24 all day, never Dec 26 or Oct 31
  const at = (y: number, m: number, d: number, h = 12) => activeSpecial(s.specials, { y, m, d, minutes: h * 60 })
  assert.equal(at(2027, 11, 1, 12)?.share, 1); assert.equal(at(2027, 11, 1, 17), undefined)
  assert.equal(at(2027, 12, 5)?.share, 0.33); assert.equal(at(2027, 12, 15)?.share, 0.5); assert.equal(at(2027, 12, 24)?.share, 1)
  assert.equal(at(2027, 12, 26), undefined)
  // not past 9 PM before Dec 23 (Ryan, Dec 17); all night Dec 23-25
  assert.equal(at(2027, 12, 5, 20)?.share, 0.33); assert.equal(at(2027, 12, 15, 22), undefined); assert.equal(at(2027, 12, 15, 3), undefined)
  assert.equal(at(2027, 12, 24, 23)?.share, 1)
  assert.ok(!inSeason(s, 'Christmas', 2027, 10, 31) && inSeason(s, 'Christmas', 2027, 11, 1) && !inSeason(s, 'Christmas', 2027, 12, 26))
  // Halloweekend 2027: Oct 31 is a Sunday, the nearest Saturday is Oct 30, so Thu Oct 28 to Sun Oct 31; the week before is Oct 21 to 27.
  assert.equal(at(2027, 10, 29)?.id, 'halloweekend'); assert.equal(at(2027, 10, 31)?.id, 'halloweekend'); assert.equal(at(2027, 10, 24)?.id, 'halloween-week')
  assert.equal(at(2027, 10, 20), undefined); assert.equal(at(2027, 11, 1, 15)?.playlist, undefined)
  // Done once: removing the days keeps them removed.
  assert.equal(seedSeasons({ ...s, specials: [] }).specials.length, 0)
  assert.deepEqual(seedSeasons(sanitizeConfig({ ...DEFAULT_CONFIG, playlists: [{ name: 'Top Hits' }] })).seeded, ['christmas-by-9pm'])
})

test('Christmas days saved before Dec 17 get the 9 PM stop once', () => {
  const old = sanitizeConfig({ ...DEFAULT_CONFIG, playlists: [{ name: 'Christmas', special: true }], seeded: ['christmas'], specials: [
    { id: 'xmas-december', name: 'a third', playlist: 'Christmas', when: { type: 'days', from: [12, 1], to: [12, 22] }, share: 0.33 },
    { id: 'xmas-days', name: 'all day', playlist: 'Christmas', when: { type: 'days', from: [12, 23], to: [12, 25] }, share: 1 },
  ] } as AutoConfig)
  const s = seedSeasons(old)
  assert.deepEqual(s.specials.find(x => x.id === 'xmas-december')?.hours, { start: '06:00', end: '21:00' })
  assert.equal(s.specials.find(x => x.id === 'xmas-days')?.hours, undefined)
  // staff can clear the hours afterwards and they stay cleared
  const cleared = { ...s, specials: s.specials.map(x => ({ ...x, hours: undefined })) }
  assert.equal(seedSeasons(cleared).specials.find(x => x.id === 'xmas-december')?.hours, undefined)
})

test('the weekend nearest Oct 31 moves with the calendar', () => {
  const hw = { type: 'nearWeekend', month: 10, day: 31 } as SpecialWhen
  assert.ok(coversDay(hw, 2026, 10, 29) && coversDay(hw, 2026, 11, 1)) // 2026: Oct 31 is a Saturday
  assert.ok(coversDay(hw, 2029, 11, 1) && coversDay(hw, 2029, 11, 4)) // 2029: Oct 31 is a Wednesday, so Sat Nov 3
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
  assert.equal(sanitizeConfig({ ...cfgWith({ specials: out }), playlists: PL('Top Hits') , specials: out }).specials.length, 0)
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

test('saved words decide a part once any playlist has one there; with none the numbers stay', () => {
  const words = { 'top hits': { morning: 4, evening: 2 }, 'jazz house': { morning: 0, evening: 2 } }
  const cfg = cfgWith({ mixLevels: words })
  assert.equal(mixOf(cfg, 'Top Hits', 'morning'), 1); assert.equal(mixOf(cfg, 'Jazz House', 'morning'), 0)
  assert.equal(mixOf(cfg, 'Top Hits', 'evening'), 0.5)
  const partial = cfgWith({ mixLevels: { 'top hits': { morning: 4 } } })
  assert.equal(partial.mixLevels['jazz house'].morning, 2) // a playlist without a word counts as Sometimes
  assert.equal(partial.mixLevels['holiday classics'].morning, 0) // a seasonal one as Never
  assert.equal(mixOf(partial, 'Top Hits', 'morning'), 0.8)
  assert.equal(mixOf(partial, 'Top Hits', 'afternoon'), 0.5) // no words in this part: numbers stay
})
