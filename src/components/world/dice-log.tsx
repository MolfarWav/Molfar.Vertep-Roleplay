// The chat's recent dice rolls: a flat Fold in the DM panel. Read on mount (its summary shows the newest roll) and on Refresh.
import { useCallback, useEffect, useState } from 'react'
import { Fold } from '@/components/ui/fold'
import { useRelativeTime, useT } from '@/hooks/use-t'
import { loadWorldDice, type WorldDiceRoll } from '@/lib/world'
import { rollFacts, rollLine } from './roll-text'
import { rollsSummary } from './world-summaries'

export { rollLine } from './roll-text'

const SHOWN = 10

export function DiceLog({ chatId }: { chatId: string }) {
  const t = useT()
  const relativeTime = useRelativeTime()
  const [rolls, setRolls] = useState<WorldDiceRoll[] | null>(null)
  const [failed, setFailed] = useState(false)

  const load = useCallback(() => {
    setFailed(false)
    loadWorldDice(chatId).then((r) => setRolls(r.rolls.filter((x) => x.kind !== 'secret' && x.kind !== 'event').slice(-SHOWN).reverse())).catch(() => setFailed(true))
  }, [chatId])

  useEffect(() => {
    setRolls(null)
    load()
  }, [load])

  const newest = rolls?.[0]
  const summary = rolls === null ? t('chats.panel.loading') : rollsSummary(t, { last: newest ? rollLine(t, newest) : null, n: rolls.length })

  return (
    <div data-testid="dice-log">
      <Fold id="rolls" title={t('world.dice.log')} summary={summary} flat>
        <div className="flex flex-col gap-1 px-4 py-2">
          {failed && <p className="text-caption text-muted-foreground">{t('chats.panel.loading')}</p>}
          {rolls && rolls.length === 0 && <p className="text-caption text-muted-foreground">{t('world.dice.log.empty')}</p>}
          {rolls && rolls.length > 0 && (
            <ul className="flex flex-col gap-1.5 text-caption text-muted-foreground">
              {rolls.map((r, i) => {
                const facts = rollFacts(t, r)
                return (
                  <li key={`${r.at}-${i}`}>
                    <span className={r.gated ? 'font-medium text-foreground' : ''}>{rollLine(t, r)}</span> · {relativeTime(r.at)}
                    {facts.length > 0 && <span className="block">{facts.join(' ')}</span>}
                  </li>
                )
              })}
            </ul>
          )}
          <button type="button" onClick={load} className="self-start text-caption text-primary underline-offset-2 hover:underline max-md:min-h-10">
            {t('world.dice.log.refresh')}
          </button>
        </div>
      </Fold>
    </div>
  )
}
