import test from 'node:test'
import assert from 'node:assert/strict'
import { albumKey, albumKeyLoose, entryToInfo, findAlbum, itunesToInfo, lengthText, mergeInfo, parseCreditsFile, sameTrack } from './albumInfo.ts'

test('the key matches the credits file rule: lowercase, no accents, letters digits spaces', () => {
  assert.equal(albumKey('Beyoncé', 'Lemonade!'), 'beyonce|lemonade')
  assert.equal(albumKey('Paramore', 'After  Laughter'), 'paramore|after laughter')
  assert.equal(albumKeyLoose('Paramore', 'After Laughter (Deluxe Edition)'), 'paramore|after laughter')
  assert.equal(albumKeyLoose('Lizzo', 'Coconut Oil - EP'), 'lizzo|coconut oil')
})

test('credits file entries are found by key, tolerant of missing parts and bad data', () => {
  const raw = JSON.stringify({ version: 1, albums: [
    { key: 'paramore|after laughter', artist: 'Paramore', album: 'After Laughter', year: '2017', producers: ['Taylor York'], musicians: [{ name: 'Hayley Williams', roles: ['lead vocals'] }, { bad: 1 }], tracks: [{ n: 1, title: 'Hard Times', length: 182 }], spotify: 'javascript:alert(1)' },
    { artist: 'Frank Ocean', album: 'Blonde' }, 7, null,
  ] })
  const m = parseCreditsFile(raw)
  const a = findAlbum(m, 'Paramore', 'After Laughter (Deluxe)')
  assert.ok(a)
  assert.deepEqual(a!.producers, ['Taylor York'])
  assert.equal(a!.musicians.length, 1)
  assert.equal(a!.spotify, '') // only real Apple / Spotify links are kept
  assert.ok(findAlbum(m, 'Frank Ocean', 'Blonde'))
  assert.equal(findAlbum(m, 'Nobody', 'Nothing'), null)
  assert.equal(parseCreditsFile('not json').size, 0)
})

test('iTunes rows become a track list in disc and track order', () => {
  const info = itunesToInfo([
    { wrapperType: 'collection', collectionName: 'Merry Christmas', artistName: 'Mariah Carey', releaseDate: '1994-11-01T08:00:00Z', primaryGenreName: 'Holiday', artworkUrl100: 'https://is1-ssl.mzstatic.com/image/x/100x100bb.jpg', collectionViewUrl: 'https://music.apple.com/us/album/x' },
    { wrapperType: 'track', kind: 'song', trackName: 'Hark!', trackNumber: 2, discNumber: 1, trackTimeMillis: 150000 },
    { wrapperType: 'track', kind: 'song', trackName: 'All I Want for Christmas Is You', trackNumber: 1, discNumber: 1, trackTimeMillis: 241000 },
  ], '', '')
  assert.equal(info!.year, '1994')
  assert.equal(info!.tracks[0].title, 'All I Want for Christmas Is You')
  assert.match(info!.art, /600x600bb/)
  assert.match(info!.spotify, /open\.spotify\.com\/search\//)
})

test('now playing matches the list ignoring extras', () => {
  assert.ok(sameTrack('All I Want for Christmas Is You (Remastered)', 'All I Want For Christmas Is You'))
  assert.ok(!sameTrack('Hark', 'Hard Times'))
  assert.equal(lengthText(241), '4:01')
  assert.equal(lengthText(0), '')
})

test('credits win over iTunes where they have something', () => {
  const base = itunesToInfo([{ wrapperType: 'collection', collectionName: 'A', artistName: 'B' }, { wrapperType: 'track', kind: 'song', trackName: 'T', trackNumber: 1 }], '', '')!
  const cred = { ...base, producers: ['P'], tracks: [] }
  const m = mergeInfo(base, cred)!
  assert.deepEqual(m.producers, ['P'])
  assert.equal(m.tracks.length, 1)
})

test('per-track producers, writers and players are read when the file has them', () => {
  const info = entryToInfo({ artist: 'A', album: 'B', tracks: [{ title: 'One', producers: ['P'], writers: ['W'], musicians: [{ name: 'M', roles: ['bass'] }] }, { title: 'Two' }] })!
  assert.deepEqual(info.tracks[0].producers, ['P'])
  assert.deepEqual(info.tracks[0].writers, ['W'])
  assert.deepEqual(info.tracks[0].credits, [{ name: 'M', roles: ['bass'] }])
  assert.equal(info.tracks[1].producers, undefined)
})
