// Screenshots of every page at desktop (1440), tablet (820) and mobile (390), signed out, signed in as an admin, and in dark mode for the main pages.
// Needs the emulated site running:  terminal 1 `npm run emulators`, terminal 2 `npm run dev:emulated`. Then:  node scripts/screenshots.mjs
// It makes its own throwaway admin in the EMULATOR only (refuses anything but localhost). Output: ./design-shots/<page>/<width>-<mode>.png and report.md
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs'
let chromium
try { ({ chromium } = await import('playwright')) } catch { console.error('Install Playwright first: npm i --no-save playwright && npx playwright install chromium'); process.exit(2) }

const BASE = process.env.BASE_URL || 'http://localhost:3000'
if (!/^https?:\/\/(localhost|127\.0\.0\.1)/.test(BASE)) { console.error('Local site only.'); process.exit(1) }
const OUT = process.env.OUT || 'design-shots'
const FORCE = process.argv.includes('--force') // without it, pictures already saved are skipped, so a rerun carries on where the last run stopped
const AUTH = 'http://127.0.0.1:9099', FS = 'http://127.0.0.1:8080', PROJECT = 'demo-babsonradio'
const WIDTHS = { desktop: [1440, 900], tablet: [820, 1180], mobile: [390, 844] }
const PUBLIC = ['/', '/library', '/events', '/about', '/auth', '/privacy', '/terms', '/support', '/words', '/members', '/trivia', '/submit', '/shows', '/unsubscribe']
const SIGNED_IN = ['/profile', '/training', '/studioaccess', '/host', '/host/trivia', '/slots', '/browse', '/delete-account', '/booth', '/booth/door', '/support/errors']
const STAFF = ['/eboard', '/eboard/brand', '/eboard/resources', '/eboard/shows', '/eboard/events', '/eboard/music', '/eboard/people', '/eboard/posters', '/eboard/instagram', '/eboard/notes', '/eboard/quiet-hours', '/eboard/developer', '/arts', '/arts/people', '/arts/bans', '/arts/notes', '/arts/quiet-hours', '/arts/staff', '/arts/studio-form']
const ADMIN = ['/admin', '/admin/autoschedule', '/admin/birthdays', '/admin/blocked-words', '/admin/booth', '/admin/club-events', '/admin/controls', '/admin/docs', '/admin/easter-eggs', '/admin/email', '/admin/expert', '/admin/feedback', '/admin/insights', '/admin/launch-email', '/admin/library', '/admin/listening', '/admin/listening-limits', '/admin/media', '/admin/music-library', '/admin/music-library/activity', '/admin/music-library/review', '/admin/network', '/admin/notifications', '/admin/notify', '/admin/phone-changes', '/admin/phone-lookup', '/admin/playlog', '/admin/poster-maker', '/admin/quiz', '/admin/recording-deletions', '/admin/requests', '/admin/schedule', '/admin/server-load', '/admin/setlists', '/admin/settings', '/admin/show-updates', '/admin/site-text', '/admin/slots', '/admin/stats', '/admin/strikes', '/admin/studio-form', '/admin/studio-list', '/admin/tests', '/admin/training', '/admin/usage', '/admin/users']
const DARK = ['/', '/library', '/events', '/about', '/profile', '/eboard', '/admin', '/admin/poster-maker']

// A throwaway admin in the emulator.
const email = 'shots-admin@babson.edu', password = 'TestPassword21!'
let r = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }) })
let j = await r.json()
if (!j.localId) { r = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }) }); j = await r.json() }
if (!j.localId) { console.error('Could not make the test admin. Is `npm run emulators` running?', j); process.exit(1) }
await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:update?key=fake`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: j.idToken, emailVerified: true }) }) // may be ignored by the emulator
await fetch(`${FS}/v1/projects/${PROJECT}/databases/(default)/documents/users/${j.localId}?updateMask.fieldPaths=level`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' }, body: JSON.stringify({ fields: { level: { stringValue: 'admin' } } }) })

const browser = await chromium.launch()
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
async function shoot(ctx, path, width, mode) {
  if (!FORCE && existsSync(`${OUT}/${slug(path)}/${width}-${mode}.png`)) { skipped++; return }
  const [w, h] = WIDTHS[width], page = await ctx.newPage()
  await page.setViewportSize({ width: w, height: h })
  await page.goto(BASE + path, { waitUntil: 'load', timeout: 30000 }).catch(() => {}) // not networkidle: the dev server never goes quiet
  await page.waitForTimeout(2500)
  // Close the one-time birth date popup so it does not cover the page (onboarding, shown to new accounts).
  const skip = page.getByRole('button', { name: /not now|skip|later|no thanks/i }).first()
  if (await skip.count()) await skip.click({ timeout: 2000 }).catch(() => {})
  const info = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth, h1: document.querySelectorAll('h1').length, errorText: /something went wrong|application error|404|could not load/i.test(document.body.innerText.slice(0, 600)) }))
  const dir = `${OUT}/${slug(path)}`; mkdirSync(dir, { recursive: true })
  await page.screenshot({ path: `${dir}/${width}-${mode}.png`, fullPage: true }).catch(e => report.push(`- ${path} ${width} ${mode}: screenshot failed (${e.message.slice(0, 60)})`))
  const flags = []
  if (info.overflow > 1) flags.push(`sideways overflow ${info.overflow}px`)
  if (info.errorText) flags.push('error or not found text near the top')
  if (flags.length) report.push(`- ${path} ${width} ${mode}: ${flags.join(', ')}`)
  await page.close()
}

// keep the flags from earlier runs (lines that start with '- ' in report.md) unless the pictures are being retaken
if (!FORCE && existsSync(`${OUT}/report.md`)) for (const l of readFileSync(`${OUT}/report.md`, 'utf8').split('\n')) if (l.startsWith('- ') && !l.includes('Could not sign in')) report.push(l)
const out = ['# Screenshot run', '', `Site: ${BASE}`, '', '## Flags (overflow or error text)']
for (const mode of ['light', 'dark']) {
  const ctxOut = await browser.newContext({ colorScheme: mode })
  let signedIn = null
  const ctxIn = await browser.newContext({ colorScheme: mode })
  for (const width of Object.keys(WIDTHS)) {
    const pub = mode === 'dark' ? PUBLIC.filter(p => DARK.includes(p)) : PUBLIC
    const rest = [...SIGNED_IN, ...STAFF, ...ADMIN].filter(p => mode === 'light' || DARK.includes(p))
    for (const p of pub) { await shoot(ctxOut, p, width, mode).catch(e => report.push(`- ${p} ${width} ${mode}: ${e.message.slice(0, 80)}`)); console.log(mode, width, p) }
    if (signedIn === null) { signedIn = await signIn(ctxIn); if (!signedIn) report.push('- Could not sign in: signed-in, E-board and admin pages were skipped for ' + mode) }
    if (signedIn) for (const p of rest) { await shoot(ctxIn, p, width, mode).catch(e => report.push(`- ${p} ${width} ${mode}: ${e.message.slice(0, 80)}`)); console.log(mode, width, p) }
    writeFileSync(`${OUT}/report.md`, out.concat(report.length ? report : ['None so far.']).join('\n') + '\n') // saved as it goes
  }
  await ctxOut.close(); await ctxIn.close()
}
out.push(...(report.length ? report : ['None found.']))
writeFileSync(`${OUT}/report.md`, out.join('\n') + '\n')
await browser.close()
console.log(`${skipped} pictures were already there and skipped (use --force to retake them).`)
console.log(`Done. Pictures are in ${OUT}/ and the flag list is ${OUT}/report.md`)
