// Small mechanical sounds for the room (switch clicks, knob ticks, the turntable's scratch). Made on the fly with Web Audio, nothing to download.
// Kept quiet and short; a browser that has no audio context simply makes no sound.

let ac: AudioContext | null = null
let noise: AudioBuffer | null = null
function ctx(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const C = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!C) return null
  ac = ac || new C()
  return ac
}

export type Click = 'tick' | 'switch' | 'clunk' | 'tear'

export function click(kind: Click) {
  try {
    const a = ctx(); if (!a) return
    const t = a.currentTime
    const len = kind === 'tear' ? 0.16 : kind === 'clunk' ? 0.06 : kind === 'switch' ? 0.025 : 0.012
    const buf = a.createBuffer(1, Math.ceil(a.sampleRate * len), a.sampleRate), d = buf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, kind === 'tick' || kind === 'switch' ? 6 : kind === 'tear' ? 1.5 : 3)
    const src = a.createBufferSource(); src.buffer = buf
    const f = a.createBiquadFilter(); f.type = 'bandpass'
    f.frequency.value = kind === 'tear' ? 4200 : kind === 'clunk' ? 420 : kind === 'switch' ? 1800 : 3200; f.Q.value = kind === 'tear' ? 0.6 : 1
    const g = a.createGain(); g.gain.value = kind === 'tick' ? 0.35 : 0.6
    src.connect(f); f.connect(g); g.connect(a.destination); src.start(t)
  } catch { /* no sound */ }
}

/** One short burst of scratch noise; faster hand movement is brighter and louder. */
export function scratch(speed: number, dir: number) {
  try {
    const a = ctx(); if (!a) return
    const t = a.currentTime
    if (!noise) {
      const b = a.createBuffer(1, a.sampleRate, a.sampleRate), d = b.getChannelData(0)
      let v = 0
      for (let i = 0; i < d.length; i++) { v = v * 0.6 + (Math.random() * 2 - 1) * 0.4; d[i] = v }
      noise = b
    }
    const s = a.createBufferSource(); s.buffer = noise; s.playbackRate.value = Math.min(3, 0.4 + speed * 1.6)
    const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = (dir > 0 ? 500 : 350) + Math.min(2600, speed * 1800); f.Q.value = 2.5
    const g = a.createGain(), amp = Math.min(0.9, 0.12 + speed * 0.5)
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(amp, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07)
    s.connect(f); f.connect(g); g.connect(a.destination); s.start(t, Math.random() * 0.8, 0.08)
  } catch { /* no sound */ }
}
