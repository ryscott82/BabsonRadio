'use client'

import { useMemo, useState } from 'react'
import { PARTS, SIDES, inSeason, localParts, mixOf, partOf, setShare, type AutoConfig, type Part, type Side } from '@/lib/autoschedule'
import { DEFAULT_LEVEL, LEVELS, levelFromShare, sharesFromLevels } from '@/lib/autoSpecials'

// "How often each playlist plays" (the matrix). Playlists down the side, the five parts of the day across, with a Weekdays / Weekend switch
// (each side has its own matrix; a weekend box never set starts as a copy of the weekday one), and each box steps through
// Never, Rarely, Sometimes, Often, Mostly. The words are relative weights, so a column always adds up to 100% by itself, with any number of playlists.
// Seasonal playlists only show (and only play) in their season. Not wanted at all? Set every box to Never.
// The Advanced view shows exact numbers with iOS-style sliders.

function hue(label: string) { let h = 0; for (const c of label) h = (h * 31 + c.charCodeAt(0)) % 360; return h }
const key = (s: string) => s.trim().toLowerCase()
const pct = (x: number) => `${Math.round(x * 100)}%`
// Gold gets stronger with each step; the text flips to dark on the stronger ones.
const SHADE = [0.06, 0.22, 0.4, 0.65, 0.92]

