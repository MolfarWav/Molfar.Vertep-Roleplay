// The World DM reads the card before it plays: while the player looks at the greeting, one call names the kind of story. Not for a chat
// that was only opened in passing, and again when another greeting is chosen. After the first reply triggerWorldUpdate does it instead.
import { useEffect, useRef } from 'react'
import type { Chat } from '@/lib/types'
import { readStory, useWorldLive } from '@/lib/world'
import { LANG_ENGLISH } from '@/lib/world-start'

/** How long a greeting stays open before it is read: longer than a look through cards, shorter than a first message takes to write. */
export const STORY_READ_MS = 15_000

/** The greeting to read, as "id#swipe"; null when the player has spoken, or there is no greeting. */
export function greetingKey(chat: Pick<Chat, 'messages' | 'firstIndex'> | null | undefined): string | null {
  const first = chat?.messages[0]
  if (!chat || !first || chat.firstIndex || first.role !== 'assistant' || chat.messages.some((m) => m.role === 'user')) return null
  return `${first.id}#${first.activeSwipe}`
}

export function useStoryRead(chat: Chat | null | undefined, lang: string) {
  const id = chat?.id ?? ''
  const key = greetingKey(chat)
  const wanted = useWorldLive((s) => { const fit = s.views[id]?.fit; return !!fit?.on && !!fit.canRead })
  const asked = useRef(new Set<string>())
  useEffect(() => {
    if (!id || !key || !wanted || asked.current.has(`${id}|${key}`)) return
    let timer = 0
    const arm = () => {
      timer = window.setTimeout(() => {
        // a tab in the background is not being read
        if (document.hidden) return arm()
        asked.current.add(`${id}|${key}`)
        void readStory(id, LANG_ENGLISH[lang])
      }, STORY_READ_MS)
    }
    arm()
    return () => window.clearTimeout(timer)
  }, [id, key, wanted, lang])
}
