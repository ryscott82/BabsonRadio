import Link from 'next/link'
import type { ReactNode } from 'react'

// The paper look for the backend pages, built once: light paper, deep green, soft cards, serif headlines. No all caps anywhere.
// Links and buttons carry the `pp` class so the legacy skin (globals.css .ops-paper) leaves them alone.

export const INK = '#1f2a24'
export const GREEN = '#0f5233'
export const PAPER = '#f6f1e6'
export const LINE = '#d9d0b8'

export const btn = 'pp inline-flex items-center justify-center min-h-11 px-5 rounded-[10px] bg-[#0f5233] text-[#f6f1e6] text-base no-underline hover:bg-[#0a3a24] disabled:opacity-50 cursor-pointer'
export const btnGhost = 'pp inline-flex items-center justify-center min-h-11 px-5 rounded-[10px] border border-[#0f5233] text-[#0f5233] bg-transparent text-base no-underline hover:bg-[#0f5233]/10 disabled:opacity-50 cursor-pointer'
export const btnDanger = 'pp inline-flex items-center justify-center min-h-11 px-5 rounded-[10px] bg-[#b3261f] text-white text-base no-underline hover:bg-[#8f1d17] disabled:opacity-50 cursor-pointer'
export const field = 'w-full min-h-12 rounded-[12px] border border-[#bdb08a] bg-white px-4 text-lg text-[#1f2a24]'

export function Page({ title, sub, children, aside }: { title: string; sub?: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="px-5 lg:px-10 py-8 space-y-6 max-w-6xl">
      <header className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
        <h1 className="text-4xl leading-tight" style={{ fontFamily: 'Georgia, "Times New Roman", serif', fontWeight: 400 }}>{title}</h1>
        {sub && <p className="text-lg opacity-75">{sub}</p>}
        {aside && <div className="ml-auto">{aside}</div>}
      </header>
      {children}
    </div>
  )
}

export function Card({ title, children, className = '' }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-[18px] border border-[#d9d0b8] bg-white p-5 space-y-3 min-w-0 ${className}`}>
      {title && <h2 className="text-2xl" style={{ fontFamily: 'Georgia, serif', fontWeight: 400 }}>{title}</h2>}
      {children}
    </section>
  )
}

/** A big card that is a link: the way into a page. `tone="green"` is the one to do first. */
export function Tile({ href, title, text, tone = 'white', mark }: { href: string; title: string; text?: string; tone?: 'white' | 'green'; mark?: string }) {
  const c = tone === 'green' ? 'bg-[#0f5233] text-[#f6f1e6] border-[#0f5233]' : 'bg-white text-[#1f2a24] border-[#d9d0b8] hover:border-[#0f5233]'
  return (
    <Link href={href} className={`pp block rounded-[18px] border p-5 no-underline space-y-1 ${c}`}>
      {mark && <span className={`block text-4xl leading-none ${tone === 'green' ? '' : 'text-[#0f5233]'}`} style={{ fontFamily: 'Georgia, serif' }}>{mark}</span>}
      <span className="block text-xl pt-1">{title}</span>
      {text && <span className="block text-base opacity-75">{text}</span>}
    </Link>
  )
}

export function Chip({ children, tone = 'plain' }: { children: ReactNode; tone?: 'plain' | 'good' | 'warn' | 'bad' }) {
  const c = tone === 'good' ? 'bg-[#dcefe4] text-[#0f5233]' : tone === 'warn' ? 'bg-[#fff3cf] text-[#6b4e00]' : tone === 'bad' ? 'bg-[#f6d9d6] text-[#8f1d17]' : 'bg-[#ece5d3] text-[#3b4a41]'
  return <span className={`inline-flex items-center rounded-full px-3 py-0.5 text-base ${c}`}>{children}</span>
}

const SWATCH = ['#c96f4a', '#5b8a72', '#7a6aa8', '#b08a2e', '#4f7fa8', '#a8567a']
export function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  const ini = name.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]?.toUpperCase()).join('') || '?'
  const bg = SWATCH[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % SWATCH.length]
  return <span aria-hidden className="inline-flex shrink-0 items-center justify-center rounded-full text-white" style={{ width: size, height: size, background: bg, fontSize: size * 0.4 }}>{ini}</span>
}

export const Skeleton = ({ h = 96 }: { h?: number }) => <div aria-busy className="rounded-[18px] bg-[#ece5d3] motion-safe:animate-pulse" style={{ height: h }} />
export const ErrorLine = ({ children }: { children: ReactNode }) => <p role="alert" className="rounded-[12px] bg-[#f6d9d6] text-[#8f1d17] px-4 py-2 text-base">{children}</p>
