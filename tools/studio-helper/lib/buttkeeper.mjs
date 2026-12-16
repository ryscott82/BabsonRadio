// Keeps BUTT open. On Dec 7 at 2:54 PM BUTT closed by itself (no show, no restart, no reboot) and stayed closed until someone noticed a day
// later. Every 15 s the helper asks BUTT for its status; once it has not answered for 45 s (closed, crashed, or open but frozen), the
// keeper asks the BUTT restart (lib/buttrestart.mjs) to bring it back: it starts BUTT if it is not running, or closes a frozen one first.
// If BUTT still doesn't come back, the next try waits longer each time (1, 2, 4, 8 minutes, then every 15). It stands down while an admin
// has closed the booth panel (booth-exit flag, up to 30 minutes, over as soon as the booth page is back: lib/exitflag.mjs) or the PC is in maintenance, so BUTT can be closed on purpose to change settings.

/**
 * deps: { status() -> Promise (rejects when BUTT does not answer), restart() -> Promise<string> (buttRestart.request),
 *   restarting() -> boolean, standDown() -> boolean, now(), log?, downMs?=45000, firstGapMs?=60000, maxGapMs?=900000 }
 */
export function createButtKeeper(deps) {
  const o = { downMs: 45_000, firstGapMs: 60_000, maxGapMs: 900_000, ...deps }
  const log = deps.log || (() => {})
  let downSince = null, nextTry = 0, gap = o.firstGapMs, tries = 0, busy = false

  async function tick() {
    if (busy || o.restarting()) return 'wait'
    busy = true
    try {
      const ok = await o.status().then(() => true, () => false)
      if (ok) {
        if (downSince !== null) log(`BUTT KEEPER: BUTT is answering again${tries ? ` (after ${tries} ${tries === 1 ? 'try' : 'tries'})` : ''}`)
        downSince = null; nextTry = 0; gap = o.firstGapMs; tries = 0
        return 'ok'
      }
      const t = o.now()
      if (downSince === null) { downSince = t; return 'down' }
      if (t - downSince < o.downMs || t < nextTry) return 'down'
      if (o.standDown()) return 'standing-down'
      tries++
      log(`BUTT KEEPER: BUTT has not answered for ${Math.round((t - downSince) / 1000)} s, bringing it back (try ${tries})`)
      const r = await o.restart()
      nextTry = o.now() + gap
      gap = Math.min(gap * 2, o.maxGapMs)
      return `restart:${r}`
    } finally { busy = false }
  }

  return { tick, state: () => ({ downSince, tries }) }
}
