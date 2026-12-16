import { expect, test } from 'bun:test'
import { arrangement, dragFree, layoutOrder, moveBlock, placeRow } from '../src/lib/layout-state'

test('pins stay first and conditional fields survive moving visible blocks', () => {
  const state = arrangement({ order: ['a','a','b','absent','c'], pins: ['b'], folded: ['a'] })
  const ids = ['a','b','c','new']
  expect(layoutOrder(state,ids)).toEqual(['b','a','c','new'])
  expect(moveBlock(state,ids,'a','b')).toBe(state)
  const changed = moveBlock(state,ids,'a','c')
  expect(layoutOrder(changed,ids)).toEqual(['b','c','a','new'])
  expect(changed.order).toContain('absent')
  expect(changed.folded).toEqual(['a'])
})
test('older scene widths and auto height survive migration, invalid data is ignored', () => {
  const state = arrangement({ sizes: { a: {span: 2, height: 0}, b: {span: 12, height: 12}, c: null }, pins: [23] })
  expect(state.sizes).toEqual({ a: {span:2,height:0}, b:{span:12,height:40} })
  expect(state.pins).toEqual([])
  expect(layoutOrder(arrangement(null),['a','b'])).toEqual(['a','b'])
})

test('a button of a free row stays where it is dropped, the others move only out of its way', () => {
  const boxes = [{ id: 'a', left: 56, width: 20 }, { id: 'b', left: 80, width: 20 }]
  // to the far left: the space after it is what keeps it there
  expect(placeRow(boxes, 'a', -500, 100, 4)).toEqual({ order: ['a', 'b'], space: { a: 56 } })
  // past its neighbour, which does not move
  expect(placeRow(boxes, 'b', -80, 100, 4)).toEqual({ order: ['b', 'a'], space: { b: 32, a: 24 } })
  // onto its neighbour: the one in the way gives way, nothing overlaps
  expect(placeRow(boxes, 'b', -30, 100, 4)).toEqual({ order: ['b', 'a'], space: { a: 6 } })
})
test('a block can be pulled wider by its left side', () => {
  expect(dragFree({ x: 0.5, y: 0, w: 0.5, h: 200 }, 'w', -100, 0, 400)).toEqual({ x: 0.25, y: 0, w: 0.75, h: 200 })
})
