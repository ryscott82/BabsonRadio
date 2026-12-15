// "rscott1" signs in as rscott1@babson.edu. Olin and Wellesley usernames carry their school (name-olin, name-wellesley), the same way
// sign-up stores them (app/api/auth/signup). Anything with an @ is used as typed. Pure, so apps and tests share the rule.
const SCHOOLS = ['olin', 'wellesley'] as const

/** What to send to Firebase for what the person typed (empty string stays empty). */
export function resolveLoginName(typed: string): string {
  const t = typed.trim().toLowerCase().replace(/\s/g, '')
  if (!t || t.includes('@')) return t
  if (!/^[a-z0-9._%+-]+$/.test(t)) return t // not a plausible username: let the normal "enter a valid email" message show
  for (const s of SCHOOLS) if (t.endsWith(`-${s}`) && t.length > s.length + 1) return `${t.slice(0, -(s.length + 1))}@${s}.edu`
  return `${t}@babson.edu`
}
