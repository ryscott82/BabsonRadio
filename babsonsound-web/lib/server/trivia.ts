import 'server-only'
import { randomBytes } from 'node:crypto'
import { FieldValue, Timestamp, type Firestore } from 'firebase-admin/firestore'
import { localParts } from '../autoschedule'
import { CYCLE_MS, OPEN_MS, bankIndex, checkHostQuestion, points, shortName, show, timing, weekKey, type HostQ, type Shown, type Timing, type TriviaPublic, type TriviaQ } from '../trivia'
import bank from '../triviaBank.json'
import { loadConfig } from './autoschedule'
import { getNowPlaying } from './nowplaying'
import { findBad, loadBlocked } from './wordFilter'

// Trivia. Collections (all read and written by the server only):
//   trivia/{slot}                       { n, c0..c3, exp }   how many picked each option in that round (slot = which 20 minutes)
//   trivia/{slot}/answers/{uid}         { choice, at, pts, exp }   one answer per person per round
//   triviaScores/{monday}/users/{uid}   { name, pts, correct, played }   this week's scores
//   triviaHost/{id}                     a question a host wrote for their show (see lib/trivia.ts: HostQ), plus showKey (lowercase show title)
// A Firestore TTL policy on `exp` clears the per-round documents (see firestore.indexes.json).

const BANK = bank as TriviaQ[]
const MAX_HOST_QS = 40

async function tzOf(db: Firestore): Promise<string> {
  return (await loadConfig(db).catch(() => null))?.timezone ?? 'America/New_York'
}

/** Where we are in the cycle right now. */
export async function roundTiming(db: Firestore, now = Date.now()): Promise<Timing> {
  const startAt = Math.floor(now / CYCLE_MS) * CYCLE_MS
  return timing(now, localParts(startAt, await tzOf(db)).minutes)
}

// ── Host questions ──
const showKey = (t: string) => t.trim().toLowerCase()
const hostCache = new Map<string, { at: number; v: HostQ[] }>()

async function hostQuestionsFor(db: Firestore, title: string, now: number): Promise<HostQ[]> {
  const key = showKey(title)
  if (!key) return []
  const hit = hostCache.get(key)
  if (hit && now - hit.at < 60_000) return hit.v
  const snap = await db.collection('triviaHost').where('showKey', '==', key).limit(MAX_HOST_QS).get()
  const v = snap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<HostQ, 'id'>) })).sort((a, b) => a.createdAt - b.createdAt)
  if (hostCache.size > 200) hostCache.clear()
  hostCache.set(key, { at: now, v })
  return v
}

/** A host adds a question for their show. The first answer is the right one. */
export async function addHostQuestion(db: Firestore, uid: string, input: { q?: unknown; a?: unknown; showTitle?: unknown }, now = Date.now()): Promise<{ id: string }> {
  const c = checkHostQuestion(input)
  if (!c.ok) throw new Error(c.error)
  if (!c.showTitle) throw new Error('Say which show this question is for.')
  const blocked = await loadBlocked(db).catch(() => [])
  if ([c.q, ...c.a, c.showTitle].some(t => findBad(t, blocked))) throw new Error('Please reword that: it has a word that is not allowed on the air.')
  const mine = await db.collection('triviaHost').where('hostUid', '==', uid).limit(MAX_HOST_QS + 1).get()
  if (mine.size >= MAX_HOST_QS) throw new Error(`You can keep up to ${MAX_HOST_QS} questions. Delete some old ones first.`)
  const user = await db.collection('users').doc(uid).get()
  const id = randomBytes(8).toString('hex')
  await db.collection('triviaHost').doc(id).set({
    hostUid: uid, hostName: shortName(user.get('firstName'), user.get('lastName')), showTitle: c.showTitle, showKey: showKey(c.showTitle), q: c.q, a: c.a, createdAt: now,
  })
  hostCache.delete(showKey(c.showTitle))
  return { id }
}

export async function myHostQuestions(db: Firestore, uid: string): Promise<HostQ[]> {
  const snap = await db.collection('triviaHost').where('hostUid', '==', uid).limit(MAX_HOST_QS + 1).get()
  return snap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<HostQ, 'id'>) })).sort((a, b) => b.createdAt - a.createdAt)
}

export async function deleteHostQuestion(db: Firestore, uid: string, id: string): Promise<void> {
  const ref = db.collection('triviaHost').doc(id)
  const d = await ref.get()
  if (!d.exists || d.get('hostUid') !== uid) throw new Error('That question was not found.')
  await ref.delete()
  hostCache.delete(String(d.get('showKey') ?? ''))
}

// ── The current question ──
const shown = new Map<number, Shown>()

