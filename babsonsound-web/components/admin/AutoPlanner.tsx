'use client'

import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from 'react'
import { apiGet } from '@/lib/auth'
import { QUIET, gridKey, groupAzuraPlaylists, localParts, normalizeMix, planAutoBlocks, type AutoConfig, type AutoPlaylist, type Daypart } from '@/lib/autoschedule'
import AutoMixGrid from './AutoMixGrid'
import AutoSpecials from './AutoSpecials'

// Auto DJ settings. Normally nobody edits a schedule: each playlist has a number from 0 to 1 for five parts of the week
// (mornings, afternoons, evenings, weeknights, weekend nights) saying how often it plays, and the Auto DJ fills the schedule from those.
// Below, a weekly grid lets staff pin a playlist (or silence) to specific hours; that is rarely needed.
// Right: the next 3 days, redrawn as you edit. Real shows and booked slots are grey and the Auto DJ works around them.

interface Item { id: string; source: string; title: string; startAt: number; endAt: number }
interface Stat { label: string; weight: number; samples: number; parts: Record<Daypart, number> }
interface Seg { startMs: number; endMs: number; label: string; real: boolean }

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const GRID_DAYS = [1, 2, 3, 4, 5, 6, 0] // Monday first
const PX = 28            // pixels per hour on the preview
const CELL = 18          // pixels per hour on the hand-set grid
const HOUR_MS = 3_600_000
const DAY_MS = 24 * HOUR_MS

const on = (b: boolean): CSSProperties | undefined => (b ? { borderColor: 'var(--br-accent)', color: 'var(--br-accent)', background: 'var(--br-surface2)' } : undefined)

function clock(s: string) {
  const [h, m] = s.split(':').map(Number)
  if (Number.isNaN(h)) return s
  const hh = h % 24
  const t = `${hh % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''}`
  return `${t}${hh < 12 || h === 24 ? 'a' : 'p'}`
}

// A stable color per playlist name.
function hue(label: string) { let h = 0; for (const c of label) h = (h * 31 + c.charCodeAt(0)) % 360; return h }

