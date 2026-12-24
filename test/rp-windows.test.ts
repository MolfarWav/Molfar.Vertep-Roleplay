import { describe, expect, it } from 'bun:test'
import { keepSections, lowerSection, raiseSection, removeSection, type SectionPath } from '../src/lib/section-path'
import { movesAway } from '../src/lib/leave-guard'
import { ladderRect, snapRect } from '../src/lib/window-layout'

const open: SectionPath = { drawer: 'world', drawerParents: ['characters', 'lorebooks'] }

describe('desktop windows', () => {
  it('brings an open section to the front and keeps the others', () => {
    expect(raiseSection(open, 'characters')).toEqual({ drawer: 'characters', drawerParents: ['lorebooks', 'world'] })
  })
  it('sends a minimised one to the back and closes any one of them', () => {
    expect(lowerSection(open, 'world')).toEqual({ drawer: 'lorebooks', drawerParents: ['world', 'characters'] })
    expect(removeSection(open, 'lorebooks')).toEqual({ drawer: 'world', drawerParents: ['characters'] })
  })
  it('keeps only the pinned windows when the page behind changes', () => {
    expect(keepSections(open, ['lorebooks'])).toEqual({ drawer: 'lorebooks', drawerParents: [] })
    expect(keepSections(open, [])).toEqual({ drawer: null, drawerParents: [] })
  })
  it('does not ask about unsaved changes when windows are only restacked, and does when the editor closes', () => {
    const state = { view: 'home', ...open }
    expect(movesAway(state, { ...raiseSection(open, 'characters') })).toBe(false)
    expect(movesAway(state, { ...raiseSection(open, 'presets') })).toBe(false)
    expect(movesAway(state, { ...removeSection(open, 'characters') })).toBe(true)
  })
  it('gives a window half the screen at its sides only', () => {
    expect(snapRect(2, 1200, 800)).toEqual({ x: 8, y: 8, w: 588, h: 784 })
    expect(snapRect(1199, 1200, 800)).toEqual({ x: 604, y: 8, w: 588, h: 784 })
    expect(snapRect(600, 1200, 800)).toBeNull()
  })
})

describe('the ladder of windows nobody moved', () => {
  it('shows the whole title bar of every window and keeps them on the screen', () => {
    for (const [w, h] of [[1600, 900], [1100, 640]] as const) for (const n of [1, 2, 3, 5]) {
      const all = Array.from({ length: n }, (_, i) => ladderRect(i, n, w, h, 206))
      all.forEach((r, i) => {
        if (i) expect(r.y - all[i - 1]!.y).toBe(52)
        expect(r.x).toBeGreaterThanOrEqual(206)
        expect(r.x + r.w).toBeLessThanOrEqual(w)
        expect(r.y).toBeGreaterThanOrEqual(8)
        expect(r.y + r.h).toBeLessThanOrEqual(h)
      })
    }
  })
  it('keeps five steps however many windows are open', () => {
    expect(ladderRect(0, 7, 1600, 900)).toEqual(ladderRect(2, 7, 1600, 900))
    expect(ladderRect(6, 7, 1600, 900)).toEqual(ladderRect(4, 5, 1600, 900))
  })
})

describe('windows beside the rail', () => {
  it('never covers the rail: maximised, halves and dragging stay right of it', async () => {
    const { fitWindow, fullRect, snapRect, adjustWindow } = await import('../src/lib/window-layout')
    expect(fullRect(1600, 900, 200)).toEqual({ x: 208, y: 8, w: 1384, h: 884 })
    expect(snapRect(150, 1600, 900, 200)).toEqual({ x: 208, y: 8, w: 688, h: 884 })
    expect(snapRect(1599, 1600, 900, 200)).toEqual({ x: 904, y: 8, w: 688, h: 884 })
    expect(fitWindow({ x: 0, y: 8, w: 600, h: 400 }, 1600, 900, 200).x).toBe(208)
    expect(adjustWindow({ x: 400, y: 100, w: 700, h: 500 }, 'w', -900, 0, 1600, 900, 200).x).toBe(208)
  })
})

describe('free blocks and dragged popups', () => {
  it('moves and resizes a free block inside its area', async () => {
    const { arrangement, dragFree, toFront } = await import('../src/lib/layout-state')
    const start = { x: 0.5, y: 100, w: 0.25, h: 200 }
    expect(dragFree(start, '', 500, -500, 1000)).toEqual({ x: 0.75, y: 0, w: 0.25, h: 200 })
    expect(dragFree(start, 'se', 1000, 40, 1000)).toEqual({ x: 0.5, y: 100, w: 0.5, h: 240 })
    expect(dragFree(start, 'e', -1000, 40, 1000)).toEqual({ x: 0.5, y: 100, w: 0.15, h: 200 })
    expect(arrangement({ rects: { a: { x: 9, y: -5, w: 9, h: 1 }, b: { x: 'no' } } }).rects).toEqual({ a: { x: 0, y: 0, w: 1, h: 60 } })
    expect(toFront({ ...arrangement(null), front: ['a', 'b'] }, 'a').front).toEqual(['b', 'a'])
  })
  it('keeps a dragged popup reachable and resizes from the pulled side', async () => {
    const { dragBox } = await import('../src/lib/popup-drag')
    const start = { x: 100, y: 100, w: 600, h: 400 }
    expect(dragBox(start, '', -5000, 5000, 1200, 800)).toEqual({ x: -520, y: 748, w: 600, h: 400 })
    expect(dragBox(start, 'se', 50, -500, 1200, 800)).toEqual({ x: 100, y: 100, w: 650, h: 200 })
    expect(dragBox(start, 'nw', 500, 50, 1200, 800)).toEqual({ x: 380, y: 150, w: 320, h: 350 })
  })
})
