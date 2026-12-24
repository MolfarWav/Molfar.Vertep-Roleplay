// The small marks under a reply: what code rolled for it, when the chat shows them (World DM sheet). A tap on a mark of the dice says why.
import { useMemo } from 'react'
import { DiceFive, EyeSlash, Globe, Heart, Sparkle, UsersThree, type Icon } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { rollFacts, rollLine } from '@/components/world/roll-text'
import { useT } from '@/hooks/use-t'
import type { MsgKey } from '@/lib/i18n'
import { useApp } from '@/lib/store'
import { cn } from '@/lib/utils'
import { postDicePick, useDiceLive, type WorldDiceRoll } from '@/lib/world'
import type { Message } from '@/lib/types'

/** The rolls that shaped the reply at `index` (swipe `swipe`): where each was made says which reply it belongs to. */
export function rollsFor(rolls: WorldDiceRoll[], messageId: string, index: number, swipe: number, before: string[] = []): WorldDiceRoll[] {
  const mine = rolls.filter((r) => {
    if (r.n === undefined || !r.inserted) return false
    // a return of the cast is found by the message it followed (`last`): the reply right after it, or after the one message of the player between (the player's line may be saved after the request was built, so the count `n` can be one short)
    if (r.kind === 'cast' && (r.op === 'send' || r.op === 'next')) return swipe === 0 && before.slice(0, 2).includes((r.last ?? '').split('#')[0] ?? '')
    // a sent reply: the roll was made when the chat had as many messages as its index, or one fewer when the player's line was saved
    // after the request was built (both orders happen in real chats; then `last` is the message before the player's line)
    if (r.op === 'send' || r.op === 'next') return swipe === 0 && (r.n === index || (r.n === index - 1 && !!before[1] && (r.last ?? '').split('#')[0] === before[1]))
    if (r.op === 'swipe') return r.n === index + 1 && (r.last ?? '').startsWith(`${messageId}#`) && r.lastSwipes === swipe
    if (r.op === 'continue') return r.n === index + 1 && r.last === `${messageId}#${swipe}`
    return false
  })
  // the newest of each kind: a retried reply rolled again
  const pick = (kind: WorldDiceRoll['kind']) => mine.filter((r) => r.kind === kind).sort((a, b) => b.at - a.at)[0]
  return [pick('event'), pick(undefined), pick('life'), pick('pace'), pick('cast'), pick('secret')].filter((r): r is WorldDiceRoll => !!r)
}

/** Each kind of roll has its own icon: the player's action, a step toward closeness, the world by itself. */
export function rollIcon(kind: WorldDiceRoll['kind']): { Mark: Icon; ink: string } {
  if (kind === 'event') return { Mark: Sparkle, ink: 'text-primary' }
  if (kind === 'secret') return { Mark: EyeSlash, ink: 'text-primary' }
  if (kind === 'cast') return { Mark: UsersThree, ink: 'text-primary' }
  if (kind === 'life') return { Mark: Globe, ink: 'text-sky-600 dark:text-sky-400' }
  if (kind === 'pace') return { Mark: Heart, ink: 'text-pink-600 dark:text-pink-400' }
  return { Mark: DiceFive, ink: 'text-amber-600 dark:text-amber-400' }
}

/** A roll of the dice: the line opens the facts behind it, and on the newest reply a way to write it without the check. */
function RollMark({ chatId, messageId, roll }: { chatId: string; messageId: string; roll: WorldDiceRoll }) {
  const t = useT()
  const regenerate = useApp((s) => s.regenerate)
  const busy = useApp((s) => s.streaming !== null)
  const newest = useApp((s) => [...(s.chats.find((c) => c.id === chatId)?.messages ?? [])].reverse().find((m) => m.role === 'assistant' && !m.picture)?.id === messageId)
  const { Mark, ink } = rollIcon(roll.kind)
  const again = async () => {
    await postDicePick(chatId, { pick: 'none' }, true)
    regenerate(chatId, messageId)
  }
  return (
    <Popover>
      <PopoverTrigger className="flex min-h-6 items-center gap-1.5 self-start rounded text-left text-xs text-muted-foreground underline-offset-2 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring max-md:min-h-9" data-testid={`roll-${roll.kind ?? 'action'}`}>
        <Mark className={cn('size-3.5 shrink-0', ink)} aria-hidden="true" />
        <span>{rollLine(t, roll)}</span>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 max-w-[calc(100vw-1rem)] gap-2">
        <p className="flex items-center gap-1.5 text-body font-semibold"><Mark className={cn('size-4 shrink-0', ink)} aria-hidden="true" />{t(`world.dice.head.${roll.kind ?? 'action'}` as MsgKey)}</p>
        <ul className="flex flex-col gap-1 text-caption text-muted-foreground">
          {rollFacts(t, roll).map((f) => <li key={f}>{f}</li>)}
        </ul>
        {newest && roll.kind !== 'life' && (
          <Button variant="outline" size="sm" className="self-start max-md:min-h-10" disabled={busy} onClick={() => void again()} data-testid="roll-again-none">
            {t('world.dice.without')}
          </Button>
        )}
      </PopoverContent>
    </Popover>
  )
}

export function DiceNote({ chatId, message, index, before = [] }: { chatId: string; message: Message; index: number; /** the ids of the messages just before this one, nearest first */ before?: string[] }) {
  const t = useT()
  const live = useDiceLive((s) => s.chats[chatId])
  const mine = useMemo(
    () => (live && (live.show || live.lifeShow || live.castShow || live.secretShow || live.leadShow) && message.role !== 'user'
      ? rollsFor(live.rolls, message.id, index, message.activeSwipe, before).filter((r) => (r.kind === 'cast' ? live.castShow : r.kind === 'secret' ? live.secretShow : r.kind === 'event' ? live.leadShow : r.kind === 'life' ? live.lifeShow : live.show))
      : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [live, message.id, message.role, message.activeSwipe, index, before.join('|')],
  )
  if (!mine.length) return null
  return (
    <div className="flex flex-col gap-0.5 px-4 py-1" data-testid="dice-note">
      {mine.map((r) => {
        if (r.kind === undefined || r.kind === 'life' || r.kind === 'pace') return <RollMark key={r.at + (r.kind ?? '')} chatId={chatId} messageId={message.id} roll={r} />
        const { Mark, ink } = rollIcon(r.kind)
        return (
          <p key={r.at + r.kind} className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Mark className={cn('size-3.5 shrink-0', ink)} aria-hidden="true" />
            <span>{rollLine(t, r)}</span>
          </p>
        )
      })}
    </div>
  )
}
