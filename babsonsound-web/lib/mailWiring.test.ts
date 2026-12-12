import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { TEMPLATE_BY_KEY } from './mailTemplateDefs.ts'
import { renderTemplate, sampleValues } from './mailTemplates.ts'

const root = new URL('../', import.meta.url).pathname
const src = (p: string) => readFileSync(join(root, p), 'utf8')
function walk(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(join(root, dir))) {
    const p = `${dir}/${f}`
    if (f === 'node_modules' || f === '.next') continue
    if (statSync(join(root, p)).isDirectory()) walk(p, out); else if (/\.tsx?$/.test(f) && !/\.test\./.test(f)) out.push(p)
  }
  return out
}
const code = [...walk('app'), ...walk('lib'), ...walk('components')]

test('only the mailer and the launch email talk to Resend, and the launch email reserves a slot from the send guard first', () => {
  const talkers = code.filter(f => src(f).includes('api.resend.com'))
  assert.deepEqual(talkers.sort(), ['lib/server/launchEmail.ts', 'lib/server/mailer.ts'])
  assert.match(src('lib/server/launchEmail.ts'), /reserveMail\(db, 'C'\)/)
})

test('every template key a call site uses exists', () => {
  const used = new Set<string>()
  for (const f of code) for (const m of src(f).matchAll(/sendTemplate\(\s*'(\w+)'/g)) used.add(m[1])
  assert.ok(used.size >= 10)
  for (const k of used) assert.ok(TEMPLATE_BY_KEY.has(k), k)
  assert.match(src('lib/server/strikes.ts'), /strike1[^]*strike2[^]*strike3[^]*studioBan/)
  assert.match(src('lib/server/strikes.ts'), /sendTemplate\(key/)
})

test('every email renders as an inline-styled table with no style block, class or script (safe to paste into Belong)', () => {
  for (const def of TEMPLATE_BY_KEY.values()) {
    const { html, subject, text } = renderTemplate(def, sampleValues(def))
    assert.match(html, /^<table /, def.key)
    assert.ok(!/<style|class=|<script|<link/i.test(html), def.key)
    assert.ok(subject.length > 0 && text.length > 0, def.key)
  }
})

test('the guard collections are closed to clients and the queue drains in the morning cron', () => {
  const rules = src('firestore.rules')
  for (const c of ['mailCounters', 'mailQueue', 'mailTemplates']) assert.match(rules, new RegExp(`match /${c}/\\{id\\}\\s+\\{ allow read, write: if false; \\}`))
  assert.match(src('app/api/cron/birthdays/route.ts'), /drainMailQueue\(\)/)
})

test('the email Settings API is Admin only', () => {
  const r = src('app/api/admin/email/route.ts')
  assert.equal((r.match(/requireAdmin\(req\)/g) ?? []).length, 2)
})
