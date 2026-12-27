import { useEffect, useId, useState } from 'react'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { BookOpen, Bell, MagnifyingGlass, PencilSimple, PenNib, Quotes, Repeat, Stack, TextT, TreeStructure } from '@phosphor-icons/react'
import { MARK, TONE, type Tone } from '@/components/dashboard/dash-common'
import { cn } from '@/lib/utils'
import { ModelPicker } from '@/components/settings/model-picker'
import { NeedsYouSwitch } from '@/components/shell/needs-you-switch'
import { SettingsBlock, SwitchRow } from '@/components/settings/settings-block'
import { useT } from '@/hooks/use-t'
import { toast } from 'sonner'
import { embedConfig, embedStatus, setEmbedConfig } from '@/lib/engine'
import { canOpenSettingsTab, openSettingsTab } from '@/lib/shell-bridge'
import { deleteLitPrompts, fetchLitConfig, putLitConfig, type LitConfig, type LitPromptKey } from '@/components/library/litopys-api'

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

/** The default memory size (tokens) and the most a custom one may be: the plugin's own limits. */
const COMPACT_SIZE = 800
const BUDGET_MAX = 16000

/** `inDialog`: the dialog's own title names it, so the card drops its heading. */
export function MemorySummarySection({ inDialog = false }: { inDialog?: boolean } = {}) {
  const t = useT()
  const [cfg, setCfg] = useState<LitConfig | null>(null)
  // the memory size: Compact is the 800 tokens of the default; any other number is Custom (kept apart so choosing Custom with 800 works)
  const [sizeMode, setSizeMode] = useState<'compact' | 'custom' | null>(null)

  useEffect(() => {
    void fetchLitConfig().then(setCfg).catch((e) => {
      toast.error(e instanceof Error ? e.message : String(e))
    })
  }, [])

  const save = (patch: Record<string, unknown>) => {
    if (!cfg) return
    void putLitConfig(patch).then(setCfg).catch((e) => {
      toast.error(e instanceof Error ? e.message : String(e))
    })
  }

  // an older plugin sends no `custom`: then both buttons stay, as before
  const changed = (key: LitPromptKey) => !cfg?.custom || cfg.custom.includes(key)
  const restore = (key: LitPromptKey) => {
    void deleteLitPrompts(key).then(setCfg).catch((e) => {
      toast.error(e instanceof Error ? e.message : String(e))
    })
  }

  const saveScene = (patch: Record<string, unknown>) => {
    if (!cfg) return
    void putLitConfig({ scene: { ...cfg.scene, ...patch } }).then(setCfg).catch((e) => {
      toast.error(e instanceof Error ? e.message : String(e))
    })
  }

  if (!cfg) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col gap-5">
        <p className="text-sm text-muted-foreground">…</p>
        <div className="flex flex-col gap-3 rounded-md border border-border p-3">
          <EmbedRow />
        </div>
      </div>
    )
  }

  /** A number field that edits the local copy while typing and saves, clamped, when the field is left. */
  const numField = (o: { id: string; label: string; hint?: string; unit?: string; min: number; max: number; fallback?: number; value: number | undefined; setLocal: (v: number) => void; commit: (v: number) => void }) => (
    <Field key={o.id}>
      <FieldLabel htmlFor={o.id} className="font-medium">{o.label}</FieldLabel>
      <div className="flex items-center gap-2">
      <Input
        id={o.id}
        type="number"
        min={o.min}
        max={o.max}
        value={o.value ?? o.fallback ?? o.min}
        onChange={(e) => o.setLocal(Number(e.target.value))}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
        onBlur={(e) => {
          const raw = e.target.value.trim()
          const v = clamp(raw === '' || Number.isNaN(Number(raw)) ? (o.fallback ?? o.min) : Math.round(Number(raw)), o.min, o.max)
          o.setLocal(v)
          o.commit(v)
        }}
        className="w-32 max-md:h-10"
      />
      {o.unit && <span className="text-xs text-muted-foreground">{o.unit}</span>}
      </div>
      {o.hint && <p className="text-xs text-muted-foreground">{o.hint}</p>}
    </Field>
  )
  const keyField = (key: 'budget' | 'linkBudget' | 'recentMessages' | 'recentTokens' | 'sceneKeep' | 'promptAlertTokens' | 'pinLimit' | 'arcKeep' | 'arcThreshold' | 'arcSizeMin' | 'arcSizeMax' | 'arcWords' | 'habitsEarnAfter' | 'recollectBudget' | 'recollectChars' | 'verbatimBudget' | 'farShare' | 'turnsShown', o: { id: string; label: string; hint?: string; unit?: string; min: number; max: number; fallback?: number }) =>
    numField({ ...o, value: cfg[key], setLocal: (v) => setCfg({ ...cfg, [key]: v }), commit: (v) => save({ [key]: v }) })
  const sizeField = () => {
    const mode: 'compact' | 'auto' | 'custom' = cfg.budgetMode === 'auto' ? 'auto' : sizeMode ?? (cfg.budget === COMPACT_SIZE ? 'compact' : 'custom')
    return (
      <div className="flex flex-col gap-3 sm:col-span-2">
        <Field>
          <FieldLabel className="font-medium">{t('lit.set.size')}</FieldLabel>
          <Segmented
            tone="scene"
            label={t('lit.set.size')}
            value={mode}
            onChange={(v) => {
              setSizeMode(v === 'auto' ? null : v)
              if (v === 'auto') {
                setCfg({ ...cfg, budgetMode: 'auto' })
                save({ budgetMode: 'auto' })
              } else if (v === 'compact') {
                setCfg({ ...cfg, budget: COMPACT_SIZE, budgetMode: 'fixed' })
                save({ budget: COMPACT_SIZE, budgetMode: 'fixed' })
              } else {
                setCfg({ ...cfg, budgetMode: 'fixed' })
                save({ budgetMode: 'fixed' })
              }
            }}
            options={[
              { value: 'compact', label: t('lit.set.sizeCompact', { n: COMPACT_SIZE }) },
              { value: 'auto', label: t('lit.set.sizeAuto') },
              { value: 'custom', label: t('lit.set.sizeCustom') },
            ]}
          />
          <p className="text-xs text-muted-foreground">{mode === 'auto' ? t('lit.set.sizeAutoHint') : t('lit.set.sizeHint')}</p>
        </Field>
        {mode === 'custom' && keyField('budget', { id: 'lit-budget', label: t('lit.set.budget'), hint: t('lit.set.sizeCustomHint', { max: BUDGET_MAX }), unit: t('lit.unit.tokens'), min: 200, max: BUDGET_MAX })}
      </div>
    )
  }
  const sceneField = (key: 'minMessages' | 'maxMessages', o: { id: string; label: string; min: number; max: number }) =>
    numField({ ...o, value: cfg.scene[key], setLocal: (v) => setCfg({ ...cfg, scene: { ...cfg.scene, [key]: v } }), commit: (v) => saveScene({ [key]: v }) })
  const switchRow = (id: string, label: string, hint: string, checked: boolean, onChange: (v: boolean) => void) => (
    <SwitchRow id={id} label={label} hint={hint} checked={checked} onChange={onChange} />
  )
  /** A prompt text: its label with Restore default, the box, an optional hint. */
  const textField = (key: 'chapter' | 'arc' | 'summary' | 'remembers' | 'continues', label: string, rows: number, hint?: string) => (
    <Field key={key}>
      <PromptLabel id={`lit-${key}`} label={label} changed={changed(key)} onRestore={() => restore(key)} />
      <Textarea
        id={`lit-${key}`}
        rows={rows}
        value={cfg[key] ?? ''}
        onChange={(e) => setCfg({ ...cfg, [key]: e.target.value })}
        onBlur={() => save({ [key]: cfg[key] ?? '' })}
        className="text-xs"
      />
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </Field>
  )

  // what a folded block says about itself, so nothing has to be opened to see what is set
  const sizeText = cfg.budgetMode === 'auto' ? t('lit.set.sizeAuto') : t('lit.sum.tokens', { n: cfg.budget })
  const modeText = { ask: t('lit.set.arcAsk'), auto: t('lit.set.arcAuto'), off: t('lit.set.arcOff') }[cfg.arcMode]
  const textKeys: LitPromptKey[] = ['chapter', 'arc', 'summary', 'remembers', 'continues']
  const changedTexts = cfg.custom ? textKeys.filter((k) => cfg.custom?.includes(k)).length : null
  const onOff = (on: boolean) => (on ? t('lit.sum.on') : t('lit.sum.off'))

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        {!inDialog && <p className="text-sm font-medium">{t('lit.settingsTitle')}</p>}
        <p className="text-xs text-muted-foreground">{t('lit.set.hint')}</p>
      </div>

      <SettingsBlock tone="memory" icon={BookOpen} defaultOpen title={t('lit.blk.record')} hint={t('lit.blk.recordHint')} summary={`${onOff(cfg.enabled !== false)} · ${onOff(cfg.insert)}`}>
        {switchRow('lit-enabled', t('lit.set.enabled'), t('lit.set.enabledHint'), cfg.enabled !== false, (v) => save({ enabled: v }))}
        {switchRow('lit-insert', t('lit.set.insert'), t('lit.set.insertHint'), cfg.insert, (v) => save({ insert: v }))}
      </SettingsBlock>

      <SettingsBlock tone="scene" icon={Stack} defaultOpen title={t('lit.blk.prompt')} hint={t('lit.blk.promptHint')} summary={cfg.cutMode === 'scenes' ? t('lit.sum.promptScenes', { size: sizeText, n: cfg.sceneKeep ?? 2 }) : t('lit.sum.prompt', { size: sizeText, n: cfg.recentMessages })}>
        <div className="grid gap-3 sm:grid-cols-2">
          {sizeField()}
          {keyField('linkBudget', { id: 'lit-link-budget', label: t('lit.set.linkBudget'), hint: t('lit.set.linkBudgetHint'), unit: t('lit.unit.tokens'), min: 0, max: 3000 })}
          {keyField('farShare', { id: 'lit-far-share', label: t('lit.set.farShare'), hint: t('lit.set.farShareHint'), unit: '%', min: 5, max: 40, fallback: 18 })}
          {keyField('turnsShown', { id: 'lit-turns-shown', label: t('lit.set.turnsShown'), hint: t('lit.set.turnsShownHint'), unit: t('lit.unit.turns'), min: 3, max: 30, fallback: 12 })}
          <div className="flex flex-col gap-3 sm:col-span-2">
            {switchRow('lit-verbatim', t('lit.set.verbatim'), t('lit.set.verbatimHint'), cfg.verbatim !== false, (v) => save({ verbatim: v }))}
            {cfg.verbatim !== false && switchRow('lit-verbatim-meaning', t('lit.set.verbatimMeaning'), t('lit.set.verbatimMeaningHint'), cfg.verbatimMeaning === true, (v) => save({ verbatimMeaning: v }))}
            {cfg.verbatim !== false && keyField('verbatimBudget', { id: 'lit-verbatim-budget', label: t('lit.set.verbatimBudget'), hint: t('lit.set.verbatimBudgetHint'), unit: t('lit.unit.tokens'), min: 150, max: 1200, fallback: 400 })}
          </div>
          <div className="flex flex-col gap-3 sm:col-span-2">
            <Field>
              <FieldLabel className="font-medium">{t('lit.set.cutMode')}</FieldLabel>
              <Segmented
                tone="scene"
                label={t('lit.set.cutMode')}
                value={cfg.cutMode === 'scenes' ? 'scenes' : 'fit'}
                onChange={(v) => {
                  setCfg({ ...cfg, cutMode: v })
                  save({ cutMode: v })
                }}
                options={[
                  { value: 'fit', label: t('lit.set.cutFit') },
                  { value: 'scenes', label: t('lit.set.cutScenes') },
                ]}
              />
              <p className="text-xs text-muted-foreground">{cfg.cutMode === 'scenes' ? t('lit.set.cutScenesHint') : t('lit.set.cutFitHint')}</p>
            </Field>
          </div>
          <div className="flex flex-col gap-3 sm:col-span-2">
            <Field>
              <FieldLabel className="font-medium">{t('lit.set.alert')}</FieldLabel>
              <Segmented
                tone="scene"
                label={t('lit.set.alert')}
                value={cfg.promptAlert ?? 'auto'}
                onChange={(v) => {
                  setCfg({ ...cfg, promptAlert: v })
                  save({ promptAlert: v })
                }}
                options={[
                  { value: 'auto', label: t('lit.set.alertAuto') },
                  { value: 'tokens', label: t('lit.set.alertTokens') },
                  { value: 'off', label: t('lit.set.alertOff') },
                ]}
              />
              <p className="text-xs text-muted-foreground">{t('lit.set.alertHint')}</p>
            </Field>
            {cfg.promptAlert === 'tokens' && keyField('promptAlertTokens', { id: 'lit-alert-tokens', label: t('lit.set.alertSize'), hint: t('lit.set.alertSizeHint'), unit: t('lit.unit.tokens'), min: 1000, max: 5000000, fallback: 30000 })}
            {switchRow('lit-archive-on-continue', t('lit.set.archiveOnContinue'), t('lit.set.archiveOnContinueHint'), cfg.archiveOnContinue !== false, (v) => save({ archiveOnContinue: v }))}
          </div>
          {cfg.cutMode === 'scenes'
            ? keyField('sceneKeep', { id: 'lit-scene-keep', label: t('lit.set.sceneKeep'), hint: t('lit.set.sceneKeepHint'), min: 2, max: 100000, fallback: 2 })
            : keyField('recentMessages', { id: 'lit-recent', label: t('lit.set.recent'), hint: t('lit.set.recentHint'), min: 6, max: 200 })}
          {cfg.cutMode !== 'scenes' && keyField('recentTokens', { id: 'lit-recent-tokens', label: t('lit.set.recentTokens'), hint: t('lit.set.recentTokensHint'), unit: t('lit.unit.tokens'), min: 0, max: 400000, fallback: 0 })}
        </div>
      </SettingsBlock>

      <SettingsBlock tone="plot" icon={PencilSimple} defaultOpen title={t('lit.blk.proposals')} hint={t('lit.blk.proposalsHint')} summary={cfg.proposals === 'quiet' ? t('lit.set.proposalsQuiet') : cfg.proposals === 'risky' ? t('lit.set.proposalsRisky') : t('lit.set.proposalsAsk')}>
        <Field>
          <FieldLabel className="font-medium">{t('lit.set.proposals')}</FieldLabel>
          <Segmented
            tone="plot"
            label={t('lit.set.proposals')}
            value={cfg.proposals ?? 'ask'}
            onChange={(v) => {
              setCfg({ ...cfg, proposals: v })
              save({ proposals: v })
            }}
            options={[
              { value: 'ask', label: t('lit.set.proposalsAsk') },
              { value: 'risky', label: t('lit.set.proposalsRisky') },
              { value: 'quiet', label: t('lit.set.proposalsQuiet') },
            ]}
          />
          <p className="text-xs text-muted-foreground">{cfg.proposals === 'quiet' ? t('lit.set.proposalsHint') : cfg.proposals === 'risky' ? t('lit.set.proposalsHintRisky') : t('lit.set.proposalsHintAsk')}</p>
        </Field>
        {switchRow('lit-auto-consolidate', t('lit.set.autoConsolidate'), t('lit.set.autoConsolidateHint'), cfg.autoConsolidate ?? (cfg.proposals === 'quiet' || cfg.proposals === 'risky'), (v) => save({ autoConsolidate: v }))}
        {switchRow('lit-fold-facts', t('lit.set.foldFacts'), t('lit.set.foldFactsHint'), cfg.foldFacts === true, (v) => save({ foldFacts: v }))}
      </SettingsBlock>

      <SettingsBlock tone="people" icon={PenNib} title={t('lit.blk.writing')} hint={t('lit.blk.writingHint')} summary={t('lit.sum.writing', { model: cfg.model || t('lit.sum.modelDefault'), min: cfg.scene.minMessages, max: cfg.scene.maxMessages })}>
        <Field>
          <div className="flex flex-col gap-0.5">
            <FieldLabel className="font-medium">{t('lit.set.model')}</FieldLabel>
            <p className="text-xs text-muted-foreground">{t('lit.set.modelHint')}</p>
          </div>
          <ModelPicker
            value={cfg.model}
            onChange={(v) => save({ model: v })}
            chatDefaultLabel={t('lit.sum.modelDefault')}
            ariaLabel={t('lit.set.model')}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          {sceneField('minMessages', { id: 'lit-scene-min', label: t('lit.set.sceneMin'), min: 1, max: 40 })}
          {sceneField('maxMessages', { id: 'lit-scene-max', label: t('lit.set.sceneMax'), min: 10, max: 200 })}
        </div>
      </SettingsBlock>

      <SettingsBlock tone="scene" icon={TreeStructure} title={t('lit.blk.arcs')} hint={t('lit.blk.arcsHint')} summary={cfg.arcMode === 'off' ? modeText : t('lit.sum.arcs', { mode: modeText, n: cfg.arcThreshold || 2 * cfg.budget })}>
        <Field>
          <FieldLabel htmlFor="lit-arc-mode" className="font-medium">{t('lit.set.arcMode')}</FieldLabel>
          <Select
            value={cfg.arcMode}
            onValueChange={(picked) => {
              const v = picked as LitConfig['arcMode']
              setCfg({ ...cfg, arcMode: v })
              save({ arcMode: v })
            }}
          >
            <SelectTrigger className="w-56 max-w-full max-md:data-[size=default]:h-10" id="lit-arc-mode"><SelectValue /></SelectTrigger>
            <SelectContent wide>
              <SelectItem value="ask">{t('lit.set.arcAsk')}</SelectItem>
              <SelectItem value="auto">{t('lit.set.arcAuto')}</SelectItem>
              <SelectItem value="off">{t('lit.set.arcOff')}</SelectItem>
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">{t(cfg.arcMode === 'off' ? 'lit.set.arcOffHint' : 'lit.set.arcHint')}</p>
        </Field>
        {cfg.arcMode !== 'off' && switchRow('lit-arc-when-needed', t('lit.set.arcWhenNeeded'), t('lit.set.arcWhenNeededHint'), cfg.arcsWhenNeeded !== false, (v) => save({ arcsWhenNeeded: v }))}
        <div className="grid gap-3 sm:grid-cols-2">
          {keyField('arcKeep', { id: 'lit-arc-keep', label: t('lit.set.arcKeep'), min: 1, max: 50 })}
          {keyField('arcThreshold', { id: 'lit-arc-threshold', label: t('lit.set.arcThreshold'), hint: t('lit.set.arcThresholdHint', { n: 2 * cfg.budget }), unit: t('lit.unit.tokens'), min: 0, max: 40000 })}
          {keyField('arcSizeMin', { id: 'lit-arc-size-min', label: t('lit.set.arcSizeMin'), min: 2, max: 20 })}
          {keyField('arcSizeMax', { id: 'lit-arc-size-max', label: t('lit.set.arcSizeMax'), min: 2, max: 30 })}
          {keyField('arcWords', { id: 'lit-arc-words', label: t('lit.set.arcWords'), unit: t('lit.unit.words'), min: 40, max: 400 })}
        </div>
      </SettingsBlock>

      <SettingsBlock tone="memory" icon={MagnifyingGlass} title={t('lit.blk.facts')} hint={t('lit.blk.factsHint')} summary={t('lit.sum.facts', { n: cfg.pinLimit })}>
        {keyField('pinLimit', { id: 'lit-pin-limit', label: t('lit.set.pinLimit'), min: 1, max: 20 })}
        {switchRow('lit-search-words', t('lit.set.searchWords'), t('lit.set.searchWordsHint'), cfg.searchWords !== false, (v) => save({ searchWords: v }))}
        <EmbedRow />
        {switchRow('lit-auto-embed', t('lit.set.autoEmbed'), t('lit.set.autoEmbedHint'), cfg.autoEmbed !== false, (v) => save({ autoEmbed: v }))}
      </SettingsBlock>

      <SettingsBlock tone="people" icon={Repeat} title={t('lit.blk.habits')} hint={t('lit.blk.habitsHint')} summary={cfg.habits !== false ? t('lit.sum.habits', { n: cfg.habitsEarnAfter ?? 2 }) : onOff(false)}>
        {switchRow('lit-habits', t('lit.set.habits'), t('lit.set.habitsHint'), cfg.habits !== false, (v) => save({ habits: v }))}
        {cfg.habits !== false && keyField('habitsEarnAfter', { id: 'lit-habits-after', label: t('lit.set.habitsAfter'), hint: t('lit.set.habitsAfterHint'), min: 1, max: 5, fallback: 2 })}
      </SettingsBlock>

      <SettingsBlock tone="people" icon={Quotes} title={t('lit.blk.recollections')} hint={t('lit.blk.recollectionsHint')} summary={onOff(cfg.recollections !== false)}>
        {switchRow('lit-recollections', t('lit.set.recollections'), t('lit.set.recollectionsHint'), cfg.recollections !== false, (v) => save({ recollections: v }))}
        {cfg.recollections !== false && keyField('recollectBudget', { id: 'lit-recollect-budget', label: t('lit.set.recollectBudget'), hint: t('lit.set.recollectBudgetHint'), unit: t('lit.unit.tokens'), min: 100, max: 1500, fallback: 300 })}
        {cfg.recollections !== false && keyField('recollectChars', { id: 'lit-recollect-chars', label: t('lit.set.recollectChars'), hint: t('lit.set.recollectCharsHint'), unit: t('lit.unit.chars'), min: 150, max: 1000, fallback: 300 })}
        {switchRow('lit-cast-knowledge', t('lit.set.castKnowledge'), t('lit.set.castKnowledgeHint'), cfg.castKnowledge !== false, (v) => save({ castKnowledge: v }))}
        {cfg.castKnowledge !== false && switchRow('lit-hidden-plan', t('lit.set.hiddenPlan'), t('lit.set.hiddenPlanHint'), cfg.hiddenPlan === true, (v) => save({ hiddenPlan: v }))}
        <Field>
          <FieldLabel htmlFor="lit-presence-cut" className="font-medium">{t('lit.set.presenceCut')}</FieldLabel>
          <Select
            value={cfg.presenceCut ?? 'groups'}
            onValueChange={(picked) => {
              const v = picked as 'groups' | 'all' | 'off'
              setCfg({ ...cfg, presenceCut: v })
              save({ presenceCut: v })
            }}
          >
            <SelectTrigger className="w-56 max-w-full max-md:data-[size=default]:h-10" id="lit-presence-cut"><SelectValue /></SelectTrigger>
            <SelectContent wide>
              <SelectItem value="groups">{t('lit.set.presenceGroups')}</SelectItem>
              <SelectItem value="all">{t('lit.set.presenceAll')}</SelectItem>
              <SelectItem value="off">{t('lit.set.presenceOff')}</SelectItem>
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">{t('lit.set.presenceCutHint')}</p>
        </Field>
        {switchRow('lit-remote-note', t('lit.set.remoteNote'), t('lit.set.remoteNoteHint'), cfg.remoteNote !== false, (v) => save({ remoteNote: v }))}
        {switchRow('lit-suspects', t('lit.set.suspects'), t('lit.set.suspectsHint'), cfg.suspects !== false, (v) => save({ suspects: v }))}
      </SettingsBlock>

      <SettingsBlock tone="plot" icon={Bell} title={t('lit.blk.notices')} hint={t('lit.blk.noticesHint')}>
        <NeedsYouSwitch kind="litopys" label="attn.set.litopys" hint="attn.set.litopysHint" />
        <NeedsYouSwitch kind="growth" label="attn.set.growth" hint="attn.set.growthHint" />
        <NeedsYouSwitch kind="habits" label="attn.set.habits" hint="attn.set.habitsHint" />
        <NeedsYouSwitch kind="quests" label="attn.set.quests" hint="attn.set.questsHint" />
        <NeedsYouSwitch kind="failed" label="attn.set.failed" hint="attn.set.failedHint" />
      </SettingsBlock>

      <SettingsBlock tone="scene" icon={TextT} title={t('lit.blk.texts')} hint={t('lit.blk.textsHint')} summary={changedTexts === null ? undefined : changedTexts === 0 ? t('lit.sum.textsDefault') : t('lit.sum.texts', { n: changedTexts, total: textKeys.length })}>
        {textField('chapter', t('lit.set.prompt'), 5)}
        {textField('arc', t('lit.set.arcPrompt'), 5)}
        {textField('summary', t('lit.set.summaryPrompt'), 5, t('lit.set.summaryPromptHint'))}
        {(['remembers', 'continues'] as const).map((key) => textField(key, t(`lit.set.${key}`), 3, t(`lit.set.${key}Hint`)))}
      </SettingsBlock>
    </div>
  )
}

