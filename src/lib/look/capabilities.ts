// What "Change with Molfar" can change from where it was opened (#630), with the values in force. This list is the
// whole of what a model is told besides the request: ids, numbers and colours. It is made from the settings and from
// what is on the screen; it has no field a text of the user's (a chat, a card, a name, their CSS) could travel in.
import type { Arrangement } from '@/lib/layout-state'
import { layoutOrder } from '@/lib/layout-state'
import type { AppSettings, ThemePreset } from '@/lib/types'
import { LK_BASES, LK_VIEWS, lkCaps } from './pack.js'
import type { ChatLook, LookCaps, LookScope } from './ops'
import { colorsInForce } from './palette'

export interface LookContext {
  settings: Pick<AppSettings, 'activeThemeId' | 'quoteColor' | 'italicsColor' | 'fontScale' | 'lineSpacing' | 'paragraphSpacing' | 'proseFont'>
  theme: ThemePreset
  /** the open chat's own look and the blocks it has on the screen; absent = no chat here */
  chat?: { look: ChatLook | null; blocks: string[] }
  /** the layout in reach: its id, its arrangement and its blocks; absent = none here */
  layout?: { view: string; state: Arrangement; ids: string[] }
}

/** The places a change can be kept in from here, in the order they are offered. */
export function scopesOf(c: LookContext): LookScope[] {
  return [
    ...(c.chat ? ['chat' as const] : []),
    ...(c.layout && Object.hasOwn(LK_VIEWS, c.layout.view) && c.layout.ids.length ? ['layout' as const] : []),
    'newTheme',
  ]
}

export function capsOf(c: LookContext, scope: LookScope): LookCaps | null {
  const others = scopesOf(c)
  if (!others.includes(scope)) return null
  const colors = colorsInForce(c.theme.colors, c.settings)
  const { fontScale, lineSpacing, paragraphSpacing, proseFont } = c.settings
  if (scope === 'chat') {
    const look = c.chat!.look
    return lkCaps({
      scope, others, colors: { ...colors, ...look?.colors }, sizes: { fontScale, lineSpacing, paragraphSpacing, ...look?.sizes }, font: look?.font ?? proseFont,
      blocks: c.chat!.blocks.map((id) => ({ id, hidden: look?.hidden?.includes(id) ?? false })),
    })
  }
  if (scope === 'layout') {
    const { view, state, ids } = c.layout!
    return lkCaps({ scope, view, others, blocks: layoutOrder(state, ids).map((id) => ({ id, hidden: state.hidden?.includes(id) ?? false, folded: state.folded.includes(id) })) })
  }
  return lkCaps({ scope, others, colors, base: Object.hasOwn(LK_BASES, c.theme.id) ? c.theme.id : '' })
}
