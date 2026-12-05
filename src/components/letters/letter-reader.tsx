// The letter reader: a letter from a card (#72) opened from the inbox or Home's Waiting block, read whole before
// anything else happens. Opening it marks it read (off the badge, still listed); Reply puts it into the chat's
// message box as a quote, Dismiss deletes it, Stop letters mutes the card. Mounted once in the app shell.

import { ArrowBendUpLeft, BellSlash, Sparkle, Trash } from '@phosphor-icons/react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { AvatarImg } from '@/components/dashboard/dash-common'
import { useRelativeTime, useT } from '@/hooks/use-t'
import { readDraft } from '@/lib/drafts'
import { closeLetterReader, dismissLetters, muteCard, useLetterReader, useLetters } from '@/lib/letters'
import type { Letter } from '@/lib/letters-core'
import { holdQuote, quoteOf } from '@/lib/letter-quote'
import { useInbox } from '@/lib/attention'
import { useApp } from '@/lib/store'
import { uid } from '@/lib/tokens'

/** The chat a letter talks about, when it still exists (idle and news letters carry one). */
function chatOf(letter: Letter) {
  if (!letter.chatId) return null
  return useApp.getState().chats.find((c) => c.id === letter.chatId) ?? null
}

/** Reply: the letter goes into the message box of its chat (or of a new chat with the card) as a quote. The letter is done. */
function reply(letter: Letter) {
  const app = useApp.getState()
  const quote = quoteOf(letter.text)
  void dismissLetters([letter.id])
  closeLetterReader()
  useInbox.getState().setOpen(false)
  const chat = chatOf(letter)
  if (chat) {
    // what the player had typed there stays, under the quote; the composer offers Undo when it changes the box
    const base = readDraft(chat.id)
    useApp.setState((s) => ({ composerDrafts: { ...s.composerDrafts, [chat.id]: { id: uid('fill'), chatId: chat.id, text: base.trim() ? `${quote}${base}` : quote, base, kind: 'letter' } } }))
    app.openChat(chat.id)
  } else {
    holdQuote(letter.characterId, quote)
    void app.startChatAndOpen(letter.characterId)
  }
}

export function LetterReader() {
  const t = useT()
  const when = useRelativeTime()
  const id = useLetterReader((s) => s.id)
  const letter = useLetters((s) => s.letters.find((l) => l.id === id) ?? null)
  const card = useApp((s) => (letter ? s.characters.find((c) => c.id === letter.characterId) : undefined))
  const chatTitle = useApp((s) => (letter?.chatId ? s.chats.find((c) => c.id === letter.chatId)?.title ?? '' : ''))
  const hasChat = useApp((s) => !!letter?.chatId && s.chats.some((c) => c.id === letter.chatId))
  // a letter dismissed elsewhere (another row, the card muted) closes the reader
  const open = !!letter
  if (!letter) return null
  const name = card?.name || '…'
  const news = letter.why === 'meanwhile'
  const why = t(`letters.reader.why.${letter.why}`, { name })
  const gone = !card
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) closeLetterReader() }}>
      <DialogContent
        className="flex flex-col gap-4 sm:max-w-lg max-sm:top-0 max-sm:left-0 max-sm:h-dvh max-sm:max-h-dvh max-sm:w-full max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none max-sm:ring-0 max-sm:pb-[max(1rem,env(safe-area-inset-bottom))]"
        data-testid="letter-reader"
      >
        <DialogHeader className="flex-row items-center gap-3 pr-8 text-left">
          <AvatarImg name={name} url={card?.avatar} className="size-12 shrink-0 rounded-md after:rounded-md" />
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="flex items-center gap-2">
              <span className="shrink-0 rounded-full bg-teal-500/15 px-1.5 text-[10px] font-semibold uppercase leading-4 tracking-wide text-teal-700 dark:text-teal-300">
                {t(news ? 'inbox.kind.news' : 'inbox.kind.letter')}
              </span>
              {letter.at > 0 && <span className="text-xs text-muted-foreground">{when(letter.at)}</span>}
            </span>
            <DialogTitle className="truncate font-heading text-lg">{name}</DialogTitle>
          </div>
        </DialogHeader>
        <DialogDescription className="text-xs text-muted-foreground">
          {why}
          {hasChat && chatTitle ? <> · {t('letters.reader.chat', { title: chatTitle })}</> : null}
        </DialogDescription>
        <div className="min-h-0 flex-1 overflow-y-auto max-sm:flex-1">
          <p
            className="whitespace-pre-line rounded-lg border border-teal-500/25 bg-teal-500/5 px-4 py-3 text-[15px] leading-relaxed text-foreground"
            data-testid="letter-reader-text"
          >
            {letter.text}
          </p>
        </div>
        {gone && <p className="text-xs text-muted-foreground">{t('inbox.cardGone')}</p>}
        <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-2 max-sm:grid max-sm:grid-cols-2">
            <Button
              variant="ghost"
              className="max-sm:h-11"
              onClick={() => { void dismissLetters([letter.id]); closeLetterReader() }}
              data-testid="letter-reader-dismiss"
            >
              <Trash aria-hidden="true" />
              {t('letters.reader.dismiss')}
            </Button>
            {!gone && (
              <Button
                variant="ghost"
                className="max-sm:h-11"
                onClick={() => { void muteCard(letter.characterId, true); closeLetterReader(); toast.info(t('letters.muted', { name })) }}
                title={t('letters.mute', { name })}
              >
                <BellSlash aria-hidden="true" />
                {t('letters.reader.mute')}
              </Button>
            )}
          </div>
          {!gone && (
            <div className="flex gap-2 max-sm:flex-col">
              {letter.why === 'nosoul' && (
                <Button
                  variant="outline"
                  className="max-sm:h-11"
                  onClick={() => {
                    void dismissLetters([letter.id])
                    closeLetterReader()
                    useInbox.getState().setOpen(false)
                    useApp.getState().openCharacterOnTab(letter.characterId, 'soul')
                  }}
                >
                  <Sparkle aria-hidden="true" />
                  {t('letters.reader.soul')}
                </Button>
              )}
              <Button className="max-sm:h-11" onClick={() => reply(letter)} data-testid="letter-reader-reply">
                <ArrowBendUpLeft aria-hidden="true" />
                {t(hasChat ? 'letters.reader.reply' : 'letters.reader.replyNew')}
              </Button>
            </div>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
