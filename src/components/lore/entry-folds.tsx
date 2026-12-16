import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useConfirm } from '@/components/ui/confirm'
import { Switch } from '@/components/ui/switch'
import { ArrowsDownUp, Funnel, Hourglass, Key, LinkSimple, LockKey, MapPinArea, type Icon } from '@phosphor-icons/react'
import { PHONE_FULL, WorldTask } from '@/components/world/world-task'
import type { ToneName } from '@/components/ui/tone'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { NumControl, Segmented, SettingRow } from '@/components/ui/setting-row'
import { BAND_KEY, KeyBlocks, SceneConditions } from '@/components/lore/entry-conditions'
import { CharacterPicker, TagPicker } from '@/components/lore/entry-pickers'
import { KeyChips } from '@/components/lore/key-chips'
import { POSITION_CHOICES, POSITION_KEY, POSITION_SHORT_KEY, TRIGGER_TYPES, canonicalPosition } from '@/components/lore/lore-labels'
import { useT } from '@/hooks/use-t'
import {
  groupsSummary, hasChainLimits, matchSummary, onlyWhenSummary, sceneSummary, secretSummary, staysSummary, triOf, triValue, waitsOf, waitsValue, whereSummary,
} from '@/lib/lore-entry'
import { useApp } from '@/lib/store'
import type { MsgKey } from '@/lib/i18n'
import type { EntryPosition, LoreEntry } from '@/lib/types'

const GEN_KEY: Record<(typeof TRIGGER_TYPES)[number], MsgKey> = {
  normal: 'lore.ed.gen.normal',
  continue: 'lore.ed.gen.continue',
  impersonate: 'lore.ed.gen.impersonate',
  swipe: 'lore.ed.gen.swipe',
  regenerate: 'lore.ed.gen.regenerate',
  quiet: 'lore.ed.gen.quiet',
}

const SOURCE_KEY = {
  description: 'lore.ed.src.description',
  personality: 'lore.ed.src.personality',
  scenario: 'lore.ed.src.scenario',
  persona: 'lore.ed.src.persona',
} as const satisfies Record<string, MsgKey>
type SourceName = keyof typeof SOURCE_KEY
const SOURCES = Object.keys(SOURCE_KEY) as SourceName[]

/** One group of settings: a tile with its one-line summary, the rows in a popup. Outside EntryFolds so that it
 *  keeps its identity between renders and a field in it keeps the focus. */
function SettingsTile({ id, title, summary, tone, icon, children }: { id: string; title: string; summary: string; tone: ToneName; icon: Icon; children: ReactNode }) {
  return (
    <WorldTask testid={id} title={title} summary={summary} tone={tone} icon={icon} showTitle className={PHONE_FULL}>
      <div className="flex flex-col divide-y divide-border rounded-xl border border-border bg-card">{children}</div>
    </WorldTask>
  )
}

/**
 * The tiles under the always-visible part of the entry panel. Each is a sibling (no fold inside a fold), shows a
 * one-line summary while closed and remembers its own open state. Every setting of the old editor is here, grouped by
 * what it does for the player: where the entry goes, when it is allowed, how long it stays, how it chains with other
 * entries, and how its keys are matched.
 *
 * The row helpers are plain functions, not components: a component declared inside this one would be a new type on
 * every render and remount its input, so the field would lose focus while typing.
 */
