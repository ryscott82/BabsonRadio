'use client'

import { useEffect, useRef } from 'react'
import { apiGetPublic } from '@/lib/auth'
import { useTape } from '@/lib/roomTape'
import { rainFromOthers } from '@/components/EmojiRain'
import { dueBetween, type Marks } from '@/lib/episodeReactions'

/** While a recorded show plays, earlier listeners' reactions rain again at the moments they were tapped. */
export function useEpisodeRain(off = false) {
  const tape = useTape()
  const id = tape.ep?.id ?? ''
  const marks = useRef<Marks>({})
  const last = useRef(0)
  useEffect(() => {
    marks.current = {}
    if (!id || off) return
    let live = true
    apiGetPublic<{ marks: Marks }>(`/api/episodes/${encodeURIComponent(id)}/reactions`).then(r => { if (live) marks.current = r.marks ?? {} }).catch(() => {})
    return () => { live = false }
  }, [id, off])
  useEffect(() => {
    const from = last.current
    last.current = tape.cur
    if (!id || off || !tape.playing) return
    dueBetween(marks.current, from, tape.cur).forEach((e, i) => setTimeout(() => rainFromOthers(e), i * 250))
  }, [tape.cur, tape.playing, id, off])
}
