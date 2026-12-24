import type { MsgKey } from '@/lib/i18n'

export type MessageActionId =
  | 'translate'
  | 'speak'
  | 'bookmark'
  | 'fork'
  | 'genData'
  | 'peek'
  | 'scene'
  | 'hide'
  | 'moveUp'
  | 'moveDown'
  | 'delete'
  | 'deleteBelow'

export type MessageActionGroupId = 'message' | 'story' | 'tech' | 'delete'

export interface MessageActionCtx {
  isUser: boolean
  index: number
  count: number
  hidden: boolean
  bookmarked: boolean
  translated: boolean
  translating: boolean
  speaking: boolean
}

export interface MessageActionItem {
  id: MessageActionId
  labelKey: MsgKey
  danger?: boolean
  disabled?: boolean
  /** one of the few whose name does not say enough: the menu shows a second line */
  hint?: boolean
}

export interface MessageActionGroup {
  id: MessageActionGroupId
  labelKey: MsgKey
  items: MessageActionItem[]
}

export function messageActions(ctx: MessageActionCtx): MessageActionGroup[] {
  // copying is not here: every message that has a menu shows Copy beside it
  const message: MessageActionGroup = {
    id: 'message',
    labelKey: 'msg.grp.message',
    items: [
      ctx.translating
        ? { id: 'translate', labelKey: 'msg.act.translating', disabled: true }
        : ctx.translated
          ? { id: 'translate', labelKey: 'msg.act.untranslate' }
          : { id: 'translate', labelKey: 'msg.act.translate' },
      ctx.speaking
        ? { id: 'speak', labelKey: 'msg.act.stopSpeak' }
        : { id: 'speak', labelKey: 'msg.act.speak' },
    ],
  }

  const storyItems: MessageActionItem[] = [
    { id: 'fork', labelKey: 'msg.act.fork', hint: true },
    ctx.bookmarked
      ? { id: 'bookmark', labelKey: 'msg.act.unbookmark' }
      : { id: 'bookmark', labelKey: 'msg.act.bookmark' },
    { id: 'scene', labelKey: 'msg.act.scene', hint: true },
    ctx.hidden
      ? { id: 'hide', labelKey: 'msg.act.unhide' }
      : { id: 'hide', labelKey: 'msg.act.hide' },
  ]

  if (ctx.index > 0) {
    storyItems.push({ id: 'moveUp', labelKey: 'msg.act.moveUp' })
  }
  if (ctx.index < ctx.count - 1) {
    storyItems.push({ id: 'moveDown', labelKey: 'msg.act.moveDown' })
  }

  const story: MessageActionGroup = {
    id: 'story',
    labelKey: 'msg.grp.story',
    items: storyItems,
  }

  const tech: MessageActionGroup = {
    id: 'tech',
    labelKey: 'msg.grp.tech',
    items: [
      { id: 'genData', labelKey: 'msg.act.genData' },
      { id: 'peek', labelKey: 'msg.act.peek' },
    ],
  }

  // "Delete this" comes last: it is the one that stays under the thumb
  const deleteItems: MessageActionItem[] = []
  if (ctx.index < ctx.count - 1) {
    deleteItems.push({
      id: 'deleteBelow',
      labelKey: 'msg.act.deleteBelow',
      danger: true,
    })
  }
  deleteItems.push({ id: 'delete', labelKey: 'msg.act.delete', danger: true })

  const deleteGroup: MessageActionGroup = {
    id: 'delete',
    labelKey: 'msg.grp.delete',
    items: deleteItems,
  }

  return [message, story, tech, deleteGroup]
}
