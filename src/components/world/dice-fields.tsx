// The controls of the action check (mode, when code rolls by itself, the price and the guard, then the details: stat, luck, chance,
// closeness). Used on the profile's Options card and in the chat's World DM panel. It draws no card of its own: the caller's card holds
// it, and it renders a fragment of rows. What the world does by itself is not here: LifeFields sits with the events.
import type { ReactNode } from 'react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Fold } from '@/components/ui/fold'
import { NumControl, SettingRow } from '@/components/ui/setting-row'
import { useT } from '@/hooks/use-t'
import type { MsgKey } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { WORLD_DICE_STAT_CHOICES, WORLD_DICE_TILTS, WORLD_DICE_WHENS, type WorldDiceMode, type WorldDiceStat, type WorldDiceTilt, type WorldDiceWhen } from '@/lib/world'
import { diceSummary } from './world-summaries'

const MODES = ['off', 'flavour', 'strict'] as const satisfies readonly WorldDiceMode[]

/** One choice of three with a line that explains the picked one. */
function Choice<V extends string>({ label, value, options, hint, disabled, onPick, testid }: {
  label: string
  value: V
  options: readonly { id: V; label: string }[]
  hint: string
  disabled: boolean
  onPick: (v: V) => void
  testid: string
}) {
  return (
    <div className="flex flex-col gap-2 px-4 py-3" data-testid={`${testid}-options`}>
      <span className="text-body font-semibold">{label}</span>
      <div role="radiogroup" aria-label={label} className="flex gap-0.5 rounded-lg bg-muted p-0.5">
        {options.map((o) => {
          const active = value === o.id
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={disabled}
              onClick={() => { if (!active) onPick(o.id) }}
              className={cn(
                'min-h-8 flex-1 rounded-md px-2 py-1 leading-tight outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 max-md:min-h-10',
                active ? 'bg-background font-medium text-foreground shadow-sm ring-1 ring-border' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                'text-body leading-tight',
              )}
            >
              {o.label}
            </button>
          )
        })}
      </div>
      <p className="text-caption text-muted-foreground" aria-live="polite" data-testid={`${testid}-hint`}>{hint}</p>
    </div>
  )
}

export interface DicePatch {
  dice?: WorldDiceMode
  diceStat?: WorldDiceStat
  diceChance?: number
  diceTilt?: WorldDiceTilt
  dicePace?: number
  diceWhen?: WorldDiceWhen
  diceFit?: boolean
  diceGuard?: boolean
}

