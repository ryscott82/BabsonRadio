'use client'

import { useState } from 'react'
import EmojiGlyph from '@/components/EmojiGlyph'
import { EMOJI_GROUPS, searchEmojis } from '@/lib/emojiList'

/** Pick emojis without the keyboard: search or browse by group, tap to add. Shows what's chosen, each with a remove button. */
export default function EmojiPicker({ value, onChange, max = 8 }: { value: string[]; onChange: (v: string[]) => void; max?: number }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const full = value.length >= max
  const add = (e: string) => { if (!full && !value.includes(e)) onChange([...value, e]) }
  const cell = (e: string, w: string) => (
    <button key={e} type="button" title={w} aria-label={`Add ${w.split(' ')[0]}`} disabled={full || value.includes(e)} onClick={() => add(e)}
      className="w-11 h-11 rounded-lg text-2xl flex items-center justify-center hover:outline hover:outline-1 disabled:opacity-30"><EmojiGlyph e={e} size="1.6rem" /></button>
  )
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {value.map(e => (
          <span key={e} className="ops-card inline-flex items-center gap-1 pl-2 pr-1 min-h-11 text-2xl">
            <EmojiGlyph e={e} size="1.5rem" />
            <button type="button" aria-label="Remove" className="w-8 h-8 text-base opacity-70 hover:opacity-100" onClick={() => onChange(value.filter(x => x !== e))}>×</button>
          </span>
        ))}
        <button type="button" className="ops-btn min-h-11 px-4" aria-expanded={open} onClick={() => setOpen(o => !o)}>{open ? 'Done' : full ? `${max} of ${max} picked` : 'Add emojis'}</button>
      </div>
      {open && (
        <div className="ops-card p-3 space-y-2">
          <input className="w-full min-h-11 px-3" placeholder="Search: guitar, fire, pittsburgh…" value={q} onChange={ev => setQ(ev.target.value)} aria-label="Search emojis" />
          <div className="max-h-72 overflow-y-auto space-y-2">
            {q.trim()
              ? <div className="flex flex-wrap">{searchEmojis(q).map(([e, w]) => cell(e, w))}{searchEmojis(q).length === 0 && <p className="text-sm opacity-80 p-2">Nothing matches. You can also paste any emoji in the box below.</p>}</div>
              : EMOJI_GROUPS.map(gr => (
                <div key={gr.name}><p className="text-sm opacity-80">{gr.name}</p><div className="flex flex-wrap">{gr.items.map(([e, w]) => cell(e, w))}</div></div>
              ))}
          </div>
        </div>
      )}
    </div>
  )
}
