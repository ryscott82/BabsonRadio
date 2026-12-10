// Measured server time (Vercel "Active CPU") per day, for the babson-radio project. Plain data, no imports, so the tests and the projection can use it.
//
// WHERE THESE COME FROM: the bar heights of Vercel's Usage chart (Projects tab, one bar per day, days in UTC), taken from the page itself
// on 2026-12-10, so they are Vercel's own figures to the tenth of a minute (not eyeballed). They add up to Vercel's printed total of 3 h 54 m
// (234 min) for the range. Nov 10 shows as 0 and is left out. Dec 10 was a partial day when read.
//
// TO UPDATE: add or correct a line (newest last): { date: 'YYYY-MM-DD', cpuMin: <minutes> }. Add `partial: true` for a day that was not over when read.
// Exact numbers typed into the Server load page's readings still win over these for the month totals.
export interface DailyCpu { date: string; cpuMin: number; partial?: boolean }

export const DAILY_CPU_SOURCE = {
  label: "Taken from Vercel's Usage chart (daily Active CPU, to the tenth of a minute)",
  readOn: '2026-12-10',
  rangeStart: '2026-11-11',
  rangeEnd: '2026-12-10',
  chartTotalMin: 234,
} as const

export const DAILY_CPU: DailyCpu[] = [
  { date: '2026-11-11', cpuMin: 3.5 },
  { date: '2026-11-12', cpuMin: 8.1 },
  { date: '2026-11-13', cpuMin: 15.8 },
  { date: '2026-11-14', cpuMin: 10.8 },
  { date: '2026-11-15', cpuMin: 7.3 },
  { date: '2026-11-16', cpuMin: 6.8 },
  { date: '2026-11-17', cpuMin: 5.9 },
  { date: '2026-11-18', cpuMin: 6.7 },
  { date: '2026-11-19', cpuMin: 7.2 },
  { date: '2026-11-20', cpuMin: 9.3 },
  { date: '2026-11-21', cpuMin: 6.8 },
  { date: '2026-11-22', cpuMin: 8.0 },
  { date: '2026-11-23', cpuMin: 6.6 },
  { date: '2026-11-24', cpuMin: 5.7 },
  { date: '2026-11-25', cpuMin: 6.0 },
  { date: '2026-11-26', cpuMin: 5.4 },
  { date: '2026-11-27', cpuMin: 5.6 },
  { date: '2026-11-28', cpuMin: 5.7 },
  { date: '2026-11-29', cpuMin: 6.0 },
  { date: '2026-11-30', cpuMin: 6.1 },
  { date: '2026-12-01', cpuMin: 11.5 },
  { date: '2026-12-02', cpuMin: 9.5 },
  { date: '2026-12-03', cpuMin: 13.7 },
  { date: '2026-12-04', cpuMin: 10.3 },
  { date: '2026-12-05', cpuMin: 6.3 },
  { date: '2026-12-06', cpuMin: 5.8 },
  { date: '2026-12-07', cpuMin: 8.5 },
  { date: '2026-12-08', cpuMin: 11.2 },
  { date: '2026-12-09', cpuMin: 8.8 },
  { date: '2026-12-10', cpuMin: 5.0, partial: true },
]
