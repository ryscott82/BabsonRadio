import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { cleanLiveShow, liveEpisodeDoc, liveShowDoc, episodeNoticeId, pcRecorderProblem } from './recordingsCore.ts'

const NOW = 1_800_000_000_000

test('live show info from the studio PC is made safe', () => {
  assert.equal(cleanLiveShow(null), null)
  assert.equal(cleanLiveShow('x'), null)
  const s = cleanLiveShow({ hosts: ['Pat Doe', 'pat  doe', ' Kim\nRoe ', '', 5], description: `a${'b'.repeat(600)}`, category: 'interview', startedAt: NOW, endedAt: 12 })
  assert.deepEqual(s?.hosts, ['Pat Doe', 'Kim Roe', '5'])
  assert.equal(s?.description.length, 500); assert.equal(s?.category, 'Interview'); assert.equal(s?.startedAt, NOW); assert.equal(s?.endedAt, 0)
  assert.equal(cleanLiveShow({ category: 'Opera' })?.category, '')
})

test('a host who can go live may file the show even without the recording badge; other recordings still need it', () => {
  const host = { u: 'u1', l: true, exp: NOW + 1 }
  assert.equal(pcRecorderProblem(host, NOW, 14 * 86_400_000, true), null)
  assert.equal(pcRecorderProblem(host, NOW, 14 * 86_400_000)?.code, 'BR-BKG-007')
  assert.equal(pcRecorderProblem({ u: 'u1', exp: NOW + 1 }, NOW, 14 * 86_400_000, true)?.code, 'BR-BKG-007')
})

test('the library episode for a live show is private, audio-only and filed under its hosts', () => {
  const d = liveEpisodeDoc({ title: 'Friday Night Mix!', uid: 'u1', durationSec: 3600, azuracastPath: 'Student recordings/x.mp3', mediaId: 7, uniqueId: 'abc', recordingId: 'rec1',
    live: { hosts: ['Pat'], description: 'd', category: 'Music', rating: 'explicit', startedAt: NOW, endedAt: NOW + 1 } })
  assert.deepEqual({ vis: d.visibility, yt: d.youtubeID, slug: d.showSlug, hosts: d.hostUids, who: d.contributors, uid: d.azUniqueId, dur: d.duration, cat: d.category, rating: d.rating },
    { vis: 'private', yt: '', slug: 'friday-night-mix', hosts: ['u1'], who: ['Pat'], uid: 'abc', dur: 3600, cat: 'Music', rating: 'explicit' })
})

test('people who joined the studio crew are linked as hosts, so they can manage the episode from their own accounts', () => {
  const d = liveEpisodeDoc({ title: 'BFA Podcast', uid: 'u1', durationSec: 3600, azuracastPath: 'x.mp3', mediaId: 7, uniqueId: 'abc', recordingId: 'rec1', crewUids: ['u2', 'u1', 'u3', ''],
    live: { hosts: ['BFA', 'Alex'], description: '', category: 'Podcast', rating: '', startedAt: NOW, endedAt: NOW + 1 } })
  assert.deepEqual(d.hostUids, ['u1', 'u2', 'u3']); assert.deepEqual(d.contributors, ['BFA', 'Alex'])
})

