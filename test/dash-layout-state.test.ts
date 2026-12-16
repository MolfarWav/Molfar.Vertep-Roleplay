import { describe, expect, it } from 'bun:test'
import { DASH_LAYOUT_KEY, moveDashCard, normalizeDashLayout, readDashLayout, resetDashLayout, resizeDashCard, writeDashLayout } from '../src/components/dashboard/dash-layout-state'

function memoryStorage() {
  const values = new Map<string, string>()
  return { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value) } }
}

describe('dashboard card layout state', () => {
  it('keeps each tab order isolated in local storage', () => {
    const storage = memoryStorage()
    const ids = ['place', 'things']
    const here = moveDashCard(normalizeDashLayout(null, ids), 'things', -1)
    writeDashLayout('here', here, storage)
    writeDashLayout('quests', moveDashCard(normalizeDashLayout(null, ['threads', 'agenda']), 'agenda', -1), storage)
    expect(readDashLayout('here', ids, storage).order).toEqual(['things', 'place'])
    expect(readDashLayout('quests', ['threads', 'agenda'], storage).order).toEqual(['agenda', 'threads'])
    expect(storage.getItem(DASH_LAYOUT_KEY)).toContain('"version":1')
  })

  it('drops stale ids and clamps sizes to supported limits', () => {
    const result = normalizeDashLayout({ order: ['missing', 'attitude'], sizes: { attitude: { span: 9, height: 10 } } }, ['attitude', 'mood'])
    expect(result.order).toEqual(['attitude', 'mood'])
    expect(resizeDashCard(result, 'attitude', { span: 0, height: 900 })).toEqual({ order: ['attitude', 'mood'], sizes: { attitude: { span: 1, height: 560 } } })
  })

  it('resets to the stable card order and safely moves cards', () => {
    const layout = normalizeDashLayout({ order: ['mood', 'attitude'] }, ['attitude', 'mood'])
    expect(moveDashCard(layout, 'attitude', -1).order).toEqual(['attitude', 'mood'])
    expect(resetDashLayout(['attitude', 'mood'])).toEqual({ order: ['attitude', 'mood'], sizes: {} })
  })
})
