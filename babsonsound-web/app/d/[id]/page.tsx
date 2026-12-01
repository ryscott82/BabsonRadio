'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { api, apiGetPublic } from '@/lib/auth'
import { useAuth } from '@/contexts/AuthContext'
import { setAt, markJoined } from '@/lib/atDisplay'
import { validDisplayId } from '@/lib/displays'

// Where a board's QR code lands: /d/<screen id>. It remembers which screen this phone was scanned at, counts the person there once signed in,
// and takes them to the radio. Someone who is not signed in is asked to sign in (or create an account) first, and comes straight back here.
export default function ScreenLanding() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const { user, loading } = useAuth()
  const [d, setD] = useState<{ name: string; hereToday: number } | null>(null)
  const [gone, setGone] = useState(false)

  const dest = () => (typeof window !== 'undefined' && /[?&]s=(trivia|leaders)\b/.test(window.location.search) ? '/trivia' : '/')
  useEffect(() => {
    if (!validDisplayId(id)) { router.replace('/'); return }
    apiGetPublic<{ name: string; hereToday: number }>(`/api/displays?id=${encodeURIComponent(id)}`)
      .then(r => { setD(r); setAt(id, r.name) })
      .catch(() => setGone(true))
  }, [id, router])

  useEffect(() => {
    if (gone) router.replace('/')
  }, [gone, router])

  useEffect(() => {
    if (!d || loading || !user) return
    api('/api/displays/join', { id }).then(() => markJoined(id)).catch(() => {}).finally(() => router.replace(dest()))
  }, [d, loading, user, id, router])

  if (!d || loading || user) return <main className="max-w-xl mx-auto px-4 py-16"><p className="text-br-dk-sub text-center">One moment…</p></main>
  return (
    <main className="max-w-xl mx-auto px-4 py-12">
      <section className="hw-panel hw-big space-y-5 text-center">
        <p className="text-sm text-br-gold font-semibold">Babson Radio</p>
        <h1 className="text-3xl font-bold text-br-dk-text">You&rsquo;re at {d.name}</h1>
        <p className="text-base text-br-dk-sub">
          Sign in to react, vote on what plays next and see yourself on the screen{d.hereToday > 0 ? ` with the ${d.hereToday} other${d.hereToday === 1 ? '' : 's'} here today` : ''}.
        </p>
        <div className="flex flex-col gap-3">
          <Link href={`/auth?next=${encodeURIComponent(`/d/${id}${dest() === '/trivia' ? '?s=trivia' : ''}`)}`} className="sk-key hw-pill h-12 inline-flex items-center justify-center rounded-lg text-sm font-bold">Sign in or create an account</Link>
          <Link href={dest()} className="text-sm text-br-dk-sub underline underline-offset-4">{dest() === '/trivia' ? 'Just look at the question' : 'Just listen for now'}</Link>
        </div>
      </section>
    </main>
  )
}
