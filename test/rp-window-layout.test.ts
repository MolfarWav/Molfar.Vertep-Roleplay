import { describe, expect, it } from 'bun:test'
import { adjustWindow, fitWindow } from '../src/lib/window-layout'

describe('custom window layout', () => {
  const start = { x: 120, y: 80, w: 900, h: 620 }
  it('keeps the entire window accessible after a display change', () => {
    expect(fitWindow(start, 800, 540)).toEqual({ x: 8, y: 8, w: 784, h: 524 })
    expect(adjustWindow(start, 'move', -500, 800, 1200, 800)).toEqual({ ...start, x: 8, y: 172 })
  })
  it('anchors the opposite edges and enforces a minimum size', () => {
    expect(adjustWindow(start, 'nw', 800, 900, 1200, 800)).toEqual({ x: 460, y: 380, w: 560, h: 320 })
    expect(adjustWindow(start, 'se', 800, 900, 1200, 800)).toEqual({ ...start, w: 1072, h: 712 })
  })
})
