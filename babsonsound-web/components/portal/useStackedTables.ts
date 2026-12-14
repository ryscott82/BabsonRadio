'use client'

import { useEffect, type RefObject } from 'react'

/**
 * Phones get tables as stacked cards (CSS in globals.css, .ps-root table): each cell needs its column name to show beside it,
 * so this copies the header text into a data-label on every cell, and again whenever a table's rows change.
 */
export function useStackedTables(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = root.current
    if (!el) return
    const label = () => {
      el.querySelectorAll('table').forEach(t => {
        // every header cell counts, an empty corner <td> too, so the names line up with their columns
        const top = t.querySelector('thead tr')
        const heads = top ? Array.from(top.children).map(th => th.textContent?.trim() ?? '') : []
        if (!heads.some(Boolean)) return
        t.querySelectorAll('tbody tr').forEach(tr => {
          Array.from(tr.children).forEach((td, i) => { const h = heads[i] ?? ''; if (td.getAttribute('data-label') !== h) td.setAttribute('data-label', h) })
        })
      })
    }
    label()
    const mo = new MutationObserver(label)
    mo.observe(el, { childList: true, subtree: true })
    return () => mo.disconnect()
  }, [root])
}
