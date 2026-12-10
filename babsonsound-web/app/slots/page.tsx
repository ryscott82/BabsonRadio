import { redirect } from 'next/navigation'

// Host a show lives on the profile desk (Bookings). The old address, with the start time and length it was given, still works.
export default async function SlotsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(await searchParams)) { const val = Array.isArray(v) ? v[0] : v; if (val) q.set(k, val) }
  q.set('host', '1')
  redirect(`/profile?${q.toString()}`)
}