/** Two or three choices, all visible at once (a select hides them). The chosen one takes the block's colour. */
function Segmented<T extends string>({ label, value, onChange, options, tone }: { label: string; value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; tone: Tone }) {
  const look = TONE[tone]
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1 rounded-md border border-border bg-muted p-0.5 text-sm">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn('min-h-10 flex-1 rounded border px-3 md:min-h-8', value === o.value ? cn(look.bar, look.text, 'font-semibold shadow-sm') : 'border-transparent text-muted-foreground hover:text-foreground')}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** A prompt's label, with "Restore default" while it differs from the default. */
function PromptLabel({ id, label, changed, onRestore }: { id: string; label: string; changed: boolean; onRestore: () => void }) {
  const t = useT()
  return (
    <div className="flex min-h-6 items-center justify-between gap-2">
      <FieldLabel htmlFor={id} className="font-medium">{label}</FieldLabel>
      {changed && (
        <Button variant="outline" size="sm" className={cn('h-6 text-xs max-md:h-10', MARK.warn)} onClick={onRestore}>
          {t('lit.set.reset')}
        </Button>
      )}
    </div>
  )
}

/**
 * Matching by meaning: its status, and where to set it up. The embeddings provider, key and model belong
 * to the shell (Settings > Memory, 0.9.5); an older engine without that link keeps the model field here.
 */
function EmbedRow() {
  const t = useT()
  const [embed, setEmbed] = useState<{ ok: boolean; via: string | null } | null>(null)
  const [embedModel, setEmbedModel] = useState('text-embedding-3-small')
  const linked = canOpenSettingsTab()
  useEffect(() => {
    void embedStatus().then(setEmbed)
    if (!linked) void embedConfig().then((c) => setEmbedModel(c.model))
  }, [linked])
  const chip = embed === null ? MARK.neutral : embed.ok ? MARK.good : MARK.warn
  return (
    <>
      <p className={cn('w-fit border px-2 py-0.5 text-xs', chip)} aria-live="polite">
        {embed === null ? t('lit.emb.checking')
          : embed.ok ? (embed.via ? t('lit.emb.okVia', { via: embed.via }) : t('lit.emb.ok'))
          : t('lit.emb.words')}
      </p>
      {linked ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" className="h-7 text-xs max-md:h-10" onClick={() => void openSettingsTab('memory').catch((e: unknown) => toast.error(String((e as Error).message ?? e)))}>
            {t('lit.emb.setup')}
          </Button>
          <span className="text-xs text-muted-foreground">{t('lit.emb.shared')}</span>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <Input
            value={embedModel}
            onChange={(e) => setEmbedModel(e.target.value)}
            onBlur={() => { if (embedModel.trim()) { void setEmbedConfig(embedModel.trim()).then(() => embedStatus(true).then(setEmbed)) } }}
            className="h-7 w-56 font-mono text-caption max-md:h-10"
            aria-label={t('lit.emb.modelLabel')}
          />
          <span className="text-xs text-muted-foreground">{t('lit.emb.model')}</span>
        </div>
      )}
    </>
  )
}
