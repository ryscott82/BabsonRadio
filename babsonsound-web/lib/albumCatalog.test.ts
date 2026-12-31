import { test } from 'node:test'
import assert from 'node:assert/strict'
import { catalogFromFiles, mergeCatalog } from './albumCatalog.ts'

test('distinct albums from the media files, junk left out', () => {
  const got = catalogFromFiles([
    { artist: 'Daft Punk', album: 'Discovery', year: '2001' }, { artist: 'daft punk', album: 'Discovery ' },
    { artist: 'Adele', album: '' }, { artist: 'X', album: 'Unknown' }, { artist: '', album: 'Y' }, null, { artist: 'ABBA', album: 'Gold' },
  ])
  assert.deepEqual(got, [{ artist: 'ABBA', album: 'Gold', year: '' }, { artist: 'Daft Punk', album: 'Discovery', year: '2001' }])
})
test('credits albums win and nothing repeats', () => {
  const m = mergeCatalog([{ artist: 'A', album: 'B', year: '1' }], [{ artist: 'a', album: 'b', year: '' }, { artist: 'C', album: 'D', year: '' }])
  assert.deepEqual(m.map(x => x.album), ['B', 'D'])
})
