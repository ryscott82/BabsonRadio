'use client'

import { useEffect, useState } from 'react'
import { auth } from '@/lib/firebase'

// E-board resources: the training deck (slide pictures) and the cheat sheet, for E-board and Admins. Files come from /api/eboard/resources with the person's sign-in.
const get = async (f?: string) => {
  const token = await auth.currentUser?.getIdToken()
  const res = await fetch(`/api/eboard/resources${f ? `?f=${encodeURIComponent(f)}` : ''}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
  if (!res.ok) throw new Error(res.status === 403 || res.status === 401 ? 'This is for the E-board.' : 'Could not load the resources.')
  return res
}

export default function ResourcesPage() {
  const [slides, setSlides] = useState<string[]>([])
  const [sheet, setSheet] = useState<string | null>(null)
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [i, setI] = useState(0)
  const [error, setError] = useState('')
  useEffect(() => {
    let live = true
    const made: string[] = []
    ;(async () => {
      try {
        const list = await (await get()).json() as { slides: string[]; sheet: string | null }
        if (!live) return
        setSlides(list.slides); setSheet(list.sheet)
        // The first slide first, then the rest.
        for (const n of list.slides) {
          const u = URL.createObjectURL(await (await get(n)).blob()); made.push(u)
          if (!live) return
          setUrls(p => ({ ...p, [n]: u }))
        }
      } catch (e) { if (live) setError(e instanceof Error ? e.message : 'Could not load the resources.') }
    })()
    return () => { live = false; made.forEach(u => URL.revokeObjectURL(u)) }
  }, [])
  const openSheet = async () => {
    if (!sheet) return
    try { window.open(URL.createObjectURL(await (await get(sheet)).blob()), '_blank') } catch { setError('Could not open the cheat sheet.') }
  }
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') setI(n => Math.min(n + 1, slides.length - 1)); if (e.key === 'ArrowLeft') setI(n => Math.max(n - 1, 0)) }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [slides.length])
  if (error) return <p role="alert" className="p-6 text-sm text-br-red">{error}</p>
  if (!slides.length) return <p className="p-6 text-sm text-br-dk-sub">Loading the resources…</p>
  const cur = urls[slides[i]]
  return (
    <div className="mx-auto max-w-5xl p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold">E-board training deck</h1>
        {sheet && <button onClick={openSheet} className="min-h-11 rounded-lg border px-4 text-sm font-semibold">Open the cheat sheet (PDF)</button>}
      </div>
      <div className="aspect-video w-full overflow-hidden rounded-lg border bg-black/5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {cur ? <img src={cur} alt={`Slide ${i + 1} of ${slides.length}`} className="h-full w-full object-contain" /> : <p className="p-6 text-sm">Loading the slide…</p>}
      </div>
      <div className="mt-3 flex items-center justify-between">
        <button onClick={() => setI(n => Math.max(n - 1, 0))} disabled={i === 0} className="min-h-11 rounded-lg border px-4 text-sm disabled:opacity-40">Back</button>
        <span className="text-sm">Slide {i + 1} of {slides.length}</span>
        <button onClick={() => setI(n => Math.min(n + 1, slides.length - 1))} disabled={i === slides.length - 1} className="min-h-11 rounded-lg border px-4 text-sm disabled:opacity-40">Next</button>
      </div>
    </div>
  )
}
