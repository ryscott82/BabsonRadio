// Puts a throwaway test account into the Firebase EMULATOR so you can try sign-in and the new-user flow.
// It refuses to run unless the emulator addresses are set, so it can never write to the real project. The emulator keeps
// everything in memory: stop it and the account is gone.
//
//   terminal 1:  npm run emulators
//   terminal 2:  npm run seed:test
//   terminal 3:  npm run dev:emulated      then sign in at http://localhost:3000/auth
//
// Sign in with test@babsonradio.com / TestPassword21!. To try the brand-new-user flow, sign up with any other email instead.
//
// One account per role, so every view can be checked (all with the password TestPassword21!):
//   test-admin@babson.edu      Admin (Developer settings, everything)
//   test-eboard@babson.edu     E-board (stored level director)
//   test-arts@babson.edu       BabsonARTS
//   test-student@babson.edu    a trained student (studio and radio badges)
// They use babson.edu because the server only honors staff levels on a school email. These exist only in the emulator.
import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore, Timestamp } from 'firebase-admin/firestore'
import { readFileSync } from 'node:fs'

if (!process.env.FIREBASE_AUTH_EMULATOR_HOST || !/^(127\.0\.0\.1|localhost)/.test(process.env.FIREBASE_AUTH_EMULATOR_HOST)) {
  console.error('Not running: the Firebase emulator is not set up here. Use npm run seed:test while npm run emulators is running.')
  process.exit(1)
}
initializeApp({ projectId: 'demo-babsonradio' })
const email = 'test@babsonradio.com', password = 'TestPassword21!'
const auth = getAuth()
try { await auth.deleteUser((await auth.getUserByEmail(email)).uid) } catch { /* not there yet */ }
await auth.createUser({ email, password, emailVerified: true })
console.log(`Test account ready in the emulator: ${email}`)

const db = getFirestore()
const TERMS = readFileSync(new URL('../lib/terms.ts', import.meta.url), 'utf8').match(/TERMS_VERSION\s*=\s*'([^']+)'/)?.[1] ?? '' // already accepted, so the Terms box doesn't block testing
const ROLES = [
  ['test-admin@babson.edu', 'Ada', 'admin'],
  ['test-eboard@babson.edu', 'Eli', 'director'],
  ['test-arts@babson.edu', 'Ari', 'arts'],
  ['test-student@babson.edu', 'Sam', 'student'],
]
for (const [mail, name, level] of ROLES) {
  try { await auth.deleteUser((await auth.getUserByEmail(mail)).uid) } catch { /* not there yet */ }
  const u = await auth.createUser({ email: mail, password, displayName: name, emailVerified: true })
  await db.collection('users').doc(u.uid).set({
    firstName: name, displayName: name, email: mail, level, accountType: 'babson',
    studioTrained: true, radioTrained: true, notifyNewEpisode: [], notifyGoesLive: [], joinedAt: Timestamp.now(), termsVersion: TERMS, termsAcceptedAt: Timestamp.now(),
  })
  console.log(`  ${level.padEnd(8)} ${mail}`)
}
console.log(`Password for all of them: ${password}`)

// Fake shows and episodes for the Library, the show pages and the player. Audio episodes play a test tone from /api/test-audio
// (the site serves it only while it runs on the emulators). Sam (test-student) hosts "Late Night Lo-Fi", so "Your shows" has something in it.
const sam = (await auth.getUserByEmail('test-student@babson.edu')).uid
const SHOWS = [
  { slug: 'late-night-lo-fi', name: 'Late Night Lo-Fi', category: 'Music', hosts: ['Sam'], hostUids: [sam], featured: true,
    description: 'Slow beats and soft keys to close out the day.', eps: ['Rainy window', 'Library basement', 'Snow day', 'Finals week'] },
  { slug: 'the-babson-beat', name: 'The Babson Beat', category: 'News', hosts: ['Maya', 'Leo'], featured: true,
    description: 'Campus news in twenty minutes: what happened, what is next, who to talk to.', eps: ['Week one recap', 'Budget vote', 'Club fair'] },
  { slug: 'founders-hour', name: 'Founders Hour', category: 'Interview', hosts: ['Priya'], featured: false,
    description: 'Student founders talk about their first customers and worst mistakes.', eps: ['Selling socks on campus', 'From class project to company'] },
  { slug: 'hot-takes', name: 'Hot Takes', category: 'Talk', hosts: ['Jordan', 'Chris'], featured: false,
    description: 'Two friends, one mic each, strong opinions about everything.', eps: ['Dining hall rankings', 'Best study spot'] },
  { slug: 'deep-dive-pod', name: 'Deep Dive', category: 'Podcast', hosts: ['Noor'], featured: false,
    description: 'One topic per episode, explained from scratch.', eps: ['How radio actually works', 'Why vinyl came back', 'The loudness war'] },
]
const DAY = 86_400_000
let n = 0
for (const s of SHOWS) {
  await db.collection('shows').doc(s.slug).set({
    name: s.name, slug: s.slug, category: s.category, description: s.description, longDescription: '', isActive: true,
    isFeatured: s.featured, hostNames: s.hosts, artworkURL: '', totalEpisodes: s.eps.length,
  })
  for (const [i, title] of s.eps.entries()) {
    n++
    await db.collection('episodes').doc(`test-${s.slug}-${i + 1}`).set({
      title, showName: s.name, showSlug: s.slug, showId: s.slug, category: s.category, description: `${s.name}, episode ${i + 1}: ${title.toLowerCase()}.`,
      youtubeID: '', thumbnailURL: '', duration: 900 + ((n * 437) % 2700), isNew: i === s.eps.length - 1, visibility: n % 3 === 0 ? 'private' : 'public',
      hostUids: s.hostUids ?? [], contributors: s.hosts, source: 'recording', audioPath: `test/${s.slug}-${i + 1}.mp3`, azMediaId: 0, azUniqueId: `test-${n}`,
      publishedAt: Timestamp.fromMillis(Date.now() - (n * 3 + i) * DAY),
    })
  }
}
console.log(`${SHOWS.length} fake shows and ${n} episodes added (every third one is students only).`)
