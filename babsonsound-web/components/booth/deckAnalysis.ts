'use client'

import { detectBpm, peaks } from '@/lib/deckAudio'

// Reads a whole track once (through the studio helper, the same file the deck plays) to draw its waveform and find its tempo.
// Kept for the last few tracks so a song loaded again is instant. Nothing is sent anywhere.

export interface Analysis { peaks: number[]; bpm: number | null; duration: number }

const KEEP = 12, BARS = 400
const cache = new Map<string, Promise<Analysis>>()

export function analyse(id: string, url: string): Promise<Analysis> {
  const hit = cache.get(id)
  if (hit) { cache.delete(id); cache.set(id, hit); return hit }
  const job = (async () => {
    const res = await fetch(url, { cache: 'no-store' })
    if (!res.ok) throw new Error(`The track did not load (${res.status}).`)
    const buf = await res.arrayBuffer()
    // 22 kHz mono is plenty for a drawing and a tempo, and keeps memory low on a long track.
    const ctx = new OfflineAudioContext(1, 1, 22050)
    const audio = await ctx.decodeAudioData(buf)
    const chans = Array.from({ length: audio.numberOfChannels }, (_, i) => audio.getChannelData(i))
    const mono = chans.length === 1 ? chans[0] : chans[0].map((v, i) => (v + chans[1][i]) / 2)
    await new Promise(r => setTimeout(r, 0)) // let the panel draw before the tempo search
    return { peaks: peaks(chans, BARS), bpm: detectBpm(mono, audio.sampleRate), duration: audio.duration }
  })()
  cache.set(id, job)
  job.catch(() => cache.delete(id))
  while (cache.size > KEEP) cache.delete(cache.keys().next().value as string)
  return job
}