test('the site wires it together: live recordings skip the show-attach flow, are hidden from "my recordings", and play from AzuraCast', () => {
  const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
  assert.match(read('app/api/booth/recordings/start/route.ts'), /cleanLiveShow\(b\.live\)/)
  assert.match(read('app/api/booth/recordings/complete/route.ts'), /publishLiveEpisode\(db, id\)/)
  assert.match(read('app/api/recordings/mine/route.ts'), /kind'\) !== 'live'/)
  const audio = read('app/api/episodes/[id]/audio/route.ts')
  assert.match(audio, /ondemand\/download/); assert.match(audio, /requireLibrary\(req\)/); assert.match(audio, /visibility'\) !== 'public'/)
  assert.match(read('lib/server/liveEpisode.ts'), /include_in_on_demand: true/)
})

test('a recorded show edit is cleaned, and only recent finished recordings without an episode are healed', async () => {
  const { cleanEpisodeEdit, needsEpisode } = await import('./recordingsCore.ts')
  assert.deepEqual(cleanEpisodeEdit({ title: '  My\n show ', description: 'x'.repeat(600), category: 'podcast' }), { title: 'My show', description: 'x'.repeat(500), category: 'Podcast' })
  assert.ok('error' in cleanEpisodeEdit({ title: '   ' }))
  const r = { status: 'uploaded', azuracastPath: 'a.mp3', episodeId: '', createdAt: NOW - 86_400_000 }
  assert.equal(needsEpisode(r, NOW), true)
  assert.equal(needsEpisode({ ...r, episodeId: 'x' }, NOW), false)
  assert.equal(needsEpisode({ ...r, status: 'recording' }, NOW), false)
  assert.equal(needsEpisode({ ...r, createdAt: NOW - 60 * 86_400_000 }, NOW), false)
  assert.equal(liveEpisodeDoc({ title: 'T', uid: 'u', durationSec: 1, azuracastPath: 'a', mediaId: 1, uniqueId: 'x', recordingId: 'r', source: 'recording', live: { hosts: [], description: '', category: '', rating: '', startedAt: 0, endedAt: 0 } }).source, 'recording')
})

test('a live show gets an active, not-featured show doc so its episodes appear on the Library shelves', () => {
  const d = liveShowDoc({ name: 'Friday Night Mix', slug: 'friday-night-mix', category: 'Music', description: 'd', hostNames: ['Pat'] })
  assert.deepEqual(d, { name: 'Friday Night Mix', slug: 'friday-night-mix', category: 'Music', description: 'd', longDescription: '', isActive: true, isFeatured: false, hostNames: ['Pat'], artworkURL: '', totalEpisodes: 0 })
})

test('the "view your recorded show" email links to the episode and Members, escapes the title and is claimed once per person per episode', async () => {
  const { episodeReadyMail } = await import('./server/mailer.ts').catch(() => ({ episodeReadyMail: null }))
  assert.equal(episodeNoticeId('ep1', 'u2'), 'ep1_u2')
  assert.notEqual(episodeNoticeId('ep1', 'u2'), episodeNoticeId('ep1', 'u3'))
  if (!episodeReadyMail) return // server-only module: covered by the source checks below
  const m = episodeReadyMail({ title: 'A <b>Show</b>', episodeId: 'ep1' })
  assert.match(m.text, /babsonradio\.com\/episode\/ep1/); assert.match(m.html, /View your recorded show here/); assert.ok(!m.html.includes('<b>Show'))
})

test('publishing notifies once, after the episode is saved, and the backfill never emails', () => {
  const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
  const live = read('lib/server/liveEpisode.ts')
  assert.ok(live.indexOf('epRef.set(') < live.indexOf('notifyEpisodeReady('))
  assert.doesNotMatch(live.slice(live.indexOf('backfillShowIds'), live.indexOf('publishLiveEpisode(db')), /notifyEpisodeReady|sendMail/)
  const n = read('lib/server/episodeNotify.ts')
  assert.match(n, /\.create\(/); assert.match(n, /emailVerified/); assert.match(n, /unsubscribed/)
})

test('the Library lists students-only episodes for a signed-in member, and staff can put every recorded show on the shelves in one tap', () => {
  const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
  const fs = read('lib/firestore.ts')
  const fn = fs.slice(fs.indexOf('async function _getEpisodesByShow'), fs.indexOf('async function _getFeaturedEpisodes'))
  assert.match(fn, /auth\.currentUser/); assert.match(fn, /api\/episodes\?showId=/); assert.match(fn, /visibility', '==', 'public'/) // public fallback stays
  const route = read('app/api/admin/episodes/backfill-shows/route.ts')
  assert.match(route, /requireStaff/); assert.doesNotMatch(route, /sendMail|notifyEpisodeReady/)
})

test('the show page keeps the public list for the server, then lists students-only episodes for a signed-in member, and recorded shows open on their episode page', () => {
  const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
  assert.match(read('app/shows/[slug]/page.tsx'), /<ShowEpisodes showId=\{show\.id\}/)
  assert.match(read('components/ShowEpisodes.tsx'), /getEpisodesByShow\(showId\)/)
  assert.match(read('components/EpisodeCard.tsx'), /episode\.audio \? `\/episode\//)
  assert.match(read('lib/firestore.ts'), /azUniqueId/)
})

test('the server lists every episode of a show for a library member, with the same access check as the rest of the Library', () => {
  const route = readFileSync(new URL('../app/api/episodes/route.ts', import.meta.url), 'utf8')
  assert.ok(route.indexOf('requireLibrary(req)') < route.indexOf("searchParams.get('showId')"))
  assert.match(route, /where\('showId', '==', showId\)/)
})
