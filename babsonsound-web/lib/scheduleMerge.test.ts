import test from 'node:test'
import assert from 'node:assert/strict'
import { mergeAutoRuns } from './scheduleMerge.ts'

const H = 3_600_000
const p = (title: string, h: number, len = 1) => ({ title, startAt: h * H, endAt: (h + len) * H })

test('back-to-back blocks of the same playlist become one', () => {
  const r = mergeAutoRuns([p('Jazz House for Studying', 12), p('Jazz House for Studying', 13), p('Pop Hits', 14), p('Jazz House for Studying', 15)])
  assert.deepEqual(r.map(x => [x.title, x.startAt / H, x.endAt / H]), [['Jazz House for Studying', 12, 14], ['Pop Hits', 14, 15], ['Jazz House for Studying', 15, 16]])
})

test('a gap keeps blocks apart, and the input is not changed', () => {
  const input = [p('Pop Hits', 6), p('Pop Hits', 8)]
  assert.equal(mergeAutoRuns(input).length, 2)
  const a = [p('Pop Hits', 1), p('pop hits', 2)]
  assert.equal(mergeAutoRuns(a).length, 1)
  assert.equal(a[0].endAt, 2 * H)
})
