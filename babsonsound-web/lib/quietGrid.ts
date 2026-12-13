// The quiet-hours week grid (BabsonARTS and E-board): the text rules ("Mon-Fri 10-16:30; Sat-Sun 2-8") as half-hour cells, and back.
import { parseQuiet } from './studioBookCore.ts'

export const SLOTS = 48 // half hours in a day
/** Monday first, as people read a week. Values are JavaScript day numbers (0 = Sunday). */
export const WEEK = [1, 2, 3, 4, 5, 6, 0]
const NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export type Grid = boolean[][] // [day 0-6, Sunday first][slot 0-47]

export const emptyGrid = (): Grid => Array.from({ length: 7 }, () => Array<boolean>(SLOTS).fill(false))

/** The cells a quiet-hours text covers, or null when the text can't be read. A rule like 22-7 covers 22-24 and 0-7 on each listed day. */
export function quietToGrid(spec: string): Grid | null {
  const rules = parseQuiet(spec)
  if (!rules) return null
  const g = emptyGrid()
  const mark = (d: number, a: number, b: number) => { for (let s = Math.round(a * 2); s < Math.round(b * 2); s++) g[d][s] = true }
  for (const r of rules) for (const d of r.days) { if (r.from < r.to) mark(d, r.from, r.to); else { mark(d, r.from, 24); mark(d, 0, r.to) } }
  return g
}

const hh = (slot: number) => (slot % 2 ? `${(slot - 1) / 2}:30` : `${slot / 2}`)

/** A short readable text for a grid: each block of hours lists the days that have it, as ranges (Mon-Fri), Monday first.
 *  A night that runs past midnight on the same day (22-24 and 0-8) is written as one rule, 22-8. */
export function gridToQuiet(g: Grid): string {
  const runs = (row: boolean[]) => { const out: [number, number][] = []; let s = -1; row.forEach((v, i) => { if (v && s < 0) s = i; if (!v && s >= 0) { out.push([s, i]); s = -1 } }); if (s >= 0) out.push([s, SLOTS]); return out }
  const byRun = new Map<string, number[]>() // "from-to" -> days, in Monday-first order
  for (const d of WEEK) {
    const r = runs(g[d])
    if (r.length > 1 && r[0][0] === 0 && r[r.length - 1][1] === SLOTS) { const first = r.shift()!; r[r.length - 1] = [r[r.length - 1][0], first[1]] } // overnight
    for (const [a, b] of r) { const k = `${hh(a)}-${b === SLOTS ? '24' : hh(b)}`; byRun.set(k, [...(byRun.get(k) ?? []), d]) }
  }
  const parts: { at: number; text: string }[] = []
  for (const [hours, days] of byRun) {
    const idx = days.map(d => WEEK.indexOf(d))
    let i = 0
    while (i < idx.length) {
      let j = i
      while (j + 1 < idx.length && idx[j + 1] === idx[j] + 1) j++
      const name = i === j ? NAMES[WEEK[idx[i]]] : `${NAMES[WEEK[idx[i]]]}-${NAMES[WEEK[idx[j]]]}`
      parts.push({ at: idx[i] * 100 + parseFloat(hours), text: `${name} ${hours}` })
      i = j + 1
    }
  }
  return parts.sort((a, b) => a.at - b.at).map(p => p.text).join('; ')
}
