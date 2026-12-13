'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { AutoConfig } from '@/lib/autoschedule'
import { MIN_SPECIAL_SHARE, SPECIAL_PRESETS, describeWhen, specialForDay, type AutoSpecial, type SpecialWhen } from '@/lib/autoSpecials'

// Special days: holidays and events that change the music. A month calendar (two months at a time) shows what each day plays; tap a day, or drag across
// days, to give it a playlist. Special-occasion playlists (set on the playlist list) only ever play here. Live shows and bookings always win.

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const pad = (n: number) => String(n).padStart(2, '0')
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`
const parts = (s: string): [number, number, number] => { const [y, m, d] = s.split('-').map(Number); return [y, m, d] }
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()
function hue(label: string) { let h = 0; for (const c of label) h = (h * 31 + c.charCodeAt(0)) % 360; return h }
const newId = () => `sp-${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`

interface Draft {
  id?: string; name: string; playlist: string; when: SpecialWhen; from: string; to: string; yearly: boolean
  allDay: boolean; start: string; end: string; share: number; enabled: boolean
}

function blankDraft(cfg: AutoConfig, from: string, to: string): Draft {
  const pls = cfg.playlists ?? []
  const pick = pls.find(p => p.special && p.enabled !== false) ?? pls.find(p => p.enabled !== false) ?? pls[0]
  const [fy, fm, fd] = parts(from), [, tm, td] = parts(to)
  return { name: 'Special day', playlist: pick?.name ?? '', when: { type: 'days', from: [fm, fd], to: [tm, td], year: fy }, from, to, yearly: true, allDay: true, start: '18:00', end: '02:00', share: 1, enabled: true }
}
function draftOf(s: AutoSpecial, year: number): Draft {
  const w = s.when
  const base = { id: s.id, name: s.name, playlist: s.playlist, when: w, yearly: !(w.type === 'days' && w.year !== undefined), allDay: !s.hours, start: s.hours?.start ?? '18:00', end: s.hours?.end ?? '02:00', share: s.share, enabled: s.enabled !== false }
  if (w.type !== 'days') return { ...base, from: iso(year, 1, 1), to: iso(year, 1, 1) }
  const fy = w.year ?? year
  return { ...base, from: iso(fy, w.from[0], w.from[1]), to: iso(w.from[0] > w.to[0] ? fy + 1 : fy, w.to[0], w.to[1]) }
}
function specialOf(d: Draft): AutoSpecial {
  let when = d.when
  if (when.type === 'days') {
    const [fy, fm, fd] = parts(d.from), [, tm, td] = parts(d.to)
    when = { type: 'days', from: [fm, fd], to: [tm, td], ...(d.yearly ? {} : { year: fy }) }
  }
  return { id: d.id ?? newId(), name: d.name.trim() || 'Special day', playlist: d.playlist, when, ...(d.enabled ? {} : { enabled: false }), ...(d.allDay ? {} : { hours: { start: d.start, end: d.end } }), share: Math.min(1, Math.max(MIN_SPECIAL_SHARE, d.share)) }
}

export default function AutoSpecials({ cfg, update }: { cfg: AutoConfig; update: (p: Partial<AutoConfig>) => void }) {
  const specials = useMemo(() => cfg.specials ?? [], [cfg.specials])
  const playlists = cfg.playlists ?? []
  const today = useMemo(() => { const n = new Date(); return { y: n.getFullYear(), m: n.getMonth() + 1, d: n.getDate() } }, [])
  const [base, setBase] = useState({ y: today.y, m: today.m })
  const [draft, setDraft] = useState<Draft | null>(null)
  const [anchor, setAnchor] = useState<string | null>(null)
  const [hover, setHover] = useState<string | null>(null)
  const dragging = useRef(false)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    const up = () => {
      if (!dragging.current) return
      dragging.current = false
    }
    window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up)
    return () => { window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up) }
  }, [])

  const range = anchor && hover ? (anchor <= hover ? [anchor, hover] : [hover, anchor]) : anchor ? [anchor, anchor] : null

  function openDay(from: string, to: string) {
    const [y, m, d] = parts(from)
    const hit = from === to ? specialForDay(specials, y, m, d) : undefined
    setMsg('')
    setDraft(hit ? draftOf(hit, y) : blankDraft(cfg, from, to))
  }
  function finishDrag() {
    if (!dragging.current) return
    dragging.current = false
    if (anchor) { const [a, b] = range ?? [anchor, anchor]; openDay(a, b) }
    setAnchor(null); setHover(null)
  }

  function save() {
    if (!draft) return
    if (!draft.playlist) { setMsg('Pick a playlist first.'); return }
    const s = specialOf(draft)
    const next = draft.id ? specials.map(x => (x.id === draft.id ? s : x)) : [...specials, s]
    update({ specials: next })
    setDraft(null); setMsg('Saved here. Press Rebuild now (or Save) to put it on the schedule.')
  }
  function remove() {
    if (!draft?.id) { setDraft(null); return }
    update({ specials: specials.filter(x => x.id !== draft.id) })
    setDraft(null); setMsg('Removed. Press Rebuild now (or Save) to update the schedule.')
  }
  const toggle = (id: string, on: boolean) => update({ specials: specials.map(x => (x.id === id ? (on ? { ...x, enabled: undefined } : { ...x, enabled: false }) : x)) })
  function fromPreset(key: string) {
    const pr = SPECIAL_PRESETS.find(p => p.key === key)
    if (!pr) return
    const d = blankDraft(cfg, iso(today.y, 1, 1), iso(today.y, 1, 1))
    setMsg('')
    setDraft({ ...d, name: pr.name, when: pr.when, yearly: true, from: pr.when.type === 'days' ? iso(today.y, pr.when.from[0], pr.when.from[1]) : d.from, to: pr.when.type === 'days' ? iso(pr.when.from[0] > pr.when.to[0] ? today.y + 1 : today.y, pr.when.to[0], pr.when.to[1]) : d.to })
  }

  const month = (y: number, m: number) => {
    const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay()
    const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: daysIn(y, m) }, (_, i) => i + 1)]
    return (
      <div key={`${y}-${m}`} className="min-w-0">
        <div className="font-semibold text-br-dk-text mb-1">{MONTHS[m - 1]} {y}</div>
        <div className="grid grid-cols-7 gap-[3px] select-none" role="grid" aria-label={`${MONTHS[m - 1]} ${y}`}>
          {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((c, i) => <div key={i} className="text-center text-xs text-br-dk-muted">{c}</div>)}
          {cells.map((d, i) => {
            if (d === null) return <div key={`e${i}`} />
            const id = iso(y, m, d)
            const s = specialForDay(specials, y, m, d)
            const prev = new Date(Date.UTC(y, m - 1, d - 1))
            const before = specialForDay(specials, prev.getUTCFullYear(), prev.getUTCMonth() + 1, prev.getUTCDate())
            const inSel = range && id >= range[0] && id <= range[1]
            const isToday = y === today.y && m === today.m && d === today.d
            const color = s ? `hsl(${hue(s.playlist)} 50% 38% / ${s.share >= 1 ? 0.95 : 0.6})` : undefined
            return (
              <button key={id} type="button" role="gridcell" title={s ? `${s.name}: ${s.playlist}` : 'Tap to add a special'}
                      className={`relative h-12 rounded-md text-left px-1 py-0.5 text-xs border overflow-hidden ${s ? 'text-white border-transparent' : 'text-br-dk-sub border-br-dk-border bg-br-surface2/40'}`}
                      style={{ background: color, outline: inSel ? '2px solid #fff' : isToday ? '2px solid var(--br-accent)' : undefined, outlineOffset: -2 }}
                      onPointerDown={e => { if (e.pointerType === 'mouse') { dragging.current = true; setAnchor(id); setHover(id) } }}
                      onPointerEnter={() => { if (dragging.current) setHover(id) }}
                      onPointerUp={() => { if (dragging.current) finishDrag() }}
                      onClick={e => { if (e.detail === 0 || (e as unknown as PointerEvent).pointerType !== 'mouse') openDay(id, id) }}>
                <span className="block font-medium leading-none">{d}</span>
                {s && s.id !== before?.id && <span className="block leading-tight truncate text-[10px] opacity-90">{s.name}</span>}
              </button>
            )
          })}
        </div>
      </div>
    )
  }
  const second = base.m === 12 ? { y: base.y + 1, m: 1 } : { y: base.y, m: base.m + 1 }
  const shift = (by: number) => setBase(b => { const t = b.y * 12 + (b.m - 1) + by; return { y: Math.floor(t / 12), m: (t % 12) + 1 } })
  const legend = [...new Map(specials.filter(s => s.enabled !== false).map(s => [s.playlist, s])).values()]

  return (
    <section className="sk-raised p-3 space-y-3" aria-labelledby="specials-h">
      <h2 id="specials-h" className="text-br-gold text-sm">Special days</h2>
      <p className="text-sm text-br-dk-sub">
        Holidays and events that change the music. Tap a day, or drag across days, to give it a playlist. Live shows and bookings always win. Special days replace the numbers above on those days.
      </p>
      {playlists.length === 0 && <p className="text-sm text-br-dk-sub">Add a playlist first (and mark it &ldquo;Special occasion&rdquo; if it is only for holidays).</p>}

      <div className="grid xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-4 items-start">
        <div className="space-y-2 min-w-0" onPointerUp={() => { if (dragging.current) finishDrag() }} onPointerLeave={() => { if (dragging.current && !hover) { dragging.current = false; setAnchor(null) } }}>
          <div className="flex items-center gap-2">
            <button type="button" className="sk-key px-3 py-1 text-sm min-h-9" aria-label="Earlier months" onClick={() => shift(-1)}>‹</button>
            <button type="button" className="sk-key px-3 py-1 text-sm min-h-9" aria-label="Later months" onClick={() => shift(1)}>›</button>
            <button type="button" className="text-sm text-br-dk-sub underline" onClick={() => setBase({ y: today.y, m: today.m })}>Today</button>
          </div>
          <div className="grid md:grid-cols-2 gap-4">{month(base.y, base.m)}{month(second.y, second.m)}</div>
          {legend.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {legend.map(s => <span key={s.playlist} className="text-xs text-white px-2.5 py-0.5 rounded-full" style={{ background: `hsl(${hue(s.playlist)} 50% 38%)` }}>{s.playlist}</span>)}
              <span className="text-xs text-br-dk-muted self-center">Paler days mix the playlist in with the usual music.</span>
            </div>
          )}
          {msg && <p className="text-sm text-br-gold">{msg}</p>}
        </div>

        <div className="space-y-3 min-w-0">
          {draft ? (
            <div className="border border-br-dk-border p-3 space-y-3" data-testid="special-editor">
              <h3 className="font-semibold text-br-dk-text">{draft.id ? 'Edit special day' : 'New special day'}</h3>
              <label className="block"><span className="block text-sm text-br-dk-sub mb-1">Name</span>
                <input className="sk-field w-full px-2 py-1.5 text-base text-br-dk-text min-h-11" value={draft.name} maxLength={60} onChange={e => setDraft({ ...draft, name: e.target.value })} /></label>
              {draft.when.type === 'days'
                ? (
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block"><span className="block text-sm text-br-dk-sub mb-1">From</span>
                      <input type="date" className="sk-field w-full px-2 py-1.5 text-base text-br-dk-text min-h-11" value={draft.from} onChange={e => e.target.value && setDraft({ ...draft, from: e.target.value, to: draft.to < e.target.value ? e.target.value : draft.to })} /></label>
                    <label className="block"><span className="block text-sm text-br-dk-sub mb-1">To</span>
                      <input type="date" className="sk-field w-full px-2 py-1.5 text-base text-br-dk-text min-h-11" value={draft.to} min={draft.from} onChange={e => e.target.value && setDraft({ ...draft, to: e.target.value })} /></label>
                  </div>
                )
                : <p className="text-sm text-br-dk-sub">{describeWhen(draft.when)}</p>}
              <label className="block"><span className="block text-sm text-br-dk-sub mb-1">Playlist</span>
                <select className="sk-field w-full px-2 py-1.5 text-base text-br-dk-text min-h-11" value={draft.playlist} onChange={e => setDraft({ ...draft, playlist: e.target.value })}>
                  {playlists.some(p => p.special) && <optgroup label="Special occasion">{playlists.filter(p => p.special).map(p => <option key={p.name} value={p.name}>{p.name}</option>)}</optgroup>}
                  <optgroup label="Other playlists">{playlists.filter(p => !p.special).map(p => <option key={p.name} value={p.name}>{p.name}</option>)}</optgroup>
                </select></label>
              <div>
                <span className="block text-sm text-br-dk-sub mb-1">Hours</span>
                <div className="grid grid-cols-2 gap-2" role="group" aria-label="Hours">
                  <button type="button" aria-pressed={draft.allDay} className="sk-key px-3 py-2 text-sm min-h-11" style={draft.allDay ? { borderColor: 'var(--br-accent)', color: 'var(--br-accent)' } : undefined} onClick={() => setDraft({ ...draft, allDay: true })}>All day</button>
                  <button type="button" aria-pressed={!draft.allDay} className="sk-key px-3 py-2 text-sm min-h-11" style={!draft.allDay ? { borderColor: 'var(--br-accent)', color: 'var(--br-accent)' } : undefined} onClick={() => setDraft({ ...draft, allDay: false })}>Set hours</button>
                </div>
                {!draft.allDay && (
                  <div className="grid grid-cols-2 gap-2 mt-2">
                    <input type="time" aria-label="Starts" className="sk-field px-2 py-1.5 text-base text-br-dk-text min-h-11" value={draft.start} onChange={e => setDraft({ ...draft, start: e.target.value })} />
                    <input type="time" aria-label="Ends" className="sk-field px-2 py-1.5 text-base text-br-dk-text min-h-11" value={draft.end} onChange={e => setDraft({ ...draft, end: e.target.value })} />
                    <p className="col-span-2 text-xs text-br-dk-muted">An end time before the start runs past midnight (6 PM to 2 AM).</p>
                  </div>
                )}
              </div>
              <label className="block"><span className="block text-sm text-br-dk-sub mb-1">How much: {draft.share >= 1 ? 'only this playlist' : `${Math.round(draft.share * 100)}% mixed in with the usual music`}</span>
                <input type="range" className="ios-range" min={MIN_SPECIAL_SHARE} max={1} step={0.1} value={draft.share} aria-label="How much"
                       style={{ ['--pct' as string]: `${((draft.share - MIN_SPECIAL_SHARE) / (1 - MIN_SPECIAL_SHARE)) * 100}%` }}
                       onChange={e => setDraft({ ...draft, share: Math.round(Number(e.target.value) * 10) / 10 })} /></label>
              {draft.when.type === 'days' && (
                <div>
                  <span className="block text-sm text-br-dk-sub mb-1">Repeat</span>
                  <div className="grid grid-cols-2 gap-2" role="group" aria-label="Repeat">
                    <button type="button" aria-pressed={draft.yearly} className="sk-key px-3 py-2 text-sm min-h-11" style={draft.yearly ? { borderColor: 'var(--br-accent)', color: 'var(--br-accent)' } : undefined} onClick={() => setDraft({ ...draft, yearly: true })}>Every year</button>
                    <button type="button" aria-pressed={!draft.yearly} className="sk-key px-3 py-2 text-sm min-h-11" style={!draft.yearly ? { borderColor: 'var(--br-accent)', color: 'var(--br-accent)' } : undefined} onClick={() => setDraft({ ...draft, yearly: false })}>This year only</button>
                  </div>
                </div>
              )}
              {draft.playlist && !playlists.find(p => p.name === draft.playlist)?.special && (
                <p className="text-xs text-br-dk-muted">{draft.playlist} also plays in the normal mix. Mark a playlist &ldquo;Special occasion&rdquo; below to keep it for special days only.</p>
              )}
              <div className="flex flex-wrap gap-2">
                <button type="button" className="sk-key px-4 py-2 text-base min-h-11" style={{ borderColor: 'var(--br-accent)', color: 'var(--br-accent)' }} onClick={save}>Save</button>
                <button type="button" className="sk-key px-4 py-2 text-base min-h-11" onClick={() => setDraft(null)}>Cancel</button>
                {draft.id && <button type="button" className="px-3 py-2 text-base text-br-dk-sub hover:text-br-red min-h-11" onClick={remove}>Remove</button>}
              </div>
            </div>
          ) : (
            <div className="border border-br-dk-border p-3 space-y-2">
              <p className="text-sm text-br-dk-sub">Pick a day on the calendar, or start from a holiday:</p>
              <select className="sk-field w-full px-2 py-1.5 text-base text-br-dk-text min-h-11" value="" aria-label="Add from holidays" onChange={e => fromPreset(e.target.value)}>
                <option value="">Add from holidays…</option>
                {SPECIAL_PRESETS.map(p => <option key={p.key} value={p.key}>{p.name}</option>)}
              </select>
              <button type="button" className="sk-key px-3 py-2 text-sm min-h-11" onClick={() => openDay(iso(today.y, today.m, today.d), iso(today.y, today.m, today.d))}>Add a special day</button>
            </div>
          )}

          {specials.length > 0 && (
            <ul className="divide-y divide-br-dk-border border border-br-dk-border">
              {specials.map(s => (
                <li key={s.id} className={`px-3 py-2 flex items-center gap-3 text-sm ${s.enabled === false ? 'opacity-60' : ''}`}>
                  <span aria-hidden className="w-2.5 h-2.5 shrink-0" style={{ background: `hsl(${hue(s.playlist)} 50% 45%)` }} />
                  <button type="button" className="min-w-0 flex-1 text-left" onClick={() => { setMsg(''); setDraft(draftOf(s, today.y)) }}>
                    <span className="block text-br-dk-text truncate">{s.name}</span>
                    <span className="block text-xs text-br-dk-muted truncate">{s.playlist} · {describeWhen(s.when)}{s.hours ? ` · ${s.hours.start}–${s.hours.end}` : ''}{s.share < 1 ? ` · ${Math.round(s.share * 100)}%` : ''}</span>
                  </button>
                  <label className="flex items-center gap-1 text-xs text-br-dk-sub shrink-0 min-h-9"><input type="checkbox" className="w-4 h-4" checked={s.enabled !== false} onChange={e => toggle(s.id, e.target.checked)} aria-label={`${s.name} on`} />On</label>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  )
}
