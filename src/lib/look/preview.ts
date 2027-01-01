// What "Change with Molfar" shows before anything is kept (#630), and what the screen offers it to change. Memory only:
// the renderers (theme-applier, chat view, layout grid) read the preview over the stored value, and closing the window
// empties it. Nothing here is written to a file, the browser's storage or the engine.
import { useEffect } from 'react'
import { create } from 'zustand'
import type { Arrangement } from '@/lib/layout-state'
import type { Chat } from '@/lib/types'
import type { ThemeDraft } from './apply'
import type { ChatLook } from './ops'

interface LookPreview {
  chat: { id: string; look: ChatLook | null } | null
  layout: { view: string; state: Arrangement } | null
  theme: ThemeDraft | null
}
const NOTHING: LookPreview = { chat: null, layout: null, theme: null }
export const useLookPreview = create<LookPreview>(() => NOTHING)

/** One preview at a time: a new one takes the place of the last. */
export const showPreview = (p: Partial<LookPreview>) => useLookPreview.setState({ ...NOTHING, ...p })
export const clearPreview = () => useLookPreview.setState(NOTHING)

/** A chat's own look as it is to be drawn now. */
export function useChatLook(chat: Pick<Chat, 'id' | 'look'> | undefined): ChatLook | null {
  const p = useLookPreview((s) => (s.chat && s.chat.id === chat?.id ? s.chat : null))
  return p ? p.look : chat?.look ?? null
}

/** Is this block put away in this chat (previewed or stored)? */
export function useHiddenHere(chat: Pick<Chat, 'id' | 'look'> | undefined, block: string): boolean {
  const seen = useLookPreview((s) => (s.chat && s.chat.id === chat?.id ? s.chat.look?.hidden?.includes(block) ?? false : null))
  return seen ?? chat?.look?.hidden?.includes(block) ?? false
}

// ---------- what is on the screen ----------

interface LookPlaces {
  /** the blocks of each layout on the screen, hidden ones included */
  layouts: Record<string, { id: string; label: string }[]>
  /** the chat blocks this chat has now, hidden or not (a count: two places may draw one) */
  blocks: Record<string, number>
}
export const useLookPlaces = create<LookPlaces>(() => ({ layouts: {}, blocks: {} }))

/** A layout says which blocks it has, for as long as it is on the screen. */
export function useNoteLayout(view: string, items: { id: string; label: string }[], known: boolean) {
  const key = known ? JSON.stringify(items.map((i) => [i.id, i.label])) : ''
  useEffect(() => {
    if (!key) return
    const list = (JSON.parse(key) as [string, string][]).map(([id, label]) => ({ id, label }))
    useLookPlaces.setState((s) => ({ layouts: { ...s.layouts, [view]: list } }))
    return () => useLookPlaces.setState((s) => {
      const { [view]: mine, ...layouts } = s.layouts
      return mine === list ? { layouts } : s
    })
  }, [view, key])
}

/** A part of the chat says it is there: only such parts can be put away. */
export function useNoteBlocks(ids: string[]) {
  const key = ids.join('|')
  useEffect(() => {
    const list = key ? key.split('|') : []
    if (!list.length) return
    const count = (by: number) => useLookPlaces.setState((s) => {
      const blocks = { ...s.blocks }
      for (const id of list) blocks[id] = Math.max(0, (blocks[id] ?? 0) + by)
      return { blocks }
    })
    count(1)
    return () => count(-1)
  }, [key])
}

/** The same for a component that has early returns. */
export function NoteBlocks({ ids }: { ids: string[] }) {
  useNoteBlocks(ids)
  return null
}
