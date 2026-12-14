// Screenshots of every page at desktop (1440), tablet (820) and mobile (390), signed out, signed in as an admin, and in dark mode for the main pages.
// Needs the emulated site running:  terminal 1 `npm run emulators`, terminal 2 `npm run dev:emulated`. Then:  node scripts/screenshots.mjs
// It makes its own throwaway admin in the EMULATOR only (refuses anything but localhost). Output: ./design-shots/<page>/<width>-<mode>.png and report.md
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs'
let chromium
try { ({ chromium } = await import('playwright')) } catch { console.error('Install Playwright first: npm i --no-save playwright && npx playwright install chromium'); process.exit(2) }

const BASE = process.env.BASE_URL || 'http://localhost:3000'
if (!/^https?:\/\/(localhost|127\.0\.0\.1)/.test(BASE)) { console.error('Local site only.'); process.exit(1) }
const OUT = process.env.OUT || 'design-shots'
const FORCE = process.argv.includes('--force')
const FORCE_IN = FORCE || process.argv.includes('--force-signed-in') // retake only the signed-in, E-board and admin pages // without it, pictures already saved are skipped, so a rerun carries on where the last run stopped
const AUTH = 'http://127.0.0.1:9099', FS = 'http://127.0.0.1:8080', PROJECT = 'demo-babsonradio'
const WIDTHS = { desktop: [1440, 900], tablet: [820, 1180], mobile: [390, 844] }
const PUBLIC = ['/', '/library', '/events', '/about', '/auth', '/privacy', '/terms', '/support', '/words', '/members', '/trivia', '/submit', '/shows', '/unsubscribe']
const SIGNED_IN = ['/profile', '/training', '/studioaccess', '/host', '/host/trivia', '/slots', '/browse', '/delete-account', '/booth', '/booth/door', '/support/errors']
const STAFF = ['/eboard', '/eboard/brand', '/eboard/resources', '/eboard/shows', '/eboard/events', '/eboard/music', '/eboard/people', '/eboard/posters', '/eboard/instagram', '/eboard/notes', '/eboard/quiet-hours', '/eboard/developer', '/arts', '/arts/people', '/arts/bans', '/arts/notes', '/arts/quiet-hours', '/arts/staff', '/arts/studio-form']
const ADMIN = ['/admin', '/admin/autoschedule', '/admin/birthdays', '/admin/blocked-words', '/admin/booth', '/admin/club-events', '/admin/controls', '/admin/docs', '/admin/easter-eggs', '/admin/email', '/admin/expert', '/admin/feedback', '/admin/insights', '/admin/library', '/admin/listening', '/admin/listening-limits', '/admin/media', '/admin/music-library', '/admin/music-library/activity', '/admin/music-library/review', '/admin/network', '/admin/notifications', '/admin/notify', '/admin/phone-changes', '/admin/phone-lookup', '/admin/playlog', '/admin/poster-maker', '/admin/quiz', '/admin/recording-deletions', '/admin/requests', '/admin/schedule', '/admin/server-load', '/admin/setlists', '/admin/settings', '/admin/show-updates', '/admin/site-text', '/admin/slots', '/admin/stats', '/admin/strikes', '/admin/studio-form', '/admin/studio-list', '/admin/tests', '/admin/training', '/admin/usage', '/admin/users']
const DARK = ['/', '/library', '/events', '/about', '/profile', '/eboard', '/admin', '/admin/poster-maker']

