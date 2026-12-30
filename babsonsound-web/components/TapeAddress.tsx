'use client'

import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'
import { apiGet } from '@/lib/auth'
import { useAuth } from '@/contexts/AuthContext'
import { playEpisode, setAddress, tapeNow, useTape } from '@/lib/roomTape'
import { EP_PARAM, idFromParam, isEpisodePath } from '@/lib/episodeLink'
import type { Ep } from '@/components/EpisodeRow'

/**
 * Keeps the recorded show that is playing in the address on every page (?ep=<short id>~<show>, lib/episodeLink.ts), so a link copied from,
 * say, the About page still brings the show along. Opening such a link puts that show back on the turntable, ready for Play.
 */
export default function TapeAddress() {
  const path = usePathname()
  const tape = useTape()
  const { loading } = useAuth()
  const opened = useRef(false)
  // After every page change (which drops the query), put the show back in the address.
  useEffect(() => { const ep = tapeNow().ep; if (ep) setAddress(ep) }, [path, tape.ep?.id])
  // A link with ?ep=: load that show once, quietly (browsers won't start sound by themselves).
  useEffect(() => {
    if (loading || opened.current || isEpisodePath(path)) return
    opened.current = true
    const id = idFromParam(new URLSearchParams(window.location.search).get(EP_PARAM))
    if (!id || tapeNow().ep) return
    apiGet<{ episode: Ep }>(`/api/episodes/${encodeURIComponent(id)}`).then(r => {
      const e = r.episode
      if (e.audio) void playEpisode({ id: e.id, title: e.title, showName: e.showName, art: e.thumbnailURL || '', duration: e.duration, kind: e.category, hosts: e.contributors }, { quiet: true })
    }).catch(() => {})
  }, [path, loading])
  return null
}
