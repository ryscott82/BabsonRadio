import 'server-only'
import type { Firestore } from 'firebase-admin/firestore'
import { HttpError } from './http'
import { normalizeWords } from '../wordFilterAccess'
import { blocks, builtInCounts, censor, findAll, findBad, cleanProblem, type Config, type Hit, type Level, type Tier } from '../wordFilterCore'
export * from '../wordFilterCore'

let cache: { at: number; custom: string[]; level: Level } | null = null

export async function loadConfig(db: Firestore): Promise<Config> {
  if (cache && Date.now() - cache.at < 60_000) return cache
  const d = await db.collection('config').doc('blockedWords').get()
  const custom = Array.isArray(d.get('words')) ? (d.get('words') as unknown[]).map(w => String(w).trim().toLowerCase()).filter(Boolean) : []
  const level: Level = d.get('level') === 'crude' ? 'crude' : 'explicit'
  cache = { at: Date.now(), custom, level }
  return cache
}

/** Staff's own extra words (the built-in lists are not in here). */
export const loadBlocked = async (db: Firestore) => (await loadConfig(db)).custom

export async function saveBlocked(db: Firestore, input: unknown, uid: string, level?: unknown): Promise<Config> {
  const custom = normalizeWords(input)
  const lv: Level = level === 'crude' ? 'crude' : level === 'explicit' ? 'explicit' : (await loadConfig(db)).level
  await db.collection('config').doc('blockedWords').set({ words: custom, level: lv, updatedBy: uid, updatedAt: new Date() })
  cache = null
  return { custom, level: lv }
}

/**
 * An E-board (Director) save: only the strictness (TV-MA or TV-PG). Adding or removing words is Admin only, so a request that carries words is
 * refused with a 403 and nothing is written. The saved words are kept exactly as they are.
 */
export async function setBlockedLevel(db: Firestore, input: unknown, uid: string, level?: unknown): Promise<Config> {
  if (input !== undefined) throw new HttpError(403, 'Only admins can add or remove blocked words.', 'BR-PERM-002')
  if (level !== 'crude' && level !== 'explicit') throw new HttpError(400, 'Pick TV-MA or TV-PG.', 'BR-REQ-001')
  const ref = db.collection('config').doc('blockedWords')
  const r = await db.runTransaction(async tx => {
    const d = await tx.get(ref)
    const words = Array.isArray(d.get('words')) ? (d.get('words') as unknown[]).map(w => String(w).trim().toLowerCase()).filter(Boolean) : []
    tx.set(ref, { words, level, updatedBy: uid, updatedAt: new Date() })
    return { custom: words, level: level as Level }
  })
  cache = null
  return r
}

/** Throws a friendly error if the text has a word blocked at the current setting. Never repeats the word back. */
export async function assertClean(db: Firestore, ...texts: string[]): Promise<void> {
  const bad = cleanProblem(texts, await loadConfig(db))
  if (bad) throw new HttpError(bad.status, bad.message, bad.code)
}

/** Same check as assertClean, for names: throws a name-specific error (BR-ACC-025). Empty names pass (callers decide if one is required). */
export async function assertCleanName(db: Firestore, ...names: string[]): Promise<void> {
  const { custom, level } = await loadConfig(db)
  for (const n of names) {
    if (n && findAll(n, custom).some(h => blocks(h, level))) throw new HttpError(400, 'Pick a different name.', 'BR-ACC-025')
  }
}

/** The text if it passes the filter, otherwise the fallback. For names that came from outside our own forms (a token's name, an Apple profile). */
export async function cleanOr(db: Firestore, text: string, fallback = ''): Promise<string> {
  if (!text) return text
  const { custom, level } = await loadConfig(db)
  return findAll(text, custom).some(h => blocks(h, level)) ? fallback : text
}