// A throwaway admin in the emulator.
const email = 'shots-admin@babson.edu', password = 'TestPassword21!'
let r = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }) })
let j = await r.json()
if (!j.localId) { r = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }) }); j = await r.json() }
if (!j.localId) { console.error('Could not make the test admin. Is `npm run emulators` running?', j); process.exit(1) }
// The emulator lets the owner token mark the email verified; without this every signed-in page shows the 'Verify your email' screen.
await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts:update`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' }, body: JSON.stringify({ localId: j.localId, emailVerified: true }) })
// Admin, and the current Terms already accepted, so the "We updated our Terms" box doesn't cover every signed-in picture.
const TERMS = readFileSync(new URL('../lib/terms.ts', import.meta.url), 'utf8').match(/TERMS_VERSION\s*=\s*'([^']+)'/)?.[1] ?? ''
await fetch(`${FS}/v1/projects/${PROJECT}/databases/(default)/documents/users/${j.localId}?updateMask.fieldPaths=level&updateMask.fieldPaths=termsVersion`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' }, body: JSON.stringify({ fields: { level: { stringValue: 'admin' }, termsVersion: { stringValue: TERMS } } }) })

let skipped = 0
const report = [], slug = p => (p === '/' ? 'home' : p.slice(1).replace(/[/?=&]/g, '-'))

async function signIn(ctx) {
  // The first visit can make the dev server compile the page and reload a few times, so try up to three times and wait generously.
  for (let attempt = 1; attempt <= 3; attempt++) {
    const page = await ctx.newPage()
    try {
      await page.goto(BASE + '/auth', { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {})
      await page.locator('input[type=email]').first().fill(email, { timeout: 60000 })
      await page.locator('input[type=password]').first().fill(password)
      await page.locator('form button[type=submit], form button:has-text("Sign in")').first().click()
      await page.waitForTimeout(5000)
      await page.close()
      return true
    } catch (e) {
      mkdirSync(OUT, { recursive: true })
      await page.screenshot({ path: `${OUT}/_signin-failed-${attempt}.png` }).catch(() => {})
      console.log(`Sign-in try ${attempt} failed: ${e.message.split('\n')[0]}`)
      await page.close().catch(() => {})
    }
  }
  return false
}
async function shoot(ctx, path, width, mode, force = FORCE) {
  if (!force && existsSync(`${OUT}/${slug(path)}/${width}-${mode}.png`)) { skipped++; return }
  const [w, h] = WIDTHS[width], page = await ctx.newPage()
  await page.setViewportSize({ width: w, height: h })
  await page.goto(BASE + path, { waitUntil: 'load', timeout: 30000 }).catch(() => {}) // not networkidle: the dev server never goes quiet
  await page.waitForTimeout(2500)
  // Close the one-time birth date popup so it does not cover the page (onboarding, shown to new accounts).
  const skip = page.getByRole('button', { name: /not now|skip|later|no thanks/i }).first()
  if (await skip.count()) await skip.click({ timeout: 2000 }).catch(() => {})
  await page.waitForSelector('body', { timeout: 10000 }).catch(() => {})
  const info = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth, h1: document.querySelectorAll('h1').length, errorText: /something went wrong|application error|404|could not load/i.test((document.body?.innerText ?? '').slice(0, 600)) }))
  const dir = `${OUT}/${slug(path)}`; mkdirSync(dir, { recursive: true })
  await page.screenshot({ path: `${dir}/${width}-${mode}.png`, fullPage: true }).catch(e => report.push(`- ${path} ${width} ${mode}: screenshot failed (${e.message.slice(0, 60)})`))
  const flags = []
  if (info.overflow > 1) flags.push(`sideways overflow ${info.overflow}px`)
  if (info.errorText) flags.push('error or not found text near the top')
  if (flags.length) report.push(`- ${path} ${width} ${mode}: ${flags.join(', ')}`)
  await page.close()
}

// keep the flags from earlier runs (only real findings), except for pages being retaken
const signedPaths = new Set([...SIGNED_IN, ...STAFF, ...ADMIN])
if (!FORCE && existsSync(`${OUT}/report.md`)) for (const l of readFileSync(`${OUT}/report.md`, 'utf8').split('\n')) {
  if (!l.startsWith('- ') || !/sideways overflow|error or not found/.test(l)) continue
  if (FORCE_IN && signedPaths.has(l.slice(2).split(' ')[0])) continue
  report.push(l)
}
const out = ['# Screenshot run', '', `Site: ${BASE}`, '', '## Flags (overflow or error text)']
// A fresh browser and sign-in for every width and mode, so one crashed browser cannot take the rest of the run with it; a crash is retried once.
const dead = e => /closed|Not supported|crash|Target/i.test(e.message)
for (const mode of ['light', 'dark']) for (const width of Object.keys(WIDTHS)) {
  const pub = mode === 'dark' ? PUBLIC.filter(p => DARK.includes(p)) : PUBLIC
  const rest = [...SIGNED_IN, ...STAFF, ...ADMIN].filter(p => mode === 'light' || DARK.includes(p))
  let browser, ctxOut, ctxIn, signedIn = false
  const launch = async () => {
    await browser?.close().catch(() => {})
    browser = await chromium.launch(); ctxOut = await browser.newContext({ colorScheme: mode }); ctxIn = await browser.newContext({ colorScheme: mode })
    signedIn = await signIn(ctxIn)
  }
  const one = async (p, signed) => {
    for (let tries = 0; tries < 2; tries++) {
      try { await shoot(signed ? ctxIn : ctxOut, p, width, mode, signed ? FORCE_IN : FORCE); return } catch (e) {
        if (dead(e) && tries === 0) { console.log('browser stopped, restarting it'); await launch(); continue }
        report.push(`- ${p} ${width} ${mode}: could not be captured (${e.message.slice(0, 70)})`); return
      }
    }
  }
  await launch()
  if (!signedIn) report.push(`- Could not sign in: signed-in, E-board and admin pages skipped for ${width} ${mode}`)
  for (const p of pub) { await one(p, false); console.log(mode, width, p) }
  if (signedIn) for (const p of rest) { await one(p, true); console.log(mode, width, p) }
  writeFileSync(`${OUT}/report.md`, out.concat(report.length ? report : ['None so far.']).join('\n') + '\n')
  await browser.close().catch(() => {})
}
out.push(...(report.length ? report : ['None found.']))
writeFileSync(`${OUT}/report.md`, out.join('\n') + '\n')
console.log(`${skipped} pictures were already there and skipped (--force retakes everything, --force-signed-in retakes only the signed-in pages).`)
console.log(`Done. Pictures are in ${OUT}/ and the flag list is ${OUT}/report.md`)