/** What the check is, the mode, when to roll, the price and the guard, the details fold; then `children` (the roll log), outside the fold: folds do not nest. */
export function DiceFields({ mode, stat, chance, tilt, pace, when = 'tense', fit = true, guard = true, show, onShow, onChange, disabled = false, children }: {
  mode: WorldDiceMode
  stat: WorldDiceStat
  chance: number
  tilt: WorldDiceTilt
  pace: number
  /** when code rolls by itself */
  when?: WorldDiceWhen
  /** a failure costs what the scene can carry */
  fit?: boolean
  /** failures do not come in long runs */
  guard?: boolean
  /** a mark under each reply that had a roll (the chat's own: the profile's card leaves it out) */
  show?: boolean
  onShow?: (v: boolean) => void
  onChange: (patch: DicePatch) => void
  /** the DM is off: every control here is disabled (the caller dims the card) */
  disabled?: boolean
  children?: ReactNode
}) {
  const t = useT()
  const on = mode !== 'off'
  return (
    <>
      <p className="px-4 pt-3 text-caption text-muted-foreground" data-testid="dice-about">{t('world.opt.dice.about')}</p>
      <Choice
        label={t('world.opt.dice')}
        value={mode}
        options={MODES.map((v) => ({ id: v, label: t(`world.opt.dice.${v}` as MsgKey) }))}
        hint={t(`world.opt.dice.${mode}.hint` as MsgKey)}
        disabled={disabled}
        onPick={(v) => onChange({ dice: v })}
        testid="dice-mode"
      />
      {on && (
        <>
          <Choice
            label={t('world.opt.diceWhen')}
            value={when}
            options={WORLD_DICE_WHENS.map((v) => ({ id: v, label: t(`world.opt.diceWhen.${v}` as MsgKey) }))}
            hint={t(`world.opt.diceWhen.${when}.hint` as MsgKey)}
            disabled={disabled}
            onPick={(v) => onChange({ diceWhen: v })}
            testid="dice-when"
          />
          <SettingRow label={t('world.opt.diceFit')} info={t('world.opt.diceFitHint')}>
            <Switch checked={fit} disabled={disabled} onCheckedChange={(v) => onChange({ diceFit: v })} aria-label={t('world.opt.diceFit')} />
          </SettingRow>
          <SettingRow label={t('world.opt.diceGuard')} info={t('world.opt.diceGuardHint')}>
            <Switch checked={guard} disabled={disabled} onCheckedChange={(v) => onChange({ diceGuard: v })} aria-label={t('world.opt.diceGuard')} />
          </SettingRow>
          {onShow && (
            <SettingRow label={t('world.opt.diceShow')} info={t('world.opt.diceShowHint')}>
              <Switch checked={show === true} disabled={disabled} onCheckedChange={onShow} aria-label={t('world.opt.diceShow')} />
            </SettingRow>
          )}
          <Fold
            id="dice-details"
            title={t('world.fold.diceDetails')}
            summary={diceSummary(t, { stat, tilt, chance, pace })}
            flat
          >
            <SettingRow label={t('world.opt.diceStat')} info={t('world.opt.diceStatHint')}>
              <Select value={stat} disabled={disabled} onValueChange={(v) => onChange({ diceStat: v as WorldDiceStat })}>
                <SelectTrigger className="max-w-full text-body max-md:data-[size=default]:h-10" aria-label={t('world.opt.diceStat')}><SelectValue /></SelectTrigger>
                <SelectContent wide>
                  {WORLD_DICE_STAT_CHOICES.map((s) => <SelectItem key={s} value={s}>{t(`world.opt.diceStat.${s}` as MsgKey)}</SelectItem>)}
                </SelectContent>
              </Select>
            </SettingRow>
            <SettingRow label={t('world.opt.diceTilt')} info={t('world.opt.diceTiltHint')}>
              <Select value={tilt} disabled={disabled} onValueChange={(v) => onChange({ diceTilt: v as WorldDiceTilt })}>
                <SelectTrigger className="max-w-full text-body max-md:data-[size=default]:h-10" aria-label={t('world.opt.diceTilt')}><SelectValue /></SelectTrigger>
                <SelectContent wide>
                  {WORLD_DICE_TILTS.map((v) => <SelectItem key={v} value={v}>{t(`world.opt.diceTilt.${v}` as MsgKey)}</SelectItem>)}
                </SelectContent>
              </Select>
            </SettingRow>
            <SettingRow label={t('world.opt.diceChance')} info={t('world.opt.diceChanceHint')} off={when === 'ask'} status={when === 'ask' ? t('world.opt.diceChance.ask') : undefined}>
              <NumControl label={t('world.opt.diceChance')} value={chance} min={1} max={100} disabled={disabled} onCommit={(n) => onChange({ diceChance: n })} />
            </SettingRow>
            <SettingRow label={t('world.opt.dicePace')} info={t('world.opt.dicePaceHint')}>
              <NumControl label={t('world.opt.dicePace')} value={pace} min={0} max={100} disabled={disabled} onCommit={(n) => onChange({ dicePace: n })} />
            </SettingRow>
          </Fold>
        </>
      )}
      {on && children}
    </>
  )
}

/** The world breaks in by itself: beside the events, apart from the check of the player's actions. */
export function LifeFields({ life, show, onShow, onLife, disabled = false }: {
  life: number
  /** a mark under each reply the world broke into (the chat's own: the profile's card leaves it out) */
  show?: boolean
  onShow?: (v: boolean) => void
  onLife: (n: number) => void
  disabled?: boolean
}) {
  const t = useT()
  return (
    <div data-testid="life-options">
      <SettingRow label={t('world.opt.diceLife')} info={t('world.opt.diceLifeHint')}>
        <NumControl label={t('world.opt.diceLife')} value={life} min={0} max={100} disabled={disabled} onCommit={onLife} />
      </SettingRow>
      {onShow && life > 0 && (
        <SettingRow label={t('world.opt.lifeShow')} info={t('world.opt.lifeShowHint')}>
          <Switch checked={show === true} disabled={disabled} onCheckedChange={onShow} aria-label={t('world.opt.lifeShow')} />
        </SettingRow>
      )}
    </div>
  )
}