export function EntryFolds({ entry: e, onChange }: { entry: LoreEntry; onChange: (p: Partial<LoreEntry>) => void }) {
  const t = useT()
  const characters = useApp((s) => s.characters)
  const [confirm, confirmDialog] = useConfirm()
  const secret = e.secret
  /** Off removes the field; a filled secret asks first, so a stray tap does not lose the names and words. */
  const setSecretOn = async (on: boolean) => {
    if (on) return onChange({ secret: { knownBy: [], cover: '', reveal: [] } })
    if (secret && (secret.knownBy.length > 0 || secret.cover.trim() || secret.reveal.length > 0)) {
      const ok = await confirm({ title: t('lore.ed.secretOffTitle'), description: t('lore.ed.secretOffBody'), actionLabel: t('lore.ed.secretOffAction') })
      if (!ok) return
    }
    onChange({ secret: undefined })
  }

  /** A trait the character does not know about themself yet: nobody knows it, and an entry with no keys is always on, so it
   *  does not wait for the character's name to be in the last messages. The words that set it off are added next. */
  const startTrait = () => onChange({ secret: { knownBy: [], cover: '', reveal: [] }, ...(e.keys.length === 0 ? { status: 'constant' as const } : {}) })

  const position = canonicalPosition(e.position) as EntryPosition
  const atDepth = position === 'at_depth'
  const waits = waitsOf(e.delayUntilRecursion)
  const speakerNames = e.characterFilter.map((id) => characters.find((c) => c.id === id)?.name ?? id)
  const kinds = TRIGGER_TYPES.filter((g) => e.triggerFilters.includes(g)).map((g) => t(GEN_KEY[g]))
  const sources = SOURCES.filter((k) => e.matchSources[k]).map((k) => t(SOURCE_KEY[k]))
  const positionLabel = atDepth ? t('lore.posShort.at_depth', { n: e.depth }) : t(POSITION_SHORT_KEY[position] ?? 'lore.posShort.before_char')

  const numRow = (label: string, value: number, min: number, max: number, onCommit: (n: number) => void, status?: string): ReactNode => (
    <SettingRow label={label} status={status}>
      <NumControl label={label} value={value} min={min} max={max} onCommit={onCommit} />
    </SettingRow>
  )
  const swRow = (label: string, checked: boolean, set: (v: boolean) => void, status?: string): ReactNode => (
    <SettingRow label={label} status={status}>
      <Switch tone="cta" checked={checked} onCheckedChange={set} aria-label={label} />
    </SettingRow>
  )
  const triRow = (label: string, value: boolean | null, set: (v: boolean | null) => void): ReactNode => (
    <SettingRow label={label}>
      <Segmented
        label={label}
        value={triOf(value)}
        options={[
          { id: 'book', label: t('lore.ed.tri.book') },
          { id: 'on', label: t('lore.ed.tri.on') },
          { id: 'off', label: t('lore.ed.tri.off') },
        ]}
        onChange={(c) => set(triValue(c))}
      />
    </SettingRow>
  )
  const selectRow = (label: string, control: ReactNode): ReactNode => (
    <SettingRow label={label}>{control}</SettingRow>
  )
  const block = (label: string, children: ReactNode, hint?: string): ReactNode => (
    <div className="flex flex-col gap-1.5 px-4 py-3">
      <span className="text-body font-medium">{label}</span>
      {children}
      {hint && <p className="text-caption text-muted-foreground">{hint}</p>}
    </div>
  )

  return (
    <div className="grid grid-cols-2 gap-2" data-testid="entry-settings">
      <SettingsTile
        id="lore-entry-where"
        icon={ArrowsDownUp}
        title={t('lore.ed.where')}
        tone="sky"
        summary={whereSummary({ positionLabel, roleLabel: atDepth ? t(`lore.ed.role.${e.role}` as MsgKey) : null, order: e.order, ignoreBudget: e.ignoreBudget }, t)}
      >
        {selectRow(t('lore.ed.position'),
          <Select value={position} onValueChange={(v) => v && onChange({ position: v as EntryPosition })}>
            <SelectTrigger className="h-8 w-56 max-w-full text-body max-md:h-10" aria-label={t('lore.ed.position')}><SelectValue /></SelectTrigger>
            <SelectContent>
              {POSITION_CHOICES.map((p) => <SelectItem key={p} value={p}>{t(POSITION_KEY[p]!)}</SelectItem>)}
            </SelectContent>
          </Select>,
        )}
        {atDepth && selectRow(t('lore.ed.role'),
          <Select value={e.role} onValueChange={(v) => v && onChange({ role: v as LoreEntry['role'] })}>
            <SelectTrigger className="h-8 w-56 max-w-full text-body max-md:h-10" aria-label={t('lore.ed.role')}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="system">{t('lore.ed.role.system')}</SelectItem>
              <SelectItem value="user">{t('lore.ed.role.user')}</SelectItem>
              <SelectItem value="assistant">{t('lore.ed.role.assistant')}</SelectItem>
            </SelectContent>
          </Select>,
        )}
        {atDepth && numRow(t('lore.ed.depth'), e.depth, 0, 10000, (v) => onChange({ depth: v }))}
        {numRow(t('lore.ed.order'), e.order, 0, 1000000, (v) => onChange({ order: v }), t('lore.ed.orderHint'))}
        {swRow(t('lore.ed.ignoreBudget'), e.ignoreBudget, (v) => onChange({ ignoreBudget: v }), t('lore.ed.ignoreBudgetHint'))}
      </SettingsTile>

      <SettingsTile
        id="lore-entry-only-when"
        icon={Funnel}
        title={t('lore.ed.onlyWhen')}
        tone="violet"
        summary={onlyWhenSummary({
          secondaryCount: e.secondaryKeys.length,
          moreCount: e.moreKeys?.filter((b) => b.keys.length).length,
          probability: e.probability,
          speakers: speakerNames,
          speakerExclude: e.characterFilterExclude,
          tags: e.tagFilter,
          kinds,
        }, t)}
      >
        <KeyBlocks entry={e} onChange={onChange} />
        {numRow(t('lore.ed.trigger'), e.probability, 0, 100, (p) => onChange({ probability: p, useProbability: p < 100 }), t('lore.ed.triggerHint'))}
        {block(t('lore.ed.characters'),
          <CharacterPicker ids={e.characterFilter} onChange={(characterFilter) => onChange({ characterFilter })} />,
          t('lore.ed.charactersHint'),
        )}
        {e.characterFilter.length > 0 && swRow(t('lore.ed.exclude'), e.characterFilterExclude, (v) => onChange({ characterFilterExclude: v }))}
        {block(t('lore.ed.tags'),
          <TagPicker tags={e.tagFilter} onChange={(tagFilter) => onChange({ tagFilter })} />,
          t('lore.ed.tagsHint'),
        )}
        {block(t('lore.ed.triggers'),
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {TRIGGER_TYPES.map((g) => (
              <label key={g} className="flex min-h-10 items-center gap-2 text-body md:min-h-8">
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={e.triggerFilters.includes(g)}
                  onChange={(ev) => onChange({ triggerFilters: ev.target.checked ? [...e.triggerFilters, g] : e.triggerFilters.filter((x) => x !== g) })}
                />
                {t(GEN_KEY[g])}
              </label>
            ))}
          </div>,
          t('lore.ed.triggersHint'),
        )}
      </SettingsTile>

      <SettingsTile
        id="lore-entry-scene"
        icon={MapPinArea}
        title={t('lore.ed.scene')}
        tone="emerald"
        summary={sceneSummary({
          places: e.sceneFilter?.places ?? [],
          placesExclude: !!e.sceneFilter?.placesExclude,
          present: e.sceneFilter?.present ?? [],
          presentExclude: !!e.sceneFilter?.presentExclude,
          times: (e.sceneFilter?.times ?? []).map((b) => t(BAND_KEY[b])),
          weather: e.sceneFilter?.weather ?? [],
          weatherExclude: !!e.sceneFilter?.weatherExclude,
        }, t)}
      >
        <SceneConditions entry={e} onChange={onChange} />
      </SettingsTile>

      <SettingsTile
        id="lore-entry-secret"
        icon={LockKey}
        title={t('lore.ed.secret')}
        tone="amber"
        summary={secretSummary(secret, t)}
      >
        <SettingRow label={t('lore.ed.secretSwitch')} info={t('lore.ed.secretInfo')}>
          <Switch tone="cta" checked={!!secret} onCheckedChange={(v) => void setSecretOn(v)} aria-label={t('lore.ed.secretSwitch')} />
        </SettingRow>
        {!secret && block(t('lore.ed.traitTitle'),
          <Button type="button" variant="outline" size="sm" className="self-start max-md:h-10" onClick={startTrait}>{t('lore.ed.traitStart')}</Button>,
          t('lore.ed.traitHint'),
        )}
        {secret && block(t('lore.ed.secretKnownBy'),
          <KeyChips
            id={`lore-secret-known-${e.id}`}
            keys={secret.knownBy}
            onChange={(knownBy) => onChange({ secret: { ...secret, knownBy } })}
            label={t('lore.ed.secretKnownBy')}
            placeholder={t('lore.ed.secretNamesPlaceholder')}
          />,
          t('lore.ed.secretKnownByHint'),
        )}
        {secret && block(t('lore.ed.secretCover'),
          <Textarea
            id={`lore-secret-cover-${e.id}`}
            value={secret.cover}
            onChange={(ev) => onChange({ secret: { ...secret, cover: ev.target.value } })}
            rows={3}
            placeholder={t('lore.ed.secretCoverPlaceholder')}
            aria-label={t('lore.ed.secretCover')}
            className="text-body"
          />,
          t('lore.ed.secretCoverHint'),
        )}
        {secret && block(t('lore.ed.secretReveal'),
          <KeyChips
            id={`lore-secret-reveal-${e.id}`}
            keys={secret.reveal}
            onChange={(reveal) => onChange({ secret: { ...secret, reveal } })}
            label={t('lore.ed.secretReveal')}
            placeholder={t('lore.ed.keysPlaceholder')}
          />,
          t('lore.ed.secretRevealHint'),
        )}
        {secret && block(t('lore.ed.secretHappens'),
          <Input
            id={`lore-secret-happens-${e.id}`}
            value={secret.happens ?? ''}
            onChange={(ev) => onChange({ secret: { ...secret, happens: ev.target.value } })}
            placeholder={t('lore.ed.secretHappensPlaceholder')}
            aria-label={t('lore.ed.secretHappens')}
            className="h-8 text-body max-md:h-10"
          />,
          t('lore.ed.secretHappensHint'),
        )}
        {confirmDialog}
      </SettingsTile>

      <SettingsTile
        id="lore-entry-stays"
        icon={Hourglass}
        title={t('lore.ed.stays')}
        tone="teal"
        summary={staysSummary({ sticky: e.sticky, latch: e.latch, cooldown: e.cooldown, delay: e.delay }, t)}
      >
        {swRow(t('lore.ed.latch'), !!e.latch, (v) => onChange({ latch: v || undefined }), t('lore.ed.latchHint'))}
        {numRow(t('lore.ed.sticky'), e.sticky, 0, 10000, (v) => onChange({ sticky: v }), t('lore.ed.stickyHint'))}
        {numRow(t('lore.ed.cooldown'), e.cooldown, 0, 10000, (v) => onChange({ cooldown: v }), t('lore.ed.cooldownHint'))}
        {numRow(t('lore.ed.delay'), e.delay, 0, 10000, (v) => onChange({ delay: v }), t('lore.ed.delayHint'))}
      </SettingsTile>

      <SettingsTile
        id="lore-entry-groups"
        icon={LinkSimple}
        title={t('lore.ed.groupsChains')}
        tone="pink"
        summary={groupsSummary({ group: e.group, chainLimits: hasChainLimits(e) }, t)}
      >
        {block(t('lore.ed.groupName'),
          <Input value={e.group} onChange={(ev) => onChange({ group: ev.target.value })} aria-label={t('lore.ed.groupName')} className="h-8 text-body max-md:h-10" />,
          t('lore.ed.groupHint'),
        )}
        {numRow(t('lore.ed.groupWeight'), e.groupWeight, 0, 1000000, (v) => onChange({ groupWeight: v }))}
        {triRow(t('lore.ed.groupScoring'), e.groupScoringOverride, (v) => onChange({ groupScoringOverride: v }))}
        {swRow(t('lore.ed.groupPrioritize'), e.groupPrioritize, (v) => onChange({ groupPrioritize: v }))}
        {swRow(t('lore.ed.nonRecursable'), e.nonRecursable, (v) => onChange({ nonRecursable: v }))}
        {swRow(t('lore.ed.preventFurther'), e.preventFurtherRecursion, (v) => onChange({ preventFurtherRecursion: v }))}
        {numRow(t('lore.ed.waitsLevel'), waits, 0, 100, (v) => onChange({ delayUntilRecursion: waitsValue(v) }), t('lore.ed.waitsLevelHint'))}
      </SettingsTile>

      <SettingsTile
        id="lore-entry-match"
        icon={Key}
        title={t('lore.ed.matchKeys')}
        tone="slate"
        summary={matchSummary({
          caseSensitive: e.caseSensitiveOverride,
          wholeWords: e.wholeWordsOverride,
          wordForms: e.wordFormsOverride,
          scanDepth: e.scanDepthOverride,
          sources,
          automationId: e.automationId,
        }, t)}
      >
        {triRow(t('lore.set.caseSensitive'), e.caseSensitiveOverride, (v) => onChange({ caseSensitiveOverride: v }))}
        {triRow(t('lore.set.wholeWords'), e.wholeWordsOverride, (v) => onChange({ wholeWordsOverride: v }))}
        {triRow(t('lore.set.wordForms'), e.wordFormsOverride, (v) => onChange({ wordFormsOverride: v }))}
        {numRow(t('lore.ed.scanDepth'), e.scanDepthOverride ?? 0, 0, 100000, (v) => onChange({ scanDepthOverride: v > 0 ? v : null }), t('lore.ed.scanDepthHint'))}
        {block(t('lore.ed.alsoScan'),
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {SOURCES.map((k) => (
              <label key={k} className="flex min-h-10 items-center gap-2 text-body md:min-h-8">
                <input
                  type="checkbox"
                  checked={e.matchSources[k]}
                  onChange={(ev) => onChange({ matchSources: { ...e.matchSources, [k]: ev.target.checked } })}
                  className="size-4 accent-primary"
                />
                {t(SOURCE_KEY[k])}
              </label>
            ))}
          </div>,
        )}
        {block(t('lore.ed.automation'),
          <Input value={e.automationId} onChange={(ev) => onChange({ automationId: ev.target.value })} aria-label={t('lore.ed.automation')} className="h-8 text-body max-md:h-10" />,
        )}
      </SettingsTile>
    </div>
  )
}
