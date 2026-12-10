import test from 'node:test'
import assert from 'node:assert/strict'
import { calibratedProjection, completeDays, dailyAsReadings, fitCpu } from './cpuCalibration.ts'
import { DAILY_CPU, DAILY_CPU_SOURCE } from './vercelCpuDaily.ts'

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

test('the measured days cover Nov 11 to Dec 10 and add up to Vercel\'s total within 1 %', () => {
  assert.equal(DAILY_CPU.length, 30)
  assert.equal(DAILY_CPU[0].date, DAILY_CPU_SOURCE.rangeStart); assert.equal(DAILY_CPU.at(-1)?.date, DAILY_CPU_SOURCE.rangeEnd)
  const total = sum(DAILY_CPU.map(d => d.cpuMin))
  assert.ok(Math.abs(total - DAILY_CPU_SOURCE.chartTotalMin) / DAILY_CPU_SOURCE.chartTotalMin < 0.01, String(total))
  assert.equal(DAILY_CPU.at(-1)?.partial, true)
  assert.equal(new Set(DAILY_CPU.map(d => d.date)).size, 30)
})

test('December so far counts whole days only and projects the month from a typical recent day', () => {
  const p = calibratedProjection({ daily: DAILY_CPU, month: '2026-12', allowanceHours: 4 })!
  assert.equal(p.daysCounted, 9) // Dec 10 was not over when read
  assert.equal(p.usedHours, Math.round(sum(DAILY_CPU.filter(d => d.date.startsWith('2026-12') && !d.partial).map(d => d.cpuMin)) / 60 * 100) / 100)
  assert.ok(p.projectedHours > p.usedHours && p.projectedP80Hours > p.projectedHours)
  assert.ok(Math.abs(p.projectedHours - (p.usedHours + 22 * p.typicalDayHours)) < 0.01)
  assert.equal(p.last30Hours, Math.round(sum(completeDays(DAILY_CPU).slice(-30).map(d => d.cpuMin)) / 60 * 100) / 100)
})

test('a month the data does not start on the 1st of gets no month total (it would be too low)', () => {
  assert.equal(calibratedProjection({ daily: DAILY_CPU, month: '2026-11', allowanceHours: 4 }), null)
  assert.deepEqual(dailyAsReadings(DAILY_CPU, '2026-11'), [])
})

test('the data become month-to-date readings, and a typed reading on the same day wins', () => {
  const r = dailyAsReadings(DAILY_CPU, '2026-12')
  assert.equal(r.length, 9); assert.equal(r[0].activeCpuHours, Math.round(11.5 / 60 * 1000) / 1000)
  assert.ok(r.every((x, i) => i === 0 || x.activeCpuHours > r[i - 1].activeCpuHours))
  assert.ok(!dailyAsReadings(DAILY_CPU, '2026-12', ['2026-12-03']).some(x => x.date === '2026-12-03'))
})

test('the cost per listener-hour is found from days with listener counts, and falls back to the average when it cannot be', () => {
  const days = Array.from({ length: 10 }, (_, i) => ({ date: `2026-12-${String(i + 1).padStart(2, '0')}`, cpuMin: 5 + i * 0.5 }))
  const mins = Object.fromEntries(days.map((d, i) => [d.date, (60 + i * 60)])) // 1 listener-hour more each day
  const f = fitCpu(days, mins)
  assert.equal(f.baseMinPerDay, 4.5); assert.equal(f.secPerListenerHour, 30); assert.equal(f.r2, 1)
  const none = fitCpu(days, {})
  assert.equal(none.secPerListenerHour, null); assert.equal(none.baseMinPerDay, 7.25)
  assert.equal(fitCpu(days, Object.fromEntries(days.map((d, i) => [d.date, 600 - i * 60]))).secPerListenerHour, null) // a downhill line is not believed
})
