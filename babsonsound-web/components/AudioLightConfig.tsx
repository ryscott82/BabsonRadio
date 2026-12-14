'use client'

import { useEffect } from 'react'
import { apiGetPublic } from '@/lib/auth'
import { cleanAudioLight } from '@/lib/audioLight'
import { setBoostSettings } from '@/lib/spectrum'
import { setClubTuning } from '@/components/room/club'

/** Loads the site's EQ, overdrive and club-light tuning once per visit (Admin > Audio and lighting). Until it arrives, the built-in defaults apply. */
export default function AudioLightConfig() {
  useEffect(() => {
    if (window.location.pathname.startsWith('/admin/audio-lighting')) return // that page applies its own unsaved values
    apiGetPublic('/api/audio-light').then(r => { const v = cleanAudioLight(r); setBoostSettings(v.boost); setClubTuning(v.lights) }).catch(() => {})
  }, [])
  return null
}