async function questionFor(db: Firestore, slot: number, now: number): Promise<Shown> {
  const hit = shown.get(slot)
  if (hit) return hit
  // While a show is on air that has its own questions, every second round is one of the host's.
  let s: Shown | null = null
  if (slot % 2 === 0) {
    const np = await getNowPlaying().catch(() => null)
    const mine = np?.isLive || np?.isShow ? await hostQuestionsFor(db, np.showTitle || np.blockTitle || '', now).catch(() => []) : []
    if (mine.length) {
      const h = mine[Math.floor(slot / 2) % mine.length]
      s = show(h, slot, { kind: 'host', cat: 'host', note: null, by: h.hostName, show: h.showTitle })
    }
  }
  if (!s) {
    const q = BANK[bankIndex(BANK.length, slot)]
    s = show(q, slot, { kind: 'bank', cat: q.cat, note: q.note ?? null, by: null, show: null })
  }
  if (shown.size > 50) shown.clear()
  shown.set(slot, s)
  return s
}

const countsCache = new Map<number, { at: number; v: number[] }>()
async function countsFor(db: Firestore, slot: number, now: number): Promise<number[]> {
  const hit = countsCache.get(slot)
  if (hit && now - hit.at < 5_000) return hit.v
  const d = await db.collection('trivia').doc(String(slot)).get()
  const v = [0, 1, 2, 3].map(i => Number(d.get(`c${i}`) ?? 0) || 0)
  if (countsCache.size > 20) countsCache.clear()
  countsCache.set(slot, { at: now, v })
  return v
}

/** The round that is on now, in the shape the board and phones fetch. null when no trivia is running (before 10 a.m., or between rounds). */
export async function currentTrivia(db: Firestore, now = Date.now()): Promise<TriviaPublic | null> {
  const t = await roundTiming(db, now)
  if (t.phase === 'rest') return null
  const s = await questionFor(db, t.slot, now)
  const out: TriviaPublic = { slot: t.slot, phase: t.phase, startAt: t.startAt, closesAt: t.closesAt, revealEnds: t.revealEnds, now, q: s.q, options: s.options, cat: s.cat, by: s.by, show: s.show }
  if (t.phase === 'reveal') { out.correct = s.correct; out.counts = await countsFor(db, t.slot, now); out.note = s.note }
  return out
}

/** Lock in a person's answer. One answer per round; only while the round is open. Nothing about right or wrong is returned until the reveal. */
export async function answer(db: Firestore, uid: string, slot: number, choice: number, now = Date.now()): Promise<{ locked: true }> {
  if (!Number.isInteger(choice) || choice < 0 || choice > 3) throw new Error('Pick one of the four answers.')
  const t = await roundTiming(db, now)
  if (t.phase !== 'open' || t.slot !== slot) throw new Error('That question is closed.')
  const s = await questionFor(db, t.slot, now)
  const correct = choice === s.correct
  const pts = points(correct, now - t.startAt)
  const user = await db.collection('users').doc(uid).get()
  const name = user.get('invisible') === true ? 'A listener' : shortName(user.get('firstName'), user.get('lastName'))
  const tz = await tzOf(db)
  const lp = localParts(now, tz)
  const week = weekKey(lp.y, lp.m, lp.d)
  const round = db.collection('trivia').doc(String(slot))
  const mine = round.collection('answers').doc(uid)
  const score = db.collection('triviaScores').doc(week).collection('users').doc(uid)
  const exp = Timestamp.fromMillis(now + 3 * 86_400_000)
  await db.runTransaction(async tx => {
    if ((await tx.get(mine)).exists) throw new Error('You already answered this one.')
    tx.set(mine, { choice, at: now, pts, exp })
    tx.set(round, { n: FieldValue.increment(1), [`c${choice}`]: FieldValue.increment(1), exp }, { merge: true })
    tx.set(score, { name, pts: FieldValue.increment(pts), correct: FieldValue.increment(correct ? 1 : 0), played: FieldValue.increment(1), week }, { merge: true })
  })
  leaders = null
  return { locked: true }
}

/** What this person picked in this round (so a reloaded phone still knows). */
export async function myAnswer(db: Firestore, uid: string, slot: number): Promise<number | null> {
  const d = await db.collection('trivia').doc(String(slot)).collection('answers').doc(uid).get()
  return d.exists ? Number(d.get('choice')) : null
}

// ── Leaderboard ──
export interface Leader { name: string; pts: number; correct: number; played: number }
let leaders: { at: number; week: string; v: Leader[] } | null = null

/** This week's top players. Read at most every 30 s per server instance. */
export async function leaderboard(db: Firestore, now = Date.now(), limit = 10): Promise<Leader[]> {
  const lp = localParts(now, await tzOf(db))
  const week = weekKey(lp.y, lp.m, lp.d)
  if (leaders && leaders.week === week && now - leaders.at < 30_000) return leaders.v.slice(0, limit)
  const snap = await db.collection('triviaScores').doc(week).collection('users').orderBy('pts', 'desc').limit(10).get()
  const v = snap.docs.map(d => ({ name: String(d.get('name') ?? 'A listener'), pts: Number(d.get('pts') ?? 0), correct: Number(d.get('correct') ?? 0), played: Number(d.get('played') ?? 0) }))
  leaders = { at: now, week, v }
  return v.slice(0, limit)
}

export const OPEN_SECONDS = OPEN_MS / 1000
