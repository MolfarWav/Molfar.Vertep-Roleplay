// The player's word on the next roll: a button by the message box (and a row of the "+" menu) that asks for a check of the action being
// written, with the chances, or for none. The choice shows above the box and goes with the next message (lib/store sendMessage hands it
// to the World DM). There only in a chat whose action check is on.
import { useState } from 'react'
import { DiceFive, Prohibit, X } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import type { ColorAction } from '@/components/ui/color-menu'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useT } from '@/hooks/use-t'
import type { MsgKey } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { DICE_PICK_CHOICES, dicePickKey, setDicePick, useDiceLive, useDicePick, type DicePick, type WorldDiceCheck } from '@/lib/world'

const keyOf = (p: DicePick): MsgKey => `world.pick.${dicePickKey(p)}` as MsgKey

/** What code does by itself in the scene as it stands. */
function hereLine(t: ReturnType<typeof useT>, check: WorldDiceCheck): string {
  const mute = check.here?.mute
  const own = mute === 'ask' ? t('world.pick.here.ask') : mute ? t('world.pick.here.quiet') : t('world.pick.here.auto', { chance: check.chance })
  return check.here?.price ? `${own} ${t('world.pick.here.price', { price: t(`world.dice.price.${check.here.price}` as MsgKey) })}` : own
}

/** The choices for the "+" menu's row; null when the chat has no action check. */
export function useDicePickAction(chatId: string): Omit<ColorAction, 'icon'> | null {
  const t = useT()
  const check = useDiceLive((s) => s.chats[chatId]?.check)
  if (!check) return null
  return {
    key: 'dice',
    label: t('world.pick.title'),
    hint: t('world.pick.hint'),
    testId: 'dice-pick-menu',
    choices: DICE_PICK_CHOICES.map((p) => ({ key: dicePickKey(p), label: t(keyOf(p)), onSelect: () => setDicePick(chatId, p) })),
  }
}

export function DicePickButton({ chatId, disabled }: { chatId: string; disabled: boolean }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const check = useDiceLive((s) => s.chats[chatId]?.check)
  const pick = useDicePick((s) => s.chats[chatId])
  if (!check) return null
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            variant={pick ? 'default' : 'outline'}
            size="icon"
            className="size-9 shrink-0 max-sm:hidden max-md:size-11"
            disabled={disabled}
            aria-label={t('world.pick.title')}
            title={t('world.pick.title')}
            data-testid="dice-pick"
          >
            <DiceFive className="size-4.5" aria-hidden="true" />
          </Button>
        }
      />
      <PopoverContent align="end" side="top" className="w-80 max-w-[calc(100vw-1rem)] gap-2">
        <div>
          <p className="text-body font-semibold">{t('world.pick.title')}</p>
          <p className="text-caption text-muted-foreground">{t('world.pick.hint')}</p>
        </div>
        <div className="flex flex-col gap-1">
          {DICE_PICK_CHOICES.map((p) => {
            const active = !!pick && dicePickKey(pick) === dicePickKey(p)
            return (
              <button
                key={dicePickKey(p)}
                type="button"
                aria-pressed={active}
                onClick={() => { setDicePick(chatId, active ? null : p); setOpen(false) }}
                className={cn('flex min-h-10 items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left outline-none hover:border-foreground/50 focus-visible:ring-2 focus-visible:ring-ring', active ? 'border-primary bg-primary/10' : 'border-border')}
              >
                {p.pick === 'none' ? <Prohibit className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" /> : <DiceFive className="size-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />}
                <span className="min-w-0">
                  <span className="block text-sm">{t(keyOf(p))}</span>
                  <span className="block text-caption leading-snug text-muted-foreground">{t(`${keyOf(p)}.hint` as MsgKey)}</span>
                </span>
              </button>
            )
          })}
        </div>
        <p className="text-caption text-muted-foreground" data-testid="dice-pick-here">{hereLine(t, check)}</p>
      </PopoverContent>
    </Popover>
  )
}

/** The choice above the input row, with an × to take it back. */
export function DicePickChip({ chatId }: { chatId: string }) {
  const t = useT()
  const pick = useDicePick((s) => s.chats[chatId])
  if (!pick) return null
  return (
    <div className="mb-1.5 flex min-w-0 items-center gap-1.5 rounded-md border border-primary/40 bg-primary/10 py-0.5 pl-2 pr-1 text-xs" role="status" data-testid="dice-pick-chip">
      {pick.pick === 'none' ? <Prohibit className="size-3.5 shrink-0" aria-hidden="true" /> : <DiceFive className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />}
      <span className="min-w-0 flex-1">{t('world.pick.armed', { what: t(keyOf(pick)) })}</span>
      <button
        type="button"
        onClick={() => setDicePick(chatId, null)}
        aria-label={t('world.pick.cancel')}
        title={t('world.pick.cancel')}
        className="flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground max-md:size-11"
      >
        <X className="size-3" />
      </button>
    </div>
  )
}
