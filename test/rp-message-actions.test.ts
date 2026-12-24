import { describe, expect, test } from 'bun:test'
import {
  messageActions,
  type MessageActionCtx,
} from '../src/lib/message-actions'
import { actionsEn, actionsUk } from '../src/lib/message-action-labels'
import { DICTIONARIES } from '../src/lib/i18n'

function baseCtx(overrides: Partial<MessageActionCtx> = {}): MessageActionCtx {
  return {
    isUser: false,
    index: 1,
    count: 3,
    hidden: false,
    bookmarked: false,
    translated: false,
    translating: false,
    speaking: false,
    ...overrides,
  }
}

function itemIds(groupId: string, ctx: MessageActionCtx) {
  const group = messageActions(ctx).find((g) => g.id === groupId)
  return group?.items.map((i) => i.id) ?? []
}

function findItem(ctx: MessageActionCtx, id: string) {
  for (const group of messageActions(ctx)) {
    const item = group.items.find((i) => i.id === id)
    if (item) return item
  }
  return undefined
}

describe('messageActions', () => {
  test('group order is message, story, tech, delete', () => {
    const groups = messageActions(baseCtx())
    expect(groups.map((g) => g.id)).toEqual(['message', 'story', 'tech', 'delete'])
  })

  test('the story group offers Save as a scene (#118)', () => {
    expect(itemIds('story', baseCtx())).toContain('scene')
  })

  test('empty groups are dropped', () => {
    const groups = messageActions(baseCtx())
    expect(groups.every((g) => g.items.length > 0)).toBe(true)
  })

  test('first message has no moveUp or summarize', () => {
    const ctx = baseCtx({ index: 0, count: 3 })
    expect(itemIds('story', ctx)).not.toContain('moveUp')
    expect(itemIds('story', ctx)).not.toContain('summarize')
  })

  test('last message has no moveDown or deleteBelow', () => {
    const ctx = baseCtx({ index: 2, count: 3 })
    expect(itemIds('story', ctx)).not.toContain('moveDown')
    expect(itemIds('delete', ctx)).not.toContain('deleteBelow')
  })


  test('cutoff row without compactions hides summary actions', () => {
    const ctx = baseCtx({ isCutoff: true, compactions: 0 })
    expect(itemIds('story', ctx)).not.toContain('undoSummary')
    expect(itemIds('story', ctx)).not.toContain('summarize')
  })

  test('index zero has no summarize', () => {
    const ctx = baseCtx({ index: 0, count: 3, isCutoff: false })
    expect(itemIds('story', ctx)).not.toContain('summarize')
  })

  test('toggled labels flip correctly', () => {
    expect(findItem(baseCtx({ hidden: true }), 'hide')?.labelKey).toBe(
      'msg.act.unhide',
    )
    expect(findItem(baseCtx({ bookmarked: true }), 'bookmark')?.labelKey).toBe(
      'msg.act.unbookmark',
    )
    expect(findItem(baseCtx({ translated: true }), 'translate')?.labelKey).toBe(
      'msg.act.untranslate',
    )
    const translating = findItem(baseCtx({ translating: true }), 'translate')
    expect(translating?.labelKey).toBe('msg.act.translating')
    expect(translating?.disabled).toBe(true)
    expect(findItem(baseCtx({ speaking: true }), 'speak')?.labelKey).toBe(
      'msg.act.stopSpeak',
    )
  })

  test('Copy is not repeated in the menu, which sits beside the Copy button', () => {
    expect(findItem(baseCtx(), 'copy')).toBeUndefined()
  })

  test('the technical actions have their own group', () => {
    expect(itemIds('tech', baseCtx())).toEqual(['genData', 'peek'])
  })

  test('Delete this is the last action', () => {
    expect(itemIds('delete', baseCtx())).toEqual(['deleteBelow', 'delete'])
    expect(itemIds('delete', baseCtx({ index: 2 }))).toEqual(['delete'])
  })

  test('only two actions carry a second line', () => {
    const hinted = messageActions(baseCtx()).flatMap((g) => g.items).filter((i) => i.hint).map((i) => i.id)
    expect(hinted).toEqual(['fork', 'scene'])
  })

  test('delete items are danger', () => {
    const ctx = baseCtx()
    const deleteGroup = messageActions(ctx).find((g) => g.id === 'delete')
    expect(deleteGroup?.items.every((i) => i.danger === true)).toBe(true)
  })

  test('composer and message action hints have English and Ukrainian labels', () => {
    expect(Object.keys(actionsUk).sort()).toEqual(Object.keys(actionsEn).sort())
    for (const key of Object.keys(actionsEn)) {
      expect(DICTIONARIES.en[key as keyof typeof DICTIONARIES.en], key).toBe(actionsEn[key as keyof typeof actionsEn])
      expect(DICTIONARIES.uk[key as keyof typeof DICTIONARIES.uk], key).toBe(actionsUk[key as keyof typeof actionsUk])
    }
    const ids = messageActions(baseCtx()).flatMap((group) => group.items.map((item) => item.id))
    for (const id of ids) expect(actionsEn[`actions.message.${id}` as keyof typeof actionsEn]).toBeTruthy()
  })
})
