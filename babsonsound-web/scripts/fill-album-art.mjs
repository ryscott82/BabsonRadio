#!/usr/bin/env node
// Fill album info for the WHOLE station catalog from your Mac (Ryan, Dec 31), instead of 80 a day from the Vercel cron.
//  1. reads every song in the AzuraCast music library and saves the distinct albums to Firestore ops/albumCatalog
//  2. looks each album up on iTunes (cover, tracks, year, genre) and saves it in albumInfo/{key}, the same place the site uses
// Safe to stop and run again: albums already saved are skipped, and so are ones iTunes didn't know within the last week (--redo-misses asks again).
//
//   cd ~/Developer/BabsonRadio/babsonsound-web
//   npm run albums:fill                 # everything (about 6 seconds an album: iTunes allows ~20 calls a minute)
//   npm run albums:fill -- --limit 20   # a quick test
//   npm run albums:fill -- --catalog-only
//
// Reads FIREBASE_SERVICE_ACCOUNT_JSON and AZURACAST_URL / AZURACAST_API_KEY / AZURACAST_STATION_ID from .env.production.local (then .env.local).
// Prints no keys.
import { readFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { initializeApp, cert } from 'firebase-admin/app'
import { getFirestore, Timestamp } from 'firebase-admin/firestore'
import { catalogFromFiles, mergeCatalog, catalogDoc } from '../lib/albumCatalog.ts'
import { albumKey, parseCreditsFile } from '../lib/albumInfo.ts'
import { fromItunes, itunesPace, ItunesBusy } from '../lib/itunesAlbum.ts'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const flag = n => args.includes(n)
const num = (n, d) => { const i = args.indexOf(n); return i >= 0 ? Number(args[i + 1]) || d : d }
const LIMIT = num('--limit', Infinity), PACE_MS = num('--pace', 3100)

function loadEnv() {
  for (const f of ['.env.production.local', '.env.local']) {
    const p = path.join(root, f)
    if (!existsSync(p)) continue
    for (const line of readFileSync(p, 'utf8').split('\n')) {
      const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line)
      if (!m || process.env[m[1]]) continue
      let v = m[2]
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1)
      process.env[m[1]] = v
    }
  }
}
loadEnv()
for (const k of ['FIREBASE_SERVICE_ACCOUNT_JSON', 'AZURACAST_API_KEY']) if (!process.env[k]) { console.error(`${k} is missing from .env.production.local`); process.exit(1) }
const AZ = (process.env.AZURACAST_URL || 'https://a12.asurahosting.com').replace(/\/+$/, '')
const STATION = process.env.AZURACAST_STATION_ID || 'babson_radio'

initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON)) })
const db = getFirestore()
const sleep = ms => new Promise(r => setTimeout(r, ms))
const docId = key => key.replace(/\//g, ' ').slice(0, 300) || '_' // same as lib/server/albums.ts infoDocId
const WEEK = 7 * 86_400_000

async function libraryFiles() {
  const out = []
  for (let page = 1; page <= 200; page++) {
    const r = await fetch(`${AZ}/api/station/${STATION}/files?page=${page}&per_page=500`, { headers: { 'X-API-Key': process.env.AZURACAST_API_KEY, Accept: 'application/json' } })
    if (!r.ok) throw new Error(`AzuraCast said ${r.status} for the music library`)
    const data = await r.json()
    const rows = Array.isArray(data) ? data : data.rows ?? data.data ?? []
    out.push(...rows)
    if (Array.isArray(data) || rows.length < 500) break
  }
  return out
}

console.log('Reading the music library from AzuraCast…')
const files = await libraryFiles()
const catalog = catalogFromFiles(files)
console.log(`${files.length} songs, ${catalog.length} albums.`)
await db.collection(catalogDoc.collection).doc(catalogDoc.id).set({ albums: catalog, songs: files.length, at: Timestamp.now() })
console.log('Saved the album list (ops/albumCatalog).')
if (flag('--catalog-only')) process.exit(0)

const creditsFile = path.join(root, 'data', 'album-credits.json')
const credits = existsSync(creditsFile) ? [...parseCreditsFile(readFileSync(creditsFile, 'utf8')).values()].map(a => ({ artist: a.artist, album: a.album, year: a.year })) : []
const all = mergeCatalog(credits, catalog)

// What is saved already (only the art field is read).
const done = new Map()
for (let i = 0; i < all.length; i += 100) {
  const refs = all.slice(i, i + 100).map(a => db.collection('albumInfo').doc(docId(albumKey(a.artist, a.album))))
  const docs = await db.getAll(...refs, { fieldMask: ['info.art', 'at'] })
  docs.forEach((d, j) => { if (d.exists) done.set(albumKey(all[i + j].artist, all[i + j].album), { art: d.get('info')?.art ?? '', at: d.get('at')?.toMillis?.() ?? 0 }) })
}
const todo = all.filter(a => {
  const d = done.get(albumKey(a.artist, a.album))
  if (!d) return true
  if (d.art) return false
  return flag('--redo-misses') || Date.now() - d.at > WEEK
}).slice(0, LIMIT)
const had = [...done.values()].filter(d => d.art).length
console.log(`${had} albums already have a cover. Looking up ${todo.length}${todo.length ? ` (about ${Math.ceil(todo.length * PACE_MS * 2 / 60000)} minutes at most)` : ''}…`)

itunesPace.waitMs = PACE_MS
let found = 0, missed = 0, n = 0
for (const a of todo) {
  n++
  let info = null
  for (let tries = 0; ; tries++) {
    try { info = await fromItunes(a.artist, a.album, ''); break }
    catch (e) {
      if (!(e instanceof ItunesBusy) || tries >= 5) { console.log(`  stopping: ${e.message}`); process.exit(2) }
      console.log('  iTunes asked us to slow down; waiting a minute…'); await sleep(60_000)
    }
  }
  await db.collection('albumInfo').doc(docId(albumKey(a.artist, a.album))).set({ info: info ?? null, artist: a.artist, album: a.album, at: Timestamp.now() })
  if (info?.art) found++; else missed++
  if (n % 10 === 0 || n === todo.length) console.log(`  ${n}/${todo.length}: ${found} covers found, ${missed} not on iTunes`)
}
console.log(`Done. ${had + found} of ${all.length} albums now have a cover.`)
process.exit(0)
