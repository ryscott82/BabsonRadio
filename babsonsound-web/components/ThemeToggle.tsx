'use client'

import { useEffect, useState } from 'react'

type Theme = 'light' | 'dark'

export function currentTheme(): Theme {
  const attr = document.documentElement.getAttribute('data-theme')
  if (attr === 'light' || attr === 'dark') return attr
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

/** Switch light and dark (the room's lamp uses it too: dark is the room in the evening). Tells other toggles on the page. */
export function flipTheme(): Theme {
  const next: Theme = currentTheme() === 'dark' ? 'light' : 'dark'
  document.documentElement.setAttribute('data-theme', next)
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => { m.removeAttribute('media'); m.setAttribute('content', next === 'dark' ? '#2b1a10' : '#4a2d1b') })
  try { localStorage.setItem('br-theme', next) } catch {}
  window.dispatchEvent(new Event('br:theme'))
  return next
}

export default function ThemeToggle() {
  const [theme, setTheme] = useState<Theme | null>(null)
  useEffect(() => {
    queueMicrotask(() => setTheme(currentTheme()))
    const on = () => setTheme(currentTheme())
    window.addEventListener('br:theme', on)
    return () => window.removeEventListener('br:theme', on)
  }, [])

  function flip() { setTheme(flipTheme()) }

  const dark = theme === 'dark'
  return (
    <button
      type="button" onClick={flip} role="switch" aria-checked={dark}
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      className="sk-key rounded-lg w-9 h-9 flex items-center justify-center text-br-dk-sub"
    >
      {dark ? (
        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path strokeLinecap="round" d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>
      ) : (
        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z"/></svg>
      )}
    </button>
  )
}
