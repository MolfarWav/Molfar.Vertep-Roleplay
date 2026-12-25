import { expect, it } from 'bun:test'
import file from '../data/settings.json'
import { NEW_INSTALL } from '../src/lib/seed'

// "Reset look and settings" gives what a new install has, so the two must not drift apart.
it('a reset and a new install show the same things under a message', () => {
  const { translation: _t, tts: _s, ...look } = file.ui
  expect({ ...NEW_INSTALL }).toEqual(look)
})
