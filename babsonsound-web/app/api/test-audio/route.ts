export const runtime = 'nodejs'

// A two-minute test tone for the fake episodes that npm run seed:test makes. Only while the site runs on the Firebase emulators; 404 everywhere else.
export function GET() {
  if (!process.env.FIRESTORE_EMULATOR_HOST) return new Response('Not found', { status: 404 })
  const rate = 8000, secs = 120, n = rate * secs
  const buf = Buffer.alloc(44 + n)
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n, 4); buf.write('WAVE', 8); buf.write('fmt ', 12)
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate, 28)
  buf.writeUInt16LE(1, 32); buf.writeUInt16LE(8, 34); buf.write('data', 36); buf.writeUInt32LE(n, 40)
  // A soft chord that steps every two seconds, so seeking is easy to hear.
  const notes = [220, 247, 262, 294, 330, 294, 262, 247]
  for (let i = 0; i < n; i++) {
    const t = i / rate, f = notes[Math.floor(t / 2) % notes.length]
    const v = 0.25 * Math.sin(2 * Math.PI * f * t) + 0.12 * Math.sin(2 * Math.PI * f * 1.5 * t)
    buf[44 + i] = Math.round(128 + 127 * v)
  }
  return new Response(buf, { headers: { 'content-type': 'audio/wav', 'cache-control': 'public, max-age=86400' } })
}
