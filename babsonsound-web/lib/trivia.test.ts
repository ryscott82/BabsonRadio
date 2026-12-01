import test from 'node:test'
import assert from 'node:assert/strict'
import { timing, phaseAt, bankIndex, show, points, weekKey, shortName, checkHostQuestion, CYCLE_MS, OPEN_MS, REVEAL_MS } from './trivia.ts'
import { readFileSync } from 'node:fs'
const bank: { id: string; cat: string; q: string; a: string[]; note?: string | null }[] = JSON.parse(readFileSync(new URL('./triviaBank.json', import.meta.url), 'utf8'))

test('the cycle: open, then reveal, then rest', () => {
  const start = 1000 * CYCLE_MS
  assert.equal(timing(start + 1, 12 * 60).phase, 'open')
  assert.equal(timing(start + OPEN_MS + 1, 12 * 60).phase, 'reveal')
  assert.equal(timing(start + OPEN_MS + REVEAL_MS + 1, 12 * 60).phase, 'rest')
  assert.equal(timing(start + 1, 9 * 60 + 40).phase, 'rest') // 9:40 a.m. is before the first question
  assert.equal(timing(start + 1, 10 * 60).phase, 'open')
  assert.equal(phaseAt({ closesAt: 5, revealEnds: 9 }, 7), 'reveal')
})

test('every question in the starter bank is well formed', () => {
  const ids = new Set<string>()
  for (const q of bank) {
    assert.ok(!ids.has(q.id), `duplicate id ${q.id}`); ids.add(q.id)
    assert.equal(q.a.length, 4, q.id)
    assert.equal(new Set(q.a.map(x => x.toLowerCase())).size, 4, `${q.id} has repeated answers`)
    assert.ok(q.q.length >= 10 && q.q.length <= 140, `${q.id} question length`)
    assert.ok(q.a.every(x => x.length > 0 && x.length <= 50), `${q.id} answer length`)
    assert.ok(['babson', 'music'].includes(q.cat))
    assert.ok(q.note && q.note.length <= 170, `${q.id} needs a fun fact of at most 170 characters`)
  }
  assert.ok(bank.filter(q => q.cat === 'babson').length >= 40)
  assert.ok(bank.filter(q => q.cat === 'music').length >= 40)
})

test('no question repeats until the whole bank has been asked, and the order is the same for everyone', () => {
  const n = bank.length
  const seen = new Set(Array.from({ length: n }, (_, s) => bankIndex(n, 5000 + s)))
  // a full run of n consecutive slots inside one round covers every question
  const start = Math.ceil(5000 / n) * n
  const round = new Set(Array.from({ length: n }, (_, s) => bankIndex(n, start + s)))
  assert.equal(round.size, n)
  assert.ok(seen.size > n / 2)
  assert.equal(bankIndex(n, 1234), bankIndex(n, 1234))
  assert.equal(bankIndex(0, 5), -1)
})

test('shuffling keeps the right answer findable', () => {
  for (const q of bank.slice(0, 60)) for (const slot of [1, 2, 3]) {
    const s = show({ id: q.id, q: q.q, a: q.a as [string, string, string, string] }, slot, { kind: 'bank', cat: 'music', note: null, by: null, show: null })
    assert.equal(s.options[s.correct], q.a[0])
    assert.equal(new Set(s.options).size, 4)
  }
})

test('points: right answers are 100 to 150, quicker is better, wrong is zero', () => {
  assert.equal(points(true, 0), 150)
  assert.equal(points(true, OPEN_MS), 100)
  assert.ok(points(true, 10_000) > points(true, 60_000))
  assert.equal(points(false, 0), 0)
  assert.equal(points(true, OPEN_MS * 5), 100)
})

test('week keys are the Monday', () => {
  assert.equal(weekKey(2026, 11, 22), '2026-11-16') // Sunday
  assert.equal(weekKey(2026, 11, 16), '2026-11-16') // Monday
  assert.equal(weekKey(2026, 11, 23), '2026-11-23')
  assert.equal(weekKey(2027, 1, 1), '2026-12-28')
})

test('short names', () => {
  assert.equal(shortName('Sam', 'Kowalski'), 'Sam K.')
  assert.equal(shortName('Sam', ''), 'Sam')
  assert.equal(shortName('', 'K'), 'A listener')
  assert.equal(shortName(undefined, undefined), 'A listener')
})

test('host questions are checked', () => {
  const good = checkHostQuestion({ q: 'Which band wrote this song?', a: ['Queen', 'ABBA', 'Wham!', 'Toto'], showTitle: ' Friday Mix ' })
  assert.ok(good.ok && good.showTitle === 'Friday Mix' && good.a[0] === 'Queen')
  assert.equal(checkHostQuestion({ q: 'Hi', a: ['a', 'b', 'c', 'd'] }).ok, false)
  assert.equal(checkHostQuestion({ q: 'A real question here?', a: ['a', 'b', 'c'] }).ok, false)
  assert.equal(checkHostQuestion({ q: 'A real question here?', a: ['a', 'A', 'c', 'd'] }).ok, false)
  assert.equal(checkHostQuestion({ q: 'A real question here?', a: ['a', '', 'c', 'd'] }).ok, false)
})
