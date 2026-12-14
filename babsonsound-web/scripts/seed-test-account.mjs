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
    studioTrained: true, radioTrained: true, notifyNewEpisode: [], notifyGoesLive: [], joinedAt: Timestamp.now(),
  })
  console.log(`  ${level.padEnd(8)} ${mail}`)
}
console.log(`Password for all of them: ${password}`)
