// The Exit panel flag (C:\BabsonRadio\booth-exit.flag) holds the time an admin closed the booth panel. While it is under 30 minutes old the
// watchdog, the key blocker and the BUTT keeper all stand down. Once the booth page is talking to the helper again, the panel is back up, so
// the flag is removed and all three come back right away instead of waiting out the 30 minutes. Requests in the first 20 s after the flag
// was written don't count: the page that pressed Exit can still be finishing a request while its window closes.

/** deps: { read() -> string (throws when there is no flag), remove(), now(), log?, graceMs?=20000, windowMs?=1800000 } */
export function createExitFlag(deps) {
  const o = { graceMs: 20_000, windowMs: 30 * 60_000, ...deps }
  const at = () => { try { const t = Date.parse(String(o.read()).trim()); return Number.isFinite(t) ? t : null } catch { return null } }
  return {
    /** True while the booth panel is closed (flag under 30 minutes old). */
    active() { const t = at(); return t !== null && o.now() - t < o.windowMs },
    /** Call on each request from the booth page. Removes a flag once the page is back; returns true when it did. */
    boothSeen() {
      const t = at()
      if (t === null || o.now() - t < o.graceMs) return false
      try { o.remove() } catch { return false }
      o.log?.('EXIT PANEL OVER: the booth page is back, so the watchdog, key blocker and BUTT keeper are back on')
      return true
    },
  }
}
