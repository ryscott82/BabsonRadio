/** The same playlist back to back (stored hour by hour, or cut at midnight) shows as one block: three hours of Jazz House is one three-hour row. */
export function mergeAutoRuns<T extends { title: string; startAt: number; endAt: number }>(pieces: T[]): T[] {
  const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  const out: T[] = []
  for (const p of [...pieces].sort((a, b) => a.startAt - b.startAt)) {
    const prev = out[out.length - 1]
    if (prev && norm(prev.title) === norm(p.title) && p.startAt - prev.endAt <= 60_000) prev.endAt = Math.max(prev.endAt, p.endAt)
    else out.push({ ...p })
  }
  return out
}
