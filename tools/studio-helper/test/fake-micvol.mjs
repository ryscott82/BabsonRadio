// Pretend mic-volume.ps1: same line protocol, level kept in memory (starts at -6 dB, range -20..+10).
import { createInterface } from 'node:readline'
let db = -6
createInterface({ input: process.stdin }).on('line', l => {
  const [cmd, v] = l.trim().split(' ')
  if (cmd === 'set') db = Math.max(-20, Math.min(10, Number(v)))
  else if (cmd !== 'get') return console.log(JSON.stringify({ ok: false, error: 'bad command' }))
  console.log(JSON.stringify({ ok: true, db, min: -20, max: 10 }))
})
