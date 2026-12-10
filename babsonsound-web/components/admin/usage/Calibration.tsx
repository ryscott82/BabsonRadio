'use client'

import type { Overview } from '@/lib/server/serverUsage'

const min = (m: number) => `${Math.floor(m)}m ${String(Math.round((m % 1) * 60)).padStart(2, '0')}s`

// The measured daily server time (taken from Vercel&apos;s chart, lib/vercelCpuDaily.ts) and what it says about this month and each listener-hour.
export default function Calibration({ d }: { d: Overview }) {
  const { source, daily, projection: p, fit } = d.calibration
  const top = Math.max(...daily.map(x => x.cpuMin), 1)
  return (
    <section className="space-y-2" aria-label="Measured server time per day">
      <h2 className="text-2xl font-light">Measured server time per day</h2>
      <div className="ops-card p-3 space-y-3">
        <p className="text-base opacity-90">{source.label}. {source.rangeStart} to {source.rangeEnd}, read on {source.readOn}; Vercel&apos;s own total for the range was {Math.floor(source.chartTotalMin / 60)} h {source.chartTotalMin % 60} m. To correct a day, edit lib/vercelCpuDaily.ts.</p>
        <div className="flex items-end gap-[2px] h-24" role="img" aria-label="Server time per day">
          {daily.map(x => <div key={x.date} title={`${x.date}: ${min(x.cpuMin)}${x.partial ? ' (day not over)' : ''}`} className="flex-1 rounded-t-sm bg-white/70" style={{ height: `${(x.cpuMin / top) * 100}%`, opacity: x.partial ? 0.4 : 1 }} />)}
        </div>
        {p ? (
          <ul className="grid sm:grid-cols-2 gap-x-6 gap-y-1 text-base">
            <li>{p.month} so far: <b>{p.usedHours} h</b> of {p.allowanceHours} h ({p.daysCounted} whole days)</li>
            <li>A typical day lately: <b>{min(p.typicalDayHours * 60)}</b></li>
            <li>Expected by month end: <b>{p.projectedHours} h</b> ({p.pct}% of the allowance){p.projectedHours > p.allowanceHours ? ', over the limit' : ''}</li>
            <li>Probably not more than: <b>{p.projectedP80Hours} h</b></li>
            <li>Last 30 days: <b>{p.last30Hours} h</b> ({p.last30Pct}% of the allowance)</li>
            {p.daysUntilExhausted !== null && <li>At this pace the allowance runs out in about <b>{p.daysUntilExhausted} days</b>.</li>}
          </ul>
        ) : <p>No month total yet: the measured days do not start on the 1st of this month.</p>}
        <p className="text-base opacity-90">
          {fit.secPerListenerHour !== null
            ? `Each listener-hour costs about ${fit.secPerListenerHour} s of server time, on top of about ${min(fit.baseMinPerDay)} a day with no one listening (from ${fit.days} days with listener counts; listeners explain ${Math.round((fit.r2 ?? 0) * 100)}% of the day-to-day change).`
            : `About ${min(fit.baseMinPerDay)} a day on average. There are not enough days with listener counts yet to split that into a fixed part and a per-listener part.`}
        </p>
      </div>
    </section>
  )
}
