import test from 'node:test'
import assert from 'node:assert/strict'
import { isProtectedPlaylist } from './protectedPlaylists.ts'

test('the always-on backup playlist is protected, others are not', () => {
  assert.equal(isProtectedPlaylist('Backup (always on)'), true)
  assert.equal(isProtectedPlaylist('  backup (Always On) '), true)
  assert.equal(isProtectedPlaylist('Jazz House For Studying'), false)
  assert.equal(isProtectedPlaylist('Christmas'), false)
})
