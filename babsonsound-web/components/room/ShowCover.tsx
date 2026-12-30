'use client'

import { useEffect, useState } from 'react'
import { apiGetPublic } from '@/lib/auth'
import { coverChips, hostLine, initialsOf, whenText, type CoverSlot } from '@/lib/showCover'
import type { RoomShow } from './RoomShell'

let slotsMemo: CoverSlot[] | null = null

/** The coming two weeks of the schedule, read once per visit (the closed sleeve prints when the show is on). */
function useSlots(): CoverSlot[] {
  const [slots, setSlots] = useState<CoverSlot[]>(() => slotsMemo ?? [])
  useEffect(() => {
    if (slotsMemo) return
    let live = true
    apiGetPublic<{ items: CoverSlot[] }>('/api/schedule?days=14').then(r => { slotsMemo = r.items ?? []; if (live) setSlots(slotsMemo) }).catch(() => {})
    return () => { live = false }
  }, [])
  return slots
}

/**
 * The closed sleeve of a show (Ryan, Dec 28: show details on the album cover before playing; mockup album-sleeve/v2 cov.png): the big cover with a
 * dark band along the bottom holding the hosts, the description, and chips for when it is on, its kind and its episode count. Tap to open.
 */
export default function ShowCover({ show, bg, onOpen, onClose }: { show: RoomShow; bg: string; onOpen: () => void; onClose: () => void }) {
  const slots = useSlots()
  const [now] = useState(() => Date.now())
  const when = whenText(slots, show, now)
  const chips = coverChips(show, when)
  const hosts = show.hostNames ?? []
  return (
    <div className="scov-wrap" onClick={e => e.stopPropagation()}>
      <button type="button" className="scov" style={{ ['--gc' as string]: bg }} onClick={onOpen} aria-label={`${show.name}: open the sleeve`}>
        {show.artworkURL
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={show.artworkURL} alt="" /> : <span className="scov-name">{show.name}</span>}
        <span className="scov-band">
          {hosts.length > 0 && (
            <span className="scov-hosts">
              <span className="scov-bub" aria-hidden>{hosts.slice(0, 3).map((h, i) => <i key={h} style={{ zIndex: 3 - i }}>{initialsOf(h)}</i>)}</span>
              <span><b>{hosts[0]}</b>{hosts.length > 1 && ` and ${hostLine(hosts.slice(1))}`}</span>
            </span>
          )}
          {show.description && <span className="scov-desc">{show.description}</span>}
          {chips.length > 0 && <span className="scov-chips">{chips.map(c => <em key={c}>{c}</em>)}</span>}
        </span>
      </button>
      <p className="scov-tip">Tap to open the sleeve</p>
      <button type="button" className="gf-x scov-x" onClick={onClose}>Close</button>
    </div>
  )
}
