import test from 'node:test'
import assert from 'node:assert/strict'
import { shortTitle, shortArtist } from './shortTrack.ts'

test('shortTitle drops extras', () => {
  assert.equal(shortTitle('Last Christmas (Single Version)'), 'Last Christmas')
  assert.equal(shortTitle('Respect - 2011 Remaster'), 'Respect')
  assert.equal(shortTitle('Levitating (feat. DaBaby) [Explicit]'), 'Levitating')
  assert.equal(shortTitle('Blinding Lights feat. The Weeknd'), 'Blinding Lights')
  assert.equal(shortTitle('(Remastered)'), '(Remastered)')
})
test('shortArtist keeps the main artist', () => {
  assert.equal(shortArtist('Dua Lipa feat. DaBaby'), 'Dua Lipa')
  assert.equal(shortArtist('Simon & Garfunkel'), 'Simon & Garfunkel')
  assert.equal(shortArtist('Tyler, The Creator'), 'Tyler, The Creator')
})
