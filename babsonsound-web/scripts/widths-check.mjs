// Cross-width check: opens every page at 360, 390, 768 and 1280 wide, saves a screenshot of each, and fails if a page
//   - scrolls sideways, or
//   - has a header control (avatar, menu, Host a show...) outside the window, or
//   - has readable text under 12 px, or a button or link under 32 px tall (inline links in a sentence are skipped).
// Usage (the site must be running, e.g. `npm run dev`):  npx playwright install chromium && BASE_URL=http://localhost:3000 node scripts/widths-check.mjs
// Optional: npm i -D @axe-core/playwright adds an accessibility scan (contrast, labels, names) to every page and width.
// Optional: STORAGE_STATE=state.json (a Playwright login file) to check signed-in pages. Screenshots go to ./width-shots/
import { mkdirSync } from 'node:fs'
let chromium
try { ({ chromium } = await import('playwright')) } catch { console.error('Install Playwright first: npm i -D playwright && npx playwright install chromium'); process.exit(2) }

const BASE = process.env.BASE_URL || 'http://localhost:3000'
const PAGES = ['/', '/library', '/events', '/about', '/profile', '/profile?host=1', '/training', '/studioaccess', '/trivia', '/terms', '/privacy', '/auth', '/eboard']
const WIDTHS = [[360, 740], [390, 844], [768, 1024], [1280, 800]]
mkdirSync('width-shots', { recursive: true })
const browser = await chromium.launch()
const ctx = await browser.newContext(process.env.STORAGE_STATE ? { storageState: process.env.STORAGE_STATE } : {})
let AxeBuilder = null
try { ({ default: AxeBuilder } = await import('@axe-core/playwright')) } catch { console.log('(axe not installed: skipping the accessibility scan. npm i -D @axe-core/playwright to turn it on)') }
let bad = 0
for (const [w, h] of WIDTHS) for (const path of PAGES) {
  const page = await ctx.newPage()
  await page.setViewportSize({ width: w, height: h })
  await page.goto(BASE + path, { waitUntil: 'networkidle' }).catch(() => {})
  await page.waitForTimeout(1500)
  const r = await page.evaluate(() => {
    const out = { overflow: document.documentElement.scrollWidth > innerWidth + 1, off: [], small: [], tap: [] }
    document.querySelectorAll('header button, header a').forEach(e => { const b = e.getBoundingClientRect(); if (b.width && (b.right > innerWidth + 1 || b.left < -1)) out.off.push((e.innerText || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 20)) })
    const seen = new Set(), tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n
    while ((n = tw.nextNode())) {
      const el = n.parentElement; if (!n.textContent.trim() || !el || seen.has(el)) continue; seen.add(el)
      const cs = getComputedStyle(el), r = el.getBoundingClientRect()
      if (!r.width || cs.visibility === 'hidden' || cs.display === 'none') continue
      if (parseFloat(cs.fontSize) < 12) out.small.push(n.textContent.trim().slice(0, 24))
    }
    document.querySelectorAll('button, a').forEach(e => { const b = e.getBoundingClientRect(), p = e.parentElement; if (!b.width || b.height >= 32) return; if (e.tagName === 'A' && p && p.childNodes.length > 1 && getComputedStyle(e).display === 'inline') return; out.tap.push((e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 20)) })
    return out
  })
  if (AxeBuilder) {
    // Real contrast, label and name checks. Text on photo textures is reported by axe as "needs review", not a failure.
    const ax = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze().catch(() => null)
    for (const v of ax?.violations ?? []) { bad++; console.log(`AXE  ${path} @${w}: ${v.id} (${v.impact}) x${v.nodes.length}: ${v.nodes[0]?.target?.join(' ')}`) }
  }
  const name = `${path.replace(/[^a-z0-9]+/gi, '_') || 'home'}-${w}.png`
  await page.screenshot({ path: `width-shots/${name}`, fullPage: true })
  const problems = [r.overflow && 'scrolls sideways', r.off.length && `outside the window: ${r.off.join(', ')}`, r.small.length && `text under 12px: ${[...new Set(r.small)].slice(0, 4).join(' | ')}`, r.tap.length && `controls under 32px: ${[...new Set(r.tap)].slice(0, 4).join(' | ')}`].filter(Boolean)
  if (problems.length) { bad++; console.log(`FAIL ${path} @${w}: ${problems.join('; ')}`) } else console.log(`ok   ${path} @${w}`)
  await page.close()
}
await browser.close()
process.exit(bad ? 1 : 0)
