'use client'

import { useState } from 'react'

/**
 * Tabs for a page section. On a computer they sit in a row; on phones and tablets they fold into one menu button
 * that shows the open tab, so the row never wraps or eats the screen.
 */
export default function TabBar<K extends string>({ tabs, value, onChange, label }: { tabs: readonly (readonly [K, string])[]; value: K; onChange: (k: K) => void; label: string }) {
  const [open, setOpen] = useState(false)
  const current = tabs.find(t => t[0] === value)?.[1] ?? ''
  return (
    <div className="tabbar">
      <div className="hidden lg:flex gap-1 border-b border-br-dk-border" role="tablist" aria-label={label}>
        {tabs.map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={value === k} onClick={() => onChange(k)}
            className={`text-base px-4 min-h-11 -mb-px border-b-2 ${value === k ? 'border-br-gold text-br-gold font-semibold' : 'border-transparent text-br-dk-sub hover:text-br-dk-text'}`}>{l}</button>
        ))}
      </div>
      <div className="lg:hidden relative">
        <button type="button" aria-expanded={open} aria-label={`${label}: ${current}`} onClick={() => setOpen(o => !o)}
          className="ops-card w-full min-h-11 px-4 flex items-center gap-3 text-base text-left">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
          <span className="flex-1 font-semibold">{current}</span><span aria-hidden="true">{open ? '−' : '+'}</span>
        </button>
        {open && (
          <ul className="ops-card absolute z-20 left-0 right-0 mt-1 py-1 shadow-lg" role="menu">
            {tabs.map(([k, l]) => (
              <li key={k}><button type="button" role="menuitemradio" aria-checked={value === k} onClick={() => { onChange(k); setOpen(false) }}
                className={`w-full text-left min-h-11 px-4 text-base ${value === k ? 'font-semibold text-br-gold' : ''}`}>{l}</button></li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
