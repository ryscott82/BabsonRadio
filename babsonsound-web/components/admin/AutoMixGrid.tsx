'use client'

import { useState } from 'react'
import { PARTS, mixOf, setShare, type AutoConfig, type Part } from '@/lib/autoschedule'
import { LEVELS, levelFromShare, sharesFromLevels } from '@/lib/autoSpecials'

// "How often each playlist plays". The normal view is a tap grid: playlists down the side, the five parts of the week across, and each cell steps through
// Never, Rarely, Sometimes, Often, Mostly. The words are relative weights, so a column always adds up to 100% by itself, with any number of playlists.
// The Advanced view shows exact numbers with iOS-style sliders. Moving a slider sets that column by hand (its cells then show percentages until tapped).

function hue(label: string) { let h = 0; for (const c of label) h = (h * 31 + c.charCodeAt(0)) % 360; return h }
const key = (s: string) => s.trim().toLowerCase()
const pct = (x: number) => `${Math.round(x * 100)}%`
// Gold gets stronger with each step; the text flips to dark on the stronger ones.
const SHADE = [0.06, 0.22, 0.4, 0.65, 0.92]

export default function AutoMixGrid({ cfg, update }: { cfg: AutoConfig; update: (p: Partial<AutoConfig>) => void }) {
  const [advanced, setAdvanced] = useState(false)
  const main = (cfg.playlists ?? []).filter(p => !p.special)
  const n = main.length
  const isOff = (g: string) => (cfg.playlists ?? []).some(p => p.name === g && p.enabled === false)
  const word = (g: string, part: Part): number | undefined => cfg.mixLevels?.[key(g)]?.[part]
  const isWords = (part: Part) => n > 0 && main.every(p => word(p.name, part) !== undefined)
  const levelOf = (g: string, part: Part) => (isWords(part) ? (word(g, part) as number) : levelFromShare(mixOf(cfg, g, part), n))

  function commit(part: Part, levels: number[]) {
    const shares = sharesFromLevels(levels)
    const mixLevels = { ...(cfg.mixLevels ?? {}) }
    const mix = { ...cfg.mix }
    main.forEach((p, i) => {
      mixLevels[key(p.name)] = { ...(mixLevels[key(p.name)] ?? {}), [part]: levels[i] }
      mix[key(p.name)] = { ...(mix[key(p.name)] ?? {}), [part]: shares[i] }
    })
    update({ mixLevels, mix })
  }
  function tap(g: string, part: Part) {
    const cur = main.map(p => levelOf(p.name, part))
    const i = main.findIndex(p => p.name === g)
    cur[i] = (cur[i] + 1) % LEVELS.length
    commit(part, cur)
  }
  function slide(g: string, part: Part, v: number) {
    const mixLevels = { ...(cfg.mixLevels ?? {}) }
    for (const p of main) if (mixLevels[key(p.name)]) { const { [part]: _gone, ...rest } = mixLevels[key(p.name)] ?? {}; void _gone; mixLevels[key(p.name)] = rest }
    update({ mix: setShare(cfg, g, part, v), mixLevels })
  }

  return (
    <section className="sk-raised p-3 space-y-3">
      <div className="flex items-center gap-3">
        <h2 className="text-br-gold text-sm flex-1">How often each playlist plays</h2>
        <button type="button" className="sk-key px-3 py-1 text-sm min-h-9" aria-pressed={advanced} onClick={() => setAdvanced(a => !a)}>{advanced ? 'Simple view' : 'Advanced view'}</button>
      </div>
      <p className="text-sm text-br-dk-sub">
        {advanced
          ? 'Exact shares. Each part of the week splits 100% between the playlists, so moving one slider moves the others. Setting one by hand switches that part from words to numbers.'
          : 'Tap a box to change how often a playlist plays then: Never, Rarely, Sometimes, Often, Mostly. Percentages are worked out for you, so nothing has to add up.'}{' '}
        <a href="/admin/docs?guide=page-help#auto-dj">More</a>
      </p>

      {n === 0 && <p className="text-sm text-br-dk-sub">No playlists yet. Add one below (the name must match an AzuraCast playlist).</p>}

      {n > 0 && !advanced && (
        <div className="overflow-x-auto">
          <table className="w-full border-separate" style={{ borderSpacing: 3, minWidth: 440 }}>
            <thead>
              <tr>
                <td />
                {PARTS.map(p => <th key={p.id} className="text-xs font-normal text-br-dk-sub text-center align-bottom pb-1 leading-tight">{p.label}<span className="block text-br-dk-muted">{p.when}</span></th>)}
              </tr>
            </thead>
            <tbody>
              {main.map(p => (
                <tr key={p.name} className={isOff(p.name) ? 'opacity-50' : ''}>
                  <th scope="row" className="text-left font-normal text-sm text-br-dk-text pr-2 whitespace-nowrap max-w-40 truncate">
                    <span aria-hidden className="inline-block w-2.5 h-2.5 mr-2 align-baseline" style={{ background: `hsl(${hue(p.name)} 55% 50%)` }} />
                    <span className={isOff(p.name) ? 'line-through' : ''}>{p.name}</span>
                  </th>
                  {PARTS.map(part => {
                    const lv = levelOf(p.name, part.id)
                    const custom = !isWords(part.id)
                    const share = mixOf(cfg, p.name, part.id)
                    const a = SHADE[lv]
                    return (
                      <td key={part.id} className="p-0">
                        <button type="button" onClick={() => tap(p.name, part.id)} aria-label={`${p.name}, ${part.label}: ${custom ? pct(share) : LEVELS[lv]}. Tap to change.`}
                                className="w-full min-h-11 rounded-md border border-br-dk-border text-center leading-tight px-1"
                                style={{ background: `rgba(216,178,90,${a})`, color: a > 0.5 ? '#16110a' : undefined }}>
                          <span className="block text-sm font-medium">{custom ? pct(share) : LEVELS[lv]}</span>
                          <span className="block text-xs opacity-70">{custom ? 'by hand' : pct(share)}</span>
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

      {n > 0 && advanced && (
        <ul className="space-y-3">
          {main.map(p => (
            <li key={p.name} className={`border border-br-dk-border p-3 space-y-1 ${isOff(p.name) ? 'opacity-50' : ''}`}>
              <h3 className="text-base font-semibold text-br-dk-text truncate flex items-center gap-2">
                <span aria-hidden className="w-2.5 h-2.5 shrink-0" style={{ background: `hsl(${hue(p.name)} 55% 50%)` }} />{p.name}
              </h3>
              {PARTS.map(part => {
                const v = mixOf(cfg, p.name, part.id)
                return (
                  <label key={part.id} className="grid grid-cols-[7.5rem_minmax(0,1fr)_2.75rem] items-center gap-2 min-h-9">
                    <span className="text-sm text-br-dk-sub leading-tight">{part.label}<span className="block text-xs text-br-dk-muted">{part.when}</span></span>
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