export default function AutoMixGrid({ cfg, update }: { cfg: AutoConfig; update: (p: Partial<AutoConfig>) => void }) {
  const [advanced, setAdvanced] = useState(false)
  const all = useMemo(() => cfg.playlists ?? [], [cfg.playlists])
  const today = useMemo(() => localParts(Date.now(), cfg.timezone), [cfg.timezone])
  // Opens on the side of the week it is now.
  const [side, setSide] = useState<Side>(() => (PARTS.find(p => p.id === partOf(today.dow, today.minutes))?.side ?? 'weekday'))
  const parts = PARTS.filter(p => p.side === side)
  // Shown: every playlist that is on, and seasonal ones only in their season.
  const rows = all.filter(p => p.enabled !== false && inSeason(cfg, p.name, today.y, today.m, today.d))
  const saved = (g: string, part: Part): number | undefined => cfg.mixLevels?.[key(g)]?.[part]
  const isWords = (part: Part) => all.some(p => saved(p.name, part) !== undefined)
  const fallback = (g: string) => (all.find(p => p.name === g)?.special ? 0 : DEFAULT_LEVEL)
  const levelOf = (g: string, part: Part) => (isWords(part) ? saved(g, part) ?? fallback(g) : levelFromShare(shownNumber(g, part), rows.length))
  // A column still in numbers (from the old sliders): each playlist's share among the rows shown.
  function shownNumber(g: string, part: Part) {
    const tot = rows.reduce((a, p) => a + mixOf(cfg, p.name, part), 0)
    return tot > 0 ? mixOf(cfg, g, part) / tot : 0
  }
  function shownShare(g: string, part: Part) {
    if (!isWords(part)) return shownNumber(g, part)
    const s = sharesFromLevels(rows.map(p => levelOf(p.name, part)))
    return s[rows.findIndex(p => p.name === g)] ?? 0
  }

  function tap(g: string, part: Part) {
    // Every playlist gets a word for this part (hidden seasonal ones keep theirs); the tapped one steps to the next word.
    const levels = all.map(p => (rows.includes(p) ? levelOf(p.name, part) : saved(p.name, part) ?? fallback(p.name)))
    const i = all.findIndex(p => p.name === g)
    levels[i] = (levels[i] + 1) % LEVELS.length
    const shares = sharesFromLevels(levels)
    const mixLevels = { ...(cfg.mixLevels ?? {}) }, mix = { ...cfg.mix }
    all.forEach((p, k) => {
      mixLevels[key(p.name)] = { ...(mixLevels[key(p.name)] ?? {}), [part]: levels[k] }
      mix[key(p.name)] = { ...(mix[key(p.name)] ?? {}), [part]: shares[k] }
    })
    update({ mixLevels, mix })
  }
  function slide(g: string, part: Part, v: number) {
    const mixLevels = { ...(cfg.mixLevels ?? {}) }
    for (const p of all) if (mixLevels[key(p.name)]) { const { [part]: _gone, ...rest } = mixLevels[key(p.name)] ?? {}; void _gone; mixLevels[key(p.name)] = rest }
    update({ mix: setShare(cfg, g, part, v), mixLevels })
  }

  return (
    <section className="sk-raised p-3 space-y-3">
      <div className="flex items-center gap-3">
        <h2 className="text-br-gold text-sm flex-1">How often each playlist plays</h2>
        <div role="group" aria-label="Which part of the week" className="flex">
          {SIDES.map(x => (
            <button key={x.id} type="button" aria-pressed={side === x.id} title={x.when} onClick={() => setSide(x.id)}
                    className={`sk-key px-3 py-1 text-sm min-h-9 ${side === x.id ? 'text-br-gold font-semibold' : 'opacity-70'}`}>
              {x.label}
            </button>
          ))}
        </div>
        <button type="button" className="sk-key px-3 py-1 text-sm min-h-9" aria-pressed={advanced} onClick={() => setAdvanced(a => !a)}>{advanced ? 'Simple view' : 'Advanced view'}</button>
      </div>
      <p className="text-sm text-br-dk-sub">
        {advanced
          ? 'Exact shares. Each part of the week splits 100% between the playlists, so moving one slider moves the others.'
          : `${SIDES.find(x => x.id === side)?.label}: ${SIDES.find(x => x.id === side)?.when}. Tap a box to change how often a playlist plays then. Percentages are worked out for you. Never everywhere = it does not play. Seasonal playlists only show in their season.`}{' '}
        <a href="/admin/docs?guide=page-help#auto-dj">More</a>
      </p>

      {rows.length === 0 && <p className="text-sm text-br-dk-sub">No playlists yet. Add them under Playlist settings below.</p>}

      {rows.length > 0 && !advanced && (
        <div className="overflow-x-auto">
          <table className="w-full border-separate table-fixed" style={{ borderSpacing: 3, minWidth: 520 }}>
            <colgroup><col style={{ width: '9.5rem' }} />{parts.map(p => <col key={p.id} />)}</colgroup>
            <thead>
              <tr>
                <td />
                {parts.map(p => (
                  <th key={p.id} className="font-normal text-center align-bottom pb-1 leading-tight whitespace-nowrap overflow-hidden">
                    <span className="block text-[11px] text-br-dk-sub truncate">{p.label}</span>
                    <span className="block text-[10px] text-br-dk-muted truncate">{p.when}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(p => (
                <tr key={p.name}>
                  <th scope="row" className="text-left font-normal text-xs text-br-dk-text pr-1 whitespace-nowrap overflow-hidden text-ellipsis" title={p.name}>
                    <span aria-hidden className="inline-block w-2 h-2 mr-1.5 align-middle" style={{ background: `hsl(${hue(p.name)} 55% 50%)` }} />
                    {p.name}{p.special && <span className="ml-1 text-[10px] text-br-dk-muted">seasonal</span>}
                  </th>
                  {parts.map(part => {
                    const lv = levelOf(p.name, part.id)
                    const share = shownShare(p.name, part.id)
                    const a = SHADE[lv]
                    return (
                      <td key={part.id} className="p-0">
                        <button type="button" onClick={() => tap(p.name, part.id)} aria-label={`${p.name}, ${part.label}: ${LEVELS[lv]}, ${pct(share)}. Tap to change.`}
                                className="w-full min-h-10 rounded-md border border-br-dk-border text-center leading-tight px-0.5 whitespace-nowrap overflow-hidden"
                                style={{ background: `rgba(216,178,90,${a})`, color: a > 0.5 ? '#16110a' : undefined }}>
                          <span className="block text-[11px] font-medium">{LEVELS[lv]}</span>
                          <span className="block text-[10px] opacity-70 tabular-nums">{pct(share)}</span>
                        </button>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {rows.length > 0 && advanced && (
        <ul className="space-y-3">
          {rows.map(p => (
            <li key={p.name} className="border border-br-dk-border p-3 space-y-1">
              <h3 className="text-base font-semibold text-br-dk-text truncate flex items-center gap-2">
                <span aria-hidden className="w-2.5 h-2.5 shrink-0" style={{ background: `hsl(${hue(p.name)} 55% 50%)` }} />{p.name}
              </h3>
              {parts.map(part => {
                const v = mixOf(cfg, p.name, part.id)
                return (
                  <label key={part.id} className="grid grid-cols-[7.5rem_minmax(0,1fr)_2.75rem] items-center gap-2 min-h-9">
                    <span className="text-sm text-br-dk-sub leading-tight whitespace-nowrap">{part.label}<span className="block text-xs text-br-dk-muted">{part.when}</span></span>
                    <input type="range" className="ios-range" min={0} max={1} step={0.05} value={v} aria-label={`${p.name}, ${part.label}`}
                           style={{ ['--pct' as string]: `${v * 100}%`, ['--fill' as string]: `hsl(${hue(p.name)} 55% 50%)` }}
                           onChange={e => slide(p.name, part.id, Number(e.target.value))} />
                    <span className="text-sm text-br-dk-text text-right tabular-nums">{v === 0 ? 'Never' : v.toFixed(2)}</span>
                  </label>
                )
              })}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