export default function AutoPlanner({ cfg, update }: { cfg: AutoConfig; update: (p: Partial<AutoConfig>) => void }) {
  const lists = cfg.playlists ?? []
  const genres = lists.map(p => p.name)
  const isOff = (g: string) => lists.some(p => p.name === g && p.enabled === false)
  const [newName, setNewName] = useState('')
  const [brush, setBrush] = useState<string>(genres[0] ?? QUIET) // '' = back to automatic
  const [items, setItems] = useState<Item[]>([])
  const [now] = useState(() => Date.now())
  const [stats, setStats] = useState<Stat[]>([])
  const preview = useRef<HTMLDivElement | null>(null)
  const painter = useRef<HTMLDivElement | null>(null)
  const painting = useRef(false)
  const gridNow = useRef(cfg.grid ?? {})
  useEffect(() => { gridNow.current = cfg.grid ?? {} }, [cfg.grid])

  useEffect(() => { apiGet<{ items: Item[] }>('/api/schedule?days=4').then(r => setItems(r.items)).catch(() => {}) }, [])
  useEffect(() => { apiGet<{ stats: Stat[] }>('/api/admin/insights').then(r => setStats(r.stats)).catch(() => {}) }, [])
  // AzuraCast's own playlist names: for the version boxes and for adding new playlists in one go.
  const [azNames, setAzNames] = useState<string[]>([])
  useEffect(() => { apiGet<{ playlists: { name: string }[] }>('/api/admin/autoschedule/azuracast').then(r => setAzNames((r.playlists ?? []).map(p => p.name))).catch(() => {}) }, [])
  const [picked, setPicked] = useState<Record<string, boolean>>({})
  useEffect(() => { preview.current?.scrollTo({ top: Math.max(0, (new Date().getHours() - 1) * PX) }) }, [])
  useEffect(() => {
    const stop = () => { painting.current = false }
    window.addEventListener('pointerup', stop); window.addEventListener('pointercancel', stop)
    return () => { window.removeEventListener('pointerup', stop); window.removeEventListener('pointercancel', stop) }
  }, [])

  const box = 'sk-field px-2 py-1.5 text-sm text-br-dk-text'

  // ── Playlists and their numbers ──
  /** Take a playlist out of the Auto DJ for good (the playlist in AzuraCast is not touched). Hours set to it by hand go too. */
  function removePlaylist(g: string) {
    const left = lists.filter(p => p.name !== g)
    update({
      playlists: left, mix: normalizeMix(cfg.mix, left.filter(p => !p.special)),
      specials: (cfg.specials ?? []).filter(s => s.playlist !== g),
      grid: Object.fromEntries(Object.entries(cfg.grid ?? {}).filter(([, v]) => v !== g)),
      rules: cfg.rules.map(r => ({ ...r, fillers: r.fillers.filter(x => x !== g) })).filter(r => r.quiet || r.fillers.length > 0),
      defaultFillers: cfg.defaultFillers.filter(x => x !== g),
    })
    if (brush === g) setBrush(genres.find(x => x !== g) ?? QUIET)
  }
  function addPlaylist() {
    const v = newName.trim()
    if (!v) return
    if (!genres.some(g => g.toLowerCase() === v.toLowerCase())) { const next = [...lists, { name: v }]; update({ playlists: next, mix: normalizeMix(cfg.mix, next.filter(p => !p.special)), defaultFillers: [...cfg.defaultFillers, v] }) }
    setNewName('')
  }
  /** Skip a playlist for now: it keeps its numbers, the others fill in, and AzuraCast stops playing it. */
  const setExcluded = (g: string, off: boolean) => update({ playlists: lists.map(p => (p.name === g ? { ...p, ...(off ? { enabled: false } : { enabled: undefined }) } : p)) })
  /** Clean and explicit versions. 'one' = the same playlist any time; 'explicit' = explicit hours only; 'both' = a clean and an explicit version. */
  const versionMode = (p: AutoPlaylist) => (p.clean ? 'both' : p.explicit ? 'explicit' : 'one')
  function setVersions(g: string, patch: { mode?: string; clean?: string; explicit?: string }) {
    update({ playlists: lists.map(p => {
      if (p.name !== g) return p
      const mode = patch.mode ?? versionMode(p)
      const { clean: _c, explicit: _e, ...rest } = p; void _c; void _e
      if (mode === 'one') return rest
      // A guess from AzuraCast's names when a version is first switched on: "Pop (Clean)" and "Pop (Explicit)" for "Pop".
      const guess = (kind: 'clean' | 'explicit') => azNames.find(n => n.toLowerCase().startsWith(g.toLowerCase()) && new RegExp(`\\(${kind}\\)`, 'i').test(n))
      const explicit = patch.explicit || p.explicit || guess('explicit') || g
      const clean = mode === 'both' ? patch.clean || p.clean || guess('clean') || g : ''
      return { ...rest, ...(clean ? { clean } : {}), ...(explicit ? { explicit } : {}) }
    }) })
  }
  const newFromAz = useMemo(() => groupAzuraPlaylists(azNames, cfg), [azNames, cfg])
  /** Not offered ticked: AzuraCast's own fallback, jingles and archive playlists. */
  const plumbing = (n: string) => /backup|beds|archive|copyright|jingle|sweeper|station id/i.test(n)
  function addFromAz() {
    const add = newFromAz.filter(g => picked[g.name] ?? !plumbing(g.name))
    if (!add.length) return
    const next = [...lists, ...add]
    update({ playlists: next, mix: normalizeMix(cfg.mix, next.filter(p => !p.special)), defaultFillers: [...cfg.defaultFillers, ...add.map(a => a.name)] })
    setPicked({})
  }
  /** A special-occasion playlist leaves the mix above and plays only on special days. Its shares go to the others. */
  function setSpecialFlag(g: string, on: boolean) {
    const next = lists.map(p => (p.name === g ? { ...p, ...(on ? { special: true } : { special: undefined }) } : p))
    update({ playlists: next, mix: normalizeMix(cfg.mix, next.filter(p => !p.special)), mixLevels: {}, defaultFillers: cfg.defaultFillers.filter(x => x !== g || !on) })
  }

  // ── Hours set by hand ──
  function paint(dow: number, hour: number) {
    const k = gridKey(dow, hour)
    const cur = gridNow.current
    if ((brush === '' && !(k in cur)) || cur[k] === brush) return
    const next = { ...cur }
    if (brush === '') delete next[k]; else next[k] = brush
    gridNow.current = next
    update({ grid: next })
  }
  function cellAt(e: RPointerEvent) {
    const r = painter.current?.getBoundingClientRect()
    if (!r) return null
    const x = e.clientX - r.left, y = e.clientY - r.top
    const col = Math.floor(x / (r.width / 7)), row = Math.floor(y / CELL)
    return col >= 0 && col < 7 && row >= 0 && row < 24 ? { dow: GRID_DAYS[col], hour: row } : null
  }
  const handCount = Object.keys(cfg.grid ?? {}).length

  // ── The preview: three days from the start of today in station time ──
  const dayStart = useMemo(() => {
    const p = localParts(now, cfg.timezone)
    return Math.floor(now / 60_000) * 60_000 - p.minutes * 60_000
  }, [now, cfg.timezone])
  const segs = useMemo<Seg[]>(() => {
    const real = items.filter(i => i.source !== 'auto').map(i => ({ startMs: i.startAt, endMs: i.endAt, label: i.title, real: true }))
    let plan: Seg[] = []
    try {
      plan = planAutoBlocks({ cfg, fromMs: dayStart, untilMs: dayStart + 3 * DAY_MS, busy: real, weekly: [],
        weights: Object.fromEntries(stats.map(x => [x.label.toLowerCase(), x.weight])),
        partWeights: Object.fromEntries(stats.map(x => [x.label.toLowerCase(), x.parts])) })
        .map(b => ({ startMs: b.startMs, endMs: b.endMs, label: b.label, real: false }))
    } catch { /* an unfinished setting: show only the real shows */ }
    return [...plan, ...real]
  }, [cfg, items, dayStart, stats])

  const hours = Array.from({ length: 24 }, (_, h) => h)
  const nowTop = ((now - dayStart) / HOUR_MS) * PX

  return (
    <div className="space-y-4">
    <div className="grid lg:grid-cols-[minmax(0,32rem)_minmax(0,1fr)] gap-4 items-start">
      <div className="space-y-4 min-w-0">
        {/* How often each playlist plays: the tap grid (and the advanced sliders) */}
        <AutoMixGrid cfg={cfg} update={update} />

        {/* The playlist list */}
        <section className="sk-raised p-3 space-y-3">
          <h2 className="text-br-gold text-sm">Playlists</h2>
          <p className="text-sm text-br-dk-sub">Mark a holiday or event playlist as <strong>Special occasion</strong>: it leaves the grid above and plays only on the special days you set below.</p>
          <ul className="divide-y divide-br-dk-border border border-br-dk-border">
            {genres.map(g => {
              const sp = lists.find(p => p.name === g)?.special === true
              return (
                <li key={g} className="px-3 py-2 flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span aria-hidden className="w-2.5 h-2.5 shrink-0" style={{ background: `hsl(${hue(g)} 55% 50%)` }} />
                  <span className={`flex-1 min-w-32 text-base font-semibold text-br-dk-text truncate ${isOff(g) ? 'line-through opacity-60' : ''}`}>{g}{isOff(g) && <span className="ml-2 text-sm font-normal text-br-dk-muted no-underline">Left out for now</span>}</span>
                  <label className="flex items-center gap-2 text-sm text-br-dk-text min-h-9">
                    <input type="checkbox" className="w-4 h-4" checked={sp} onChange={e => setSpecialFlag(g, e.target.checked)} />
                    Special occasion
                  </label>
                  <label className="flex items-center gap-2 text-sm text-br-dk-text min-h-9">
                    <input type="checkbox" className="w-4 h-4" checked={isOff(g)} onChange={e => setExcluded(g, e.target.checked)} />
                    Leave out for now
                  </label>
                  <button type="button" className="text-sm text-br-dk-sub hover:text-br-red min-h-9" onClick={() => { if (window.confirm(`Remove ${g} from the Auto DJ? The playlist in AzuraCast is not deleted. To keep it for later, use "Leave out for now" instead.`)) removePlaylist(g) }}>Remove</button>
                  {(() => {
                    const pl = lists.find(p => p.name === g) as AutoPlaylist
                    const mode = versionMode(pl)
                    const pick = (v: string | undefined, key: 'clean' | 'explicit', label: string) => (
                      <label className="flex items-center gap-2 text-sm text-br-dk-sub min-w-0">{label}
                        <input key={v} className={`${box} min-w-0 w-48`} list="az-playlists" defaultValue={v ?? ''} placeholder="AzuraCast playlist"
                               onBlur={e => { const x = e.target.value.trim(); if (x && x !== v) setVersions(g, { [key]: x }) }} /></label>
                    )
                    return (
                      <div className="basis-full flex flex-wrap items-center gap-x-4 gap-y-1 pl-5">
                        <select className={box} aria-label={`${g}: versions`} value={mode} onChange={e => setVersions(g, { mode: e.target.value })}>
                          <option value="one">Plays any time</option>
                          <option value="both">Clean and explicit versions</option>
                          <option value="explicit">Explicit only (8 PM–6 AM)</option>
                        </select>
                        {mode === 'both' && pick(pl.clean, 'clean', 'Clean 6a–8p')}
                        {mode !== 'one' && pick(pl.explicit, 'explicit', mode === 'both' ? 'Explicit 8p–6a' : 'Playlist')}
                      </div>
                    )
                  })()}
                </li>
              )
            })}
            {genres.length === 0 && <li className="px-3 py-2 text-sm text-br-dk-sub">No playlists yet. Add one below (the name must match an AzuraCast playlist).</li>}
          </ul>
          <datalist id="az-playlists">{azNames.map(n => <option key={n} value={n} />)}</datalist>
          {newFromAz.length > 0 && (
            <div className="border border-br-dk-border p-3 space-y-2" data-testid="az-import">
              <p className="text-sm text-br-dk-text">In AzuraCast but not on the Auto DJ yet. Clean and explicit versions are joined into one playlist.</p>
              <ul className="space-y-1">
                {newFromAz.map(n => (
                  <li key={n.name}>
                    <label className="flex items-center gap-2 text-sm text-br-dk-text min-h-9">
                      <input type="checkbox" className="w-4 h-4" checked={picked[n.name] ?? !plumbing(n.name)} onChange={e => setPicked({ ...picked, [n.name]: e.target.checked })} />
                      {n.name}<span className="text-br-dk-muted">{n.clean && n.explicit ? 'clean + explicit' : n.explicit ? 'explicit only' : ''}</span>
                    </label>
                  </li>
                ))}
              </ul>
              <button type="button" className="sk-key px-3 py-1.5 text-sm min-h-9" onClick={addFromAz}>Add the ticked playlists</button>
            </div>
          )}
          <div className="flex gap-2">
            <input className={`${box} flex-1 min-w-0`} value={newName} onChange={e => setNewName(e.target.value)} placeholder="New playlist name"
                   onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addPlaylist() } }} />
            <button type="button" className="sk-key px-3 py-1.5 text-sm" onClick={addPlaylist}>Add</button>
          </div>
          <p className="text-sm text-br-dk-muted">A new playlist gets an equal share everywhere, and the others shrink to make room. A playlist you leave out keeps its share on screen, and the others fill in for it when the schedule is built.</p>
        </section>

        {/* Hours set by hand */}
        <details className="sk-raised p-3" open={handCount > 0}>
          <summary className="cursor-pointer select-none text-br-gold text-sm min-h-9">Set hours by hand (rarely needed){handCount > 0 ? ` · ${handCount} set` : ''}</summary>
          <div className="pt-3 space-y-3">
            <p className="text-sm text-br-dk-sub">Pick a playlist, then click or drag over hours. Those hours always play that playlist; everything else follows the numbers above. &ldquo;Quiet&rdquo; schedules nothing (AzuraCast&rsquo;s default plays). &ldquo;Automatic&rdquo; puts an hour back.</p>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Brush">
              {genres.filter(g => !lists.find(p => p.name === g)?.special).map(g => (
                <button key={g} type="button" aria-pressed={brush === g} onClick={() => setBrush(g)} style={on(brush === g)} className="sk-key px-2.5 py-1 text-sm inline-flex items-center gap-2">
                  <span aria-hidden className="w-2.5 h-2.5" style={{ background: `hsl(${hue(g)} 55% 50%)` }} />{g}
                </button>
              ))}
              <button type="button" aria-pressed={brush === QUIET} onClick={() => setBrush(QUIET)} style={on(brush === QUIET)} className="sk-key px-2.5 py-1 text-sm">Quiet</button>
              <button type="button" aria-pressed={brush === ''} onClick={() => setBrush('')} style={on(brush === '')} className="sk-key px-2.5 py-1 text-sm">Automatic</button>
            </div>
            <div className="grid grid-cols-[2.25rem_minmax(0,1fr)] text-sm">
              <span />
              <div className="grid grid-cols-7 text-center text-br-dk-sub border-b border-br-dk-border">{GRID_DAYS.map(d => <span key={d} className="py-1">{DAY_NAMES[d]}</span>)}</div>
              <div className="relative" style={{ height: 24 * CELL }}>
                {hours.filter(h => h % 3 === 0).map(h => <span key={h} className="absolute right-1 text-xs text-br-dk-muted -translate-y-1/2" style={{ top: h * CELL + (h === 0 ? 6 : 0) }}>{clock(`${h}:00`)}</span>)}
              </div>
              <div ref={painter} className="grid grid-cols-7 select-none border-l border-br-dk-border" style={{ touchAction: 'none' }}
                   onPointerDown={e => { const c = cellAt(e); if (!c) return; painting.current = true; paint(c.dow, c.hour) }}
                   onPointerMove={e => { if (!painting.current) return; const c = cellAt(e); if (c) paint(c.dow, c.hour) }}>
                {GRID_DAYS.map(d => (
                  <div key={d} className="border-r border-br-dk-border/60">
                    {hours.map(h => {
                      const v = (cfg.grid ?? {})[gridKey(d, h)]
                      const style: CSSProperties = { height: CELL }
                      if (v === QUIET) style.background = 'repeating-linear-gradient(45deg, var(--br-surface2), var(--br-surface2) 3px, transparent 3px, transparent 6px)'
                      else if (v) style.background = `hsl(${hue(v)} 55% 50% / .6)`
                      return <div key={h} className="border-b border-br-dk-border/40" style={style} title={`${DAY_NAMES[d]} ${clock(`${h}:00`)}: ${v === QUIET ? 'Quiet' : v ?? 'Automatic'}`} />
                    })}
                  </div>
                ))}
              </div>
            </div>
            {handCount > 0 && <button type="button" className="text-sm text-br-dk-sub hover:text-br-red" onClick={() => { gridNow.current = {}; update({ grid: {} }) }}>Put every hour back to automatic</button>}
          </div>
        </details>

        {/* Blocks from the old schedule editor, still in effect until removed */}
        {cfg.rules.length > 0 && (
          <section className="sk-raised p-3 space-y-2">
            <h2 className="text-br-gold text-sm">Older custom blocks</h2>
            <p className="text-sm text-br-dk-sub">These came from the old schedule editor and still win over the numbers above. Remove them to let the numbers decide.</p>
            <ul className="divide-y divide-br-dk-border border border-br-dk-border">
              {cfg.rules.map(r => (
                <li key={r.id} className="px-3 py-2 flex items-baseline gap-3 text-sm">
                  <span className="text-br-dk-text truncate">{r.name}</span>
                  <span className="text-br-dk-muted truncate">{r.quiet ? 'Quiet' : r.fillers.join(', ')} · {r.days.length === 7 ? 'every day' : r.days.map(d => DAY_NAMES[d]).join(' ')} {clock(r.start)}–{clock(r.end)}{r.enabled === false ? ' · off' : ''}</span>
                  <button type="button" className="ml-auto shrink-0 text-br-dk-sub hover:text-br-red" onClick={() => update({ rules: cfg.rules.filter(x => x.id !== r.id) })}>Remove</button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {/* Right: next 3 days */}
      <section className="sk-raised p-3 min-w-0 lg:sticky lg:top-20">
        <div className="flex items-baseline justify-between gap-3 mb-2">
          <h2 className="text-br-gold text-sm">Next 3 days</h2>
          <span className="text-sm text-br-dk-muted">Preview of these settings. Grey = booked shows.</span>
        </div>
        <div className="grid grid-cols-[2.75rem_repeat(3,minmax(0,1fr))] text-sm text-br-dk-sub border-b border-br-dk-border">
          <span />
          {[0, 1, 2].map(d => (
            <span key={d} className="px-1 py-1 text-center">{new Date(dayStart + d * DAY_MS + 12 * HOUR_MS).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', timeZone: cfg.timezone })}</span>
          ))}
        </div>
        <div ref={preview} className="overflow-y-auto max-h-[70vh]">
          <div className="grid grid-cols-[2.75rem_repeat(3,minmax(0,1fr))] relative" style={{ height: 24 * PX }}>
            <div className="relative">
              {hours.filter(h => h > 0).map(h => (
                <span key={h} className="absolute right-1 text-sm text-br-dk-muted -translate-y-1/2" style={{ top: h * PX }}>{clock(`${h}:00`)}</span>
              ))}
            </div>
            {[0, 1, 2].map(d => {
              const ds = dayStart + d * DAY_MS
              return (
                <div key={d} className="relative border-l border-br-dk-border">
                  {hours.map(h => <div key={h} className="absolute left-0 right-0 border-t border-br-dk-border/60" style={{ top: h * PX }} />)}
                  {segs.map((s, i) => {
                    const a = Math.max(s.startMs, ds), b = Math.min(s.endMs, ds + DAY_MS)
                    if (b <= a) return null
                    const top = ((a - ds) / HOUR_MS) * PX, h = Math.max(((b - a) / HOUR_MS) * PX, 16)
                    const style: CSSProperties = s.real
                      ? { top, height: h, background: 'var(--br-surface2)', borderColor: 'var(--br-border2)' }
                      : { top, height: h, background: `hsl(${hue(s.label)} 55% 50% / .3)`, borderColor: `hsl(${hue(s.label)} 55% 50% / .6)` }
                    return (
                      <div key={i} title={s.label} className="absolute left-0.5 right-0.5 border text-left text-sm leading-tight px-1 overflow-hidden text-br-dk-text" style={style}>{s.label}</div>
                    )
                  })}
                  {d === 0 && <div aria-hidden className="absolute left-0 right-0 border-t-2 border-br-red" style={{ top: nowTop }} />}
                </div>
              )
            })}
          </div>
        </div>
      </section>
    </div>
    <AutoSpecials cfg={cfg} update={update} />
    </div>
  )
}
