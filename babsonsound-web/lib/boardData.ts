'use client'

import { useEffect, useState } from 'react'
import { apiGetPublic } from '@/lib/auth'
import type { BoardData } from '@/lib/displays'

/** What the full-screen board shows besides the song (listeners today, the vote, the next show, this screen). One shared answer, asked again every 8 s while the board is up and the tab is visible. */
export function useBoardData(displayId: string | null, on: boolean): BoardData | null {
  const [d, setD] = useState<BoardData | null>(null)
  useEffect(() => {
    if (!on) return
    let stop = false, timer: ReturnType<typeof setTimeout>
    const tick = () => {
      if (stop) return
      const next = () => { if (!stop) timer = setTimeout(tick, 8_000) }
      if (document.hidden) return next()
      apiGetPublic<BoardData & { paused?: boolean }>(`/api/board${displayId ? `?d=${encodeURIComponent(displayId)}` : ''}`)
        .then(r => { if (!stop && !r.paused) setD(r) }).catch(() => {}).finally(next)
    }
    tick()
    return () => { stop = true; clearTimeout(timer) }
  }, [displayId, on])
  return d
}
