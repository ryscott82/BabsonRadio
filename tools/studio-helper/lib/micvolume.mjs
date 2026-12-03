// Auto level without extra software: moves the Windows recording level of the default input (the mixer BUTT streams from).
// A small PowerShell process (mic-volume.ps1) stays open and answers "get" / "set <dB>" one line at a time.
// The level the mic had before auto level touched it is the "home" level. It is kept in a file, so a helper restart mid-show
// still knows it, and turning auto level off (gain 0) puts the mic back there and forgets it.
import { spawn } from 'node:child_process'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'

/** deps: { command: [exe, ...args] | null, homeFile, log? }. Returns { check(), state(), set(relDb), close() }. */
export function createMicVolume({ command, homeFile, log = () => {} }) {
  let proc = null, waiting = [], error = '', broken = false
  let home = null, last = null // dB
  try { const h = JSON.parse(readFileSync(homeFile, 'utf8')); if (Number.isFinite(h.homeDb)) home = h.homeDb } catch { /* none yet */ }

  function start() {
    if (proc || broken || !command) return proc
    try {
      proc = spawn(command[0], command.slice(1), { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true })
    } catch (e) { error = `Could not start the mic level tool: ${e.message}`; broken = true; return null }
    proc.on('error', e => { error = `Mic level tool: ${e.message}`; broken = true })
    proc.on('exit', () => { proc = null; const w = waiting; waiting = []; w.forEach(f => f({ ok: false, error: 'The mic level tool stopped.' })) })
    createInterface({ input: proc.stdout }).on('line', l => {
      const f = waiting.shift(); if (!f) return
      try { f(JSON.parse(l)) } catch { f({ ok: false, error: 'The mic level tool gave a bad answer.' }) }
    })
    return proc
  }
  function ask(line) {
    const p = start()
    if (!p) return Promise.resolve({ ok: false, error: error || 'Auto level isn’t set up on this computer.' })
    return new Promise(resolve => {
      const t = setTimeout(() => { const i = waiting.indexOf(done); if (i >= 0) waiting.splice(i, 1); resolve({ ok: false, error: 'The mic level tool did not answer.' }) }, 15_000)
      const done = r => { clearTimeout(t); resolve(r) }
      waiting.push(done)
      p.stdin.write(line + '\n')
    })
  }
  const round = v => Math.round(v * 10) / 10
  const saveHome = v => { home = v; try { if (v === null) rmSync(homeFile, { force: true }); else writeFileSync(homeFile, JSON.stringify({ homeDb: v })) } catch (e) { log('MIC LEVEL', e.message) } }

  return {
    /** Checks the tool works (reads the level once). */
    async check() {
      const r = await ask('get')
      if (r.ok) { error = ''; last = r.db } else error = r.error
      return r.ok
    },
    state: () => ({ available: !!command && !broken && !error && last !== null, db: home === null || last === null ? 0 : round(last - home), error }),
    /** relDb is relative to the home level; 0 puts the mic back and forgets the home level. */
    close() { if (proc) { proc.stdin.end(); proc.kill() } },
    async set(relDb) {
      if (home === null) {
        if (relDb === 0) return 0
        const r = await ask('get'); if (!r.ok) throw new Error(r.error)
        saveHome(r.db)
      }
      const r = await ask(`set ${(home + relDb).toFixed(2)}`)
      if (!r.ok) throw new Error(r.error)
      last = r.db
      const rel = round(r.db - home)
      if (relDb === 0) saveHome(null)
      return rel
    },
  }
}
