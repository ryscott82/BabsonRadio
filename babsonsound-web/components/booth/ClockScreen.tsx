'use client'

import { useEffect, useState } from 'react'
import { adBreak, type AdPlan } from '@/lib/booth'

// The clock-driven notices on the booth panel: an ad break coming up and talking for too long (the station ID and the ads
// themselves are lib/onAirCues). Nothing shows when there is nothing to say.

const TALK_LONG_S = 5 * 60
const AD_NOTICE_MS = 5 * 60_000

/** The ad break (from 5 minutes before it until it ends) and how long the host has been talking (once it passes 5 minutes), each tick. */
export function useClockNotices(ads: AdPlan | null, live: boolean, lastMusicAt: number) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t) }, [])
  const ad = ads ? adBreak(ads, now) : null
  const talking = live && lastMusicAt ? (now - lastMusicAt) / 1000 : 0
  return { now, ad: ad && (ad.now || ad.start - now <= AD_NOTICE_MS) ? ad : null, talking: talking >= TALK_LONG_S ? talking : 0 }
}
