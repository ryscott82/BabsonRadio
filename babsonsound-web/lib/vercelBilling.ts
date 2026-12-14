// Turns Vercel's billing charges (GET /v1/billing/charges, one JSON object per line, one row per product per day) into the month-to-date
// numbers the Server load page stores. Pure, so the tests can run it. Rows of the newest billing period only.

export interface VercelReading { periodStart: string; activeCpuHours: number | null; edgeRequests: number | null; functionInvocations: number | null; fastDataTransferGB: number | null }

interface Row { ChargeDescription?: string; ServiceName?: string; ConsumedQuantity?: number | string | null; ConsumedUnit?: string | null; BillingPeriodStart?: string }

const HOURS: Record<string, number> = { hours: 1, hour: 1, hrs: 1, hr: 1, h: 1, minutes: 1 / 60, minute: 1 / 60, seconds: 1 / 3600, second: 1 / 3600, s: 1 / 3600 }
const GB: Record<string, number> = { gb: 1, gigabytes: 1, gigabyte: 1, tb: 1000, mb: 0.001, bytes: 1e-9 }

export function parseCharges(jsonl: string): VercelReading | null {
  const rows: Row[] = []
  for (const line of jsonl.split('\n')) {
    const t = line.trim()
    if (!t) continue
    try { rows.push(JSON.parse(t) as Row) } catch { /* skip a bad line */ }
  }
  const periods = rows.map(r => r.BillingPeriodStart ?? '').filter(Boolean).sort()
  const latest = periods[periods.length - 1]
  if (!latest) return null
  const out: VercelReading = { periodStart: latest, activeCpuHours: null, edgeRequests: null, functionInvocations: null, fastDataTransferGB: null }
  const add = (k: 'activeCpuHours' | 'edgeRequests' | 'functionInvocations' | 'fastDataTransferGB', n: number) => { out[k] = (out[k] ?? 0) + n }
  for (const r of rows) {
    if ((r.BillingPeriodStart ?? '') !== latest) continue
    const name = `${r.ServiceName ?? ''} ${r.ChargeDescription ?? ''}`.toLowerCase()
    const q = Number(r.ConsumedQuantity), unit = String(r.ConsumedUnit ?? '').toLowerCase()
    if (!Number.isFinite(q)) continue
    if (/active cpu/.test(name)) add('activeCpuHours', q * (HOURS[unit] ?? 1))
    else if (/edge requests/.test(name)) add('edgeRequests', q)
    else if (/function invocations/.test(name)) add('functionInvocations', q)
    else if (/fast data transfer/.test(name)) add('fastDataTransferGB', q * (GB[unit] ?? 1))
  }
  const round = (v: number | null, d: number) => (v === null ? null : Math.round(v * 10 ** d) / 10 ** d)
  return { ...out, activeCpuHours: round(out.activeCpuHours, 2), fastDataTransferGB: round(out.fastDataTransferGB, 2), edgeRequests: round(out.edgeRequests, 0), functionInvocations: round(out.functionInvocations, 0) }
}
