import test from 'node:test'
import assert from 'node:assert/strict'
import { cleanLibrary, inLibrary, parseWish, parseWishes, searchSongs } from './studioSongs.ts'

const lib = cleanLibrary([{ a: 'Don Toliver', t: 'Octane', al: 'Octane' }, { a: 'Charli xcx', t: 'Von dutch (Remastered)' }, { a: 'Beyoncé', t: 'Halo' }, { a: '', t: '' }, { a: 'Beyoncé', t: 'halo' }])

test('cleaning drops empties and repeats', () => { assert.equal(lib.length, 3) })
test('a request line can be Artist - Song, Song by Artist or one name', () => {
  assert.deepEqual(parseWish('Beyoncé - Halo'), { artist: 'Beyoncé', title: 'Halo', text: 'Beyoncé - Halo' })
  assert.equal(parseWish('Halo by Beyoncé')?.artist, 'Beyoncé')
  assert.equal(parseWish('Halo')?.artist, '')
  assert.equal(parseWish(' '), null)
})
test('pasted text splits by line, drops repeats and caps the count', () => {
  assert.equal(parseWishes('Halo\nhalo\nOctane - Don Toliver').length, 2)
  assert.equal(parseWishes(Array.from({ length: 40 }, (_, i) => 'Song ' + i).join('\n'), 25).length, 25)
})
test('already on the booth PC ignores accents, case and (Remastered) tags', () => {
  assert.ok(inLibrary(lib, { artist: 'beyonce', title: 'HALO' }))
  assert.ok(inLibrary(lib, { artist: '', title: 'Von dutch' }))
  assert.ok(!inLibrary(lib, { artist: 'Adele', title: 'Halo' }))
})
test('search needs every word and puts title matches first', () => {
  assert.equal(searchSongs(lib, 'toliver oct').length, 1)
  assert.equal(searchSongs(lib, 'zzz').length, 0)
  assert.equal(searchSongs(lib, 'hal')[0].t, 'Halo')
})
