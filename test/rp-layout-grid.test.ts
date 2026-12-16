import { expect, test } from 'bun:test'
import { arrangement, layoutOrder, moveBlock } from '../src/lib/layout-state'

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
  expect(state.sizes).toEqual({ a: {span:2,height:0}, b:{span:4,height:100} })
  expect(state.pins).toEqual([])
  expect(layoutOrder(arrangement(null),['a','b'])).toEqual(['a','b'])
})
