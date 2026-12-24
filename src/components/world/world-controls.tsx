import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { BookOpen, Brain, Broom, Cards, Clock, DiceFive, EyeSlash, FilmSlate, GlobeHemisphereWest, Robot, Sparkle, UsersThree, Warning } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useConfirm } from '@/components/ui/confirm'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Fold } from '@/components/ui/fold'
import { Section, Chip } from '@/components/ui/section'
import { NumControl, Segmented, SettingRow } from '@/components/ui/setting-row'
import { SecretsCard } from '@/components/world/world-secrets'
import { FitCard, fitSummary, kindName } from '@/components/world/world-fit'
import { Switch } from '@/components/ui/switch'
import { TONES } from '@/components/ui/tone'
import { WorldTask } from './world-task'
import { DiceFields, LifeFields } from './dice-fields'
import { DiceLog } from './dice-log'
import { CastCard } from './world-cast'
import { CastDeckCard } from './world-cast-deck'
import { TidyCard } from './world-tidy'
import { LearningCard } from './world-memory'
import { MeanwhileTask } from './meanwhile-window'
import { WorldRecords } from './world-records'
import { SoFarTiles, type TileKey } from './world-so-far'
import { addsChips, checkSummary, eventLineKey, limitsSummary, scheduleChips, writesChips } from './world-summaries'
import { SoulModelPicker } from '@/components/dashboard/soul-model-picker'
import { useRelativeTime, useT } from '@/hooks/use-t'
import { cn } from '@/lib/utils'
import type { BookFilter } from '@/lib/world-records'
import { useApp } from '@/lib/store'
import { useWorldProfiles } from '@/lib/world-profiles'
import { WorldProfilePicker } from './world-profile-picker'
import { SaveWorldDialog } from './world-library'
import { NewWorldChatDialog, useChatCharacterId } from './world-new-chat'
import { DeckLine } from './world-start'
import { LayoutGrid, LayoutToolbar, useLayoutMode } from '@/components/ui/layout-grid'
import { canOpenModelSettings, openModelSettings } from '@/lib/shell-bridge'
import {
  formatK,
  formatMoney,
  formatSeconds,
  useWorldErrorText,
  NEEDS_CONNECTIONS,
  FROM_KEY,
} from './world-common'
import {
  isWorldKey,
  loadWorld,
  loadWorldScenario,
  refOf,
  refreshDice,
  readWholeChat,
  runWorld,
  saveWorldConfig,
  saveWorldSettings,
  setWorldOverride,
  useWorldLive,
  type WorldError,
  type WorldLevel,
  type WorldScenario,
  type WorldView,
} from '@/lib/world'
import type { MsgKey } from '@/lib/i18n'

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e))

const EVENT_LEVELS: WorldLevel[] = ['living', 'director', 'antagonist', 'anime', 'fanservice', 'chaos']

/** The DM's own words about its last run: the text colour, a left rule, four lines unless opened. */
function RunSummary({ text }: { text: string }) {
  const t = useT()
  const ref = useRef<HTMLParagraphElement>(null)
  const [open, setOpen] = useState(false)
  const [long, setLong] = useState(false)
  useLayoutEffect(() => {
    const el = ref.current
    if (el && !open) setLong(el.scrollHeight > el.clientHeight + 1)
  }, [text, open])
  return (
    <div className="border-l-2 border-primary/40 pl-3" data-testid="world-summary">
      <p ref={ref} className={cn('break-words text-body text-foreground', !open && 'line-clamp-4')}>{text}</p>
      {(long || open) && (
        <button type="button" className="mt-1 text-caption text-primary underline-offset-2 hover:underline max-md:min-h-10" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          {open ? t('world.summary.less') : t('world.summary.more')}
        </button>
      )}
    </div>
  )
}

export function WorldErrorCard({
  error,
  onRetry,
  onPickModel,
  busy,
  model,
  again = true,
  className,
}: {
  error: Pick<WorldError, 'code' | 'message' | 'details' | 'limit'>
  onRetry?: () => void
  onPickModel?: () => void
  busy?: boolean
  /** the model in force: "Open API connections" opens on its settings */
  model?: string | null
  /** the line about the same messages being read next time (a real run, not a test) */
  again?: boolean
  className?: string
}) {
  const t = useT()
  const text = useWorldErrorText()
  const [showDetails, setShowDetails] = useState(false)

  const openConnections = () => {
    if (!canOpenModelSettings()) {
      toast.info(t('world.connectionsHint'))
      return
    }
    void openModelSettings(model || null).catch(() => toast.info(t('world.connectionsHint')))
  }

  return (
    <div className={cn('rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm', className)}>
      <div className="flex items-start gap-2">
        <Warning className="size-5 shrink-0 text-destructive" aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="font-medium text-destructive">{t('world.err.title')}</p>
          <p className="break-words">{text(error)}</p>
          {again && <p className="text-caption text-muted-foreground">{t('world.err.again')}</p>}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {onRetry && (
          <Button variant="outline" size="sm" className="max-md:h-10" disabled={busy} onClick={onRetry}>
            {t('world.err.retry')}
          </Button>
        )}
        {onPickModel && (
          <Button variant="outline" size="sm" className="max-md:h-10" onClick={onPickModel}>
            {t('world.err.pickModel')}
          </Button>
        )}
        {NEEDS_CONNECTIONS.includes(error.code) && (
          <Button variant="outline" size="sm" className="max-md:h-10" onClick={openConnections}>
            {t('world.openConnections')}
          </Button>
        )}
        {error.details && (
          <Button
            variant="outline"
            size="sm"
            className="max-md:h-10"
            aria-expanded={showDetails}
            onClick={() => setShowDetails((v) => !v)}
          >
            {t('world.err.details')}
          </Button>
        )}
      </div>
      {showDetails && error.details && (
        <pre className="mt-3 max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-md border border-border bg-background p-2 font-mono text-caption">
          {error.details}
        </pre>
      )}
    </div>
  )
}

/** The square before a plain heading, in the tone's colour. */
function HeadingMark({ tone }: { tone: keyof typeof TONES }) {
  return <span aria-hidden="true" className={cn('size-2.5 shrink-0 rounded-sm', TONES[tone].square)} />
}

export function WorldControls({
  chatId,
  where,
  onOpenSettings,
  onNavigate,
}: {
  chatId: string
  where: 'sheet' | 'hub'
  onOpenSettings?: () => void
  /** called before the controls send the player elsewhere (the sheet closes itself) */
  onNavigate?: () => void
  wide?: boolean
}) {
  const t = useT()
  const overviewLayout = useLayoutMode('world.overview')
  const relativeTime = useRelativeTime()
  /** a saved world of the library (the World builder, #569): its own settings and counts, nothing that needs a chat or a run */
  const isWorld = isWorldKey(chatId)
  const view = useWorldLive((s) => s.views[chatId])
  const profiles = useWorldProfiles((s) => s.list)
  const running = useWorldLive((s) => !!s.running[chatId])
  const [missing, setMissing] = useState(false)
  // the world book dialog: open at a kind (a tile of "So far") or at All ("Look at the world"); null = closed
  const [book, setBook] = useState<{ kind: BookFilter } | null>(null)
  const [confirm, confirmDialog] = useConfirm()
  const [modelPickerOpen, setModelPickerOpen] = useState(false)
  const [saveOpen, setSaveOpen] = useState(false)
  const [newChatOpen, setNewChatOpen] = useState(false)
  const [own, setOwn] = useState<WorldScenario | null>(null)
  const chatTitle = useApp((s) => s.chats.find((c) => c.id === chatId)?.title ?? '')
  const chatCharId = useChatCharacterId(chatId)
  // the chat's own scenario: read again when the opening dialog closes
  const openingOpen = useApp((s) => !!s.worldOpening)
  const [modelOpen, setModelOpen] = useState(false)
  const [configureOpen, setConfigureOpen] = useState(false)

  const [reading, setReading] = useState(false)
  const [readDone, setReadDone] = useState(0)
  const [readTotal, setReadTotal] = useState(0)
  const stopReadRef = useRef(false)

  useEffect(() => {
    let live = true
    setMissing(false)
    setReading(false)
    setReadDone(0)
    setReadTotal(0)
    stopReadRef.current = false
    loadWorld(chatId)
      .then((v) => {
        if (!live) return
        setMissing(v === null)
      })
      .catch((e) => toast.error(errText(e)))
    return () => {
      live = false
      stopReadRef.current = true
    }
  }, [chatId])

  useEffect(() => {
    if (openingOpen || isWorld) return
    let live = true
    loadWorldScenario(chatId).then((r) => { if (live) setOwn(r.scenario) }).catch(() => {})
    return () => { live = false }
  }, [chatId, openingOpen, isWorld])

  if (missing) {
    return <p className="text-body text-muted-foreground">{t('world.missing')}</p>
  }
  if (!view) {
    return <p className="text-body text-muted-foreground">{t('chats.panel.loading')}</p>
  }

  const save = async (patch: Partial<WorldView['settings']>) => {
    try {
      await saveWorldSettings(chatId, patch)
    } catch (e) {
      toast.error(errText(e))
    }
  }

  const handleWorldTurn = async () => {
    const r = await runWorld(chatId, false)
    if (!r) return
    if (r.ok === false) toast.error(r.error || t('world.failed'))
    else if (r.skipped === 'nothing new') toast.info(t('world.nothingNew'))
    else if (r.skipped === 'explicit') toast.warning(t('world.explicitWait'))
    else toast.success(r.changes ? t('world.changed', { n: r.changes }) : t('world.unchanged'))
  }

  const startReadAll = async () => {
    if (reading) return
    stopReadRef.current = false
    const total = view.behind.runs
    setReadTotal(total)
    setReadDone(0)
    setReading(true)
    const { runs, error } = await readWholeChat(
      chatId,
      (_left, done) => setReadDone(done),
      () => stopReadRef.current,
    )
    setReading(false)
    if (error) toast.error(t('world.readFailed', { n: runs, message: error }))
    else if (stopReadRef.current) toast.info(t('world.readStopped', { n: runs }))
    else toast.success(t('world.readDone', { n: runs }))
    stopReadRef.current = false
  }

  const pickModel = async (ref: string) => {
    try {
      await saveWorldConfig({ model: ref })
      await loadWorld(chatId)
    } catch (e) {
      toast.error(errText(e))
    } finally {
      setModelPickerOpen(false)
    }
  }

  const clearModel = async () => {
    try {
      await saveWorldConfig({ model: '' })
      await loadWorld(chatId)
    } catch (e) {
      toast.error(errText(e))
    }
  }

  const useCardScenario = async () => {
    if (!(await confirm({ title: t('world.open.useCardTitle'), description: t('world.open.useCardWarn'), actionLabel: t('world.open.useCard'), destructive: false }))) return
    try {
      await setWorldOverride(chatId, { scenario: null })
      setOwn(null)
    } catch (e) {
      toast.error(errText(e))
    }
  }

  // the spoiler question lives in WorldRecords (useWorldBook): a played chat opens at once, a world built by Start before the story asks
  const openBook = (kind: TileKey | 'all' | 'deck') => setBook({ kind })

  const level = view.settings.level
  const on = level !== 'off'
  const levels = (view.ready ?? ['off', 'chronicler']) as WorldLevel[]
  const events = EVENT_LEVELS.includes(level)

  const inForce = profiles?.find((p) => p.id === view.profile)

  const profileSection = (
    <WorldProfilePicker
      on={isWorld || on}
      bare={isWorld}
      compact
      profileId={view.profile}
      ready={levels}
      onToggle={(v) => void save(v ? { profile: 'chronicler' } : { level: 'off' })}
      onPick={(id) => void save({ profile: id })}
      onEdit={(id) => {
        setConfigureOpen(false)
        onNavigate?.()
        useApp.getState().focusWorldProfile(id)
      }}
    />
  )

  // Card 1: when the DM runs. Off: dimmed, every control disabled (the reason is the note).
  const whenCard = (
    <Section
      variant="tinted"
      tone="sky"
      icon={Clock}
      id="when"
      title={t('world.card.when')}
      chips={isWorld ? scheduleChips(t, { everyN: view.settings.everyN, dueIn: 0 }).slice(0, 1) : scheduleChips(t, { everyN: view.settings.everyN, dueIn: view.dueIn })}
      dimmed={!on}
      note={on ? undefined : t('world.card.offWhen')}
    >
      {on && view.behind.messages > 0 && !reading && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-muted/50 px-4 py-3">
          <p className="min-w-0 text-caption text-muted-foreground">{t('world.behind', { n: view.behind.messages })}</p>
          <Button variant="outline" size="sm" className="max-md:h-10" disabled={reading} onClick={() => void startReadAll()}>
            {t('world.readAll', { k: view.behind.runs })}
          </Button>
        </div>
      )}

      {reading && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-muted/50 px-4 py-3">
          <p className="min-w-0 text-caption text-muted-foreground">
            {t('world.readProgress', {
              done: Math.min(readDone + 1, Math.max(readTotal, readDone + 1)),
              total: readTotal,
            })}
          </p>
          <Button
            variant="outline"
            size="sm"
            className="max-md:h-10"
            onClick={() => {
              stopReadRef.current = true
            }}
          >
            {t('world.readStop')}
          </Button>
        </div>
      )}

      <SettingRow
        label={t('world.everyN')}
        info={on && inForce ? t('world.profile.default', { n: inForce.defaults.everyN }) : undefined}
        status={isWorld ? undefined : on ? (view.dueIn > 0 ? t('world.dueIn', { n: view.dueIn }) : t('world.dueNow')) : t('world.offHint')}
      >
        <NumControl label={t('world.everyN')} value={view.settings.everyN} min={1} max={50} disabled={!on} onCommit={(n) => void save({ everyN: n })} />
      </SettingRow>

      {!isWorld && (
        <div className="px-4 py-3">
          <Button size="lg" className="w-full" onClick={() => void handleWorldTurn()} disabled={!on || running || reading}>
            <GlobeHemisphereWest className="size-4" aria-hidden="true" />
            {running ? t('world.running') : t('world.turn')}
          </Button>
          {!on && <p className="mt-2 text-caption text-muted-foreground">{t('world.turnOff')}</p>}
        </div>
      )}

      <SettingRow label={t('world.still')} info={view.sensor ? t('world.stillHint') : t('world.noSensor')}>
        <NumControl label={t('world.still')} value={view.settings.stagnation} min={0} max={50} disabled={!on || !view.sensor} onCommit={(n) => void save({ stagnation: n })} />
      </SettingRow>
      <SettingRow label={t('world.transition')} info={view.sensor ? t('world.transitionHint') : t('world.noSensor')}>
        <Switch checked={view.settings.onTransition} disabled={!on || !view.sensor} onCheckedChange={(v) => void save({ onTransition: v })} aria-label={t('world.transition')} />
      </SettingRow>
      <SettingRow label={t('world.place')} info={view.sensor ? t('world.placeHint') : t('world.noSensor')}>
        <Switch checked={view.settings.onPlace} disabled={!on || !view.sensor} onCheckedChange={(v) => void save({ onPlace: v })} aria-label={t('world.place')} />
      </SettingRow>
    </Section>
  )

  // Card 2: what the DM writes. Never dimmed: the sweep still writes records with the DM off.
  const writesCard = (
    <Section
      variant="tinted"
      tone="emerald"
      icon={BookOpen}
      id="writes"
      title={t('world.card.writes')}
      chips={writesChips(t, { recordsEveryN: view.settings.recordsEveryN, textMax: view.settings.textMax })}
    >
      <SettingRow label={t('world.recordsEvery')} info={t('world.recordsEveryHint')}>
        <NumControl label={t('world.recordsEvery')} value={view.settings.recordsEveryN} min={0} max={50} onCommit={(n) => void save({ recordsEveryN: n })} />
      </SettingRow>
      <SettingRow
        label={t('world.carry.from')}
        info={
          <>
            <p><strong className="text-foreground">{t('world.carry.sensor')}.</strong> {t('world.carry.sensorHint')}</p>
            <p><strong className="text-foreground">{t('world.carry.dm')}.</strong> {t('world.carry.dmHint')}</p>
            <p>{t('world.carry.next')}</p>
          </>
        }
      >
        <Segmented
          label={t('world.carry.label')}
          value={view.settings.carrySource ?? 'sensor'}
          options={[{ id: 'sensor', label: t('world.carry.sensor') }, { id: 'dm', label: t('world.carry.dm') }]}
          onChange={(v) => void save({ carrySource: v })}
        />
      </SettingRow>
      <Fold
        id="limits"
        title={t('world.fold.limits')}
        summary={limitsSummary(t, { textMax: view.settings.textMax, changesMax: view.settings.changesMax })}
        flat
      >
        <SettingRow label={t('world.textMax')} info={t('world.textMaxHint')}>
          <NumControl label={t('world.textMax')} value={view.settings.textMax} min={200} max={3000} step={100} onCommit={(n) => void save({ textMax: n })} />
        </SettingRow>
        <SettingRow label={t('world.changesMax')} info={t('world.changesMaxHint')}>
          <NumControl label={t('world.changesMax')} value={view.settings.changesMax} min={4} max={20} onCommit={(n) => void save({ changesMax: n })} />
        </SettingRow>
      </Fold>
    </Section>
  )

  const diceFields = view.dice && (
    <DiceFields
      mode={view.dice.mode}
      stat={view.dice.stat}
      chance={view.dice.chance}
      tilt={view.dice.tilt}
      pace={view.dice.pace}
      when={view.dice.when}
      fit={view.dice.fit}
      guard={view.dice.guard}
      show={view.settings.diceShow}
      disabled={!on}
      onShow={(v) => void save({ diceShow: v }).then(() => refreshDice(chatId, true))}
      onChange={(p) => void save(p).then(() => refreshDice(chatId, true))}
    >
      {!isWorld && <DiceLog chatId={chatId} />}
    </DiceFields>
  )

  // Card 3: events and dice. Shown at an event level, and (dimmed) while the DM is off; hidden at a level without events.
  const addsCard = (events || !on) && (
    <Section
      variant="tinted"
      tone="violet"
      icon={Sparkle}
      id="adds"
      title={t('world.card.adds')}
      chips={addsChips(t, { insert: view.settings.insert, pause: view.pause, life: view.dice?.life })}
      dimmed={!on}
      note={on ? undefined : t('world.card.offAdds')}
    >
      <SettingRow label={t('world.insert')} info={t('world.insertHint')}>
        <Switch checked={view.settings.insert} disabled={!on} onCheckedChange={(v) => void save({ insert: v })} aria-label={t('world.insert')} />
      </SettingRow>
      {view.breather !== undefined && (
        <SettingRow label={t('world.opt.breather')} info={t('world.opt.breatherHint')}>
          <NumControl label={t('world.opt.breather')} value={view.breather} min={0} max={20} disabled={!on} onCommit={(n) => void save({ breather: n })} />
        </SettingRow>
      )}
      {view.dice && (
        <LifeFields
          life={view.dice.life}
          show={view.settings.lifeShow ? view.settings.lifeShow === 'on' : view.settings.diceShow}
          disabled={!on}
          onLife={(n) => void save({ diceLife: n })}
          onShow={isWorld ? undefined : (v) => void save({ lifeShow: v }).then(() => refreshDice(chatId, true))}
        />
      )}
      {view.leadUp !== undefined && (
        <>
          <SettingRow label={t('world.opt.lead')} info={t('world.opt.leadHint')}>
            <Switch checked={view.leadUp} disabled={!on} onCheckedChange={(v) => void save({ leadUp: v })} aria-label={t('world.opt.lead')} />
          </SettingRow>
          {!isWorld && (
            <SettingRow label={t('world.lead.show')} info={t('world.lead.showHint')}>
              <Switch checked={view.settings.leadShow === true} disabled={!on} onCheckedChange={(v) => void save({ leadShow: v }).then(() => refreshDice(chatId, true))} aria-label={t('world.lead.show')} />
            </SettingRow>
          )}
        </>
      )}
    </Section>
  )

  // Scene and story: how large an event this scene can carry, the kind of the scene and the type of the story; an older plugin has no such view
  const fitCard = !isWorld && view.fit && <FitCard chatId={chatId} view={{ ...view, fit: view.fit }} save={save} on={on} />
  // the scene now in the DM's words: its kind when the Dashboard or the player named it, else the older, rougher direction
  const sceneNow = view.fit?.kind ? kindName(t, view.fit.kind) : view.direction ? t(`world.dir.${view.direction}` as MsgKey) : ''

  // Secret threads (#545): at the event levels, like the card above; an older plugin has no such view
  const secretsCard = !isWorld && (events || !on) && view.secrets && <SecretsCard chatId={chatId} view={view} save={save} on={on} />

  // Card 4: people coming back (#424). Every level has it; the DM off dims it.
  const castCard = <CastCard chatId={chatId} view={view} save={save} on={on} />

  // Card 5: the cast deck of new people (#424, step 4): the switch, the cards left, "Add new people now" and the log of every draw and refill
  const deckCard = <CastDeckCard chatId={chatId} view={view} save={save} on={on} />

  // Card 6: tidying the book (#424, step 3): things that played out go to the Archive by code; the switch, "Tidy now" and the log
  const tidyCard = !isWorld && <TidyCard chatId={chatId} view={view} save={save} on={on} />

  // Card 7: what the DM learns (#425): the switch, the things lever, the rules in force, a way to Memory and the log of every proposal and answer
  const learnCard = !isWorld && <LearningCard chatId={chatId} view={view} save={save} on={on} onNavigate={onNavigate} />

  // Card 8: Meanwhile (#449): people off screen act between scenes. Its own switch for all chats; the DM being off does not dim it.
  // The World page has it one level higher, beside Places
  const meanwhileCard = !isWorld && where !== 'hub' && <MeanwhileTask chatId={chatId} />

  const soFarSection = (
    <section className="flex flex-col gap-3" aria-live="polite">
      <h3 className="flex items-center gap-2 text-heading font-semibold">
        <HeadingMark tone="sky" />
        {t('world.status')}
      </h3>
      <SoFarTiles kinds={view.kinds} notes={view.notes} archive={view.archive} cast={view.cast} fronts={events ? view.fronts : undefined} runs={view.usage.runs} onOpen={openBook} />
      {(sceneNow || (events && view.eventWaiting)) && (
        <div className="flex flex-wrap gap-1.5">
          {sceneNow && <Chip tone="sky">{t('world.direction', { d: sceneNow })}</Chip>}
          {events && view.eventWaiting && <Chip tone="amber">{t(eventLineKey(view))}</Chip>}
        </div>
      )}
      {isWorld ? null : view.lastRunAt ? (
        <div className="flex flex-col gap-2" data-testid="world-last-run">
          <div className="flex flex-col gap-0.5">
            <p className="text-caption text-muted-foreground">{t('world.lastRun', { when: relativeTime(view.lastRunAt) })}</p>
            {view.lastRun?.usage && (
              <p className="text-caption text-muted-foreground">
                {t('world.usage.last', {
                  in: formatK(view.lastRun.usage.input),
                  out: formatK(view.lastRun.usage.output),
                  cost: view.lastRun.usage.cost > 0 ? ` · ${formatMoney(view.lastRun.usage.cost)}` : '',
                  sec: formatSeconds(view.lastRun.ms),
                })}
              </p>
            )}
          </div>
          {view.lastSummary && <RunSummary text={view.lastSummary} />}
        </div>
      ) : (
        <p className="text-caption text-muted-foreground">{t('world.neverRan')}</p>
      )}
      {view.usage.runs > 0 && (
        <p className="text-caption text-muted-foreground">
          {t('world.usage.total', { runs: view.usage.runs, tokens: formatK(view.usage.input + view.usage.output) })}
        </p>
      )}

      <DeckLine chatId={chatId} view={view} where="overview" onOpen={() => openBook('deck')} />
      {own && (
        <Card variant="padded" className="flex-row flex-wrap items-center gap-2 p-3" data-testid="own-scenario">
          <span className="min-w-0 flex-1 text-body">{t('world.open.own')}</span>
          <Button variant="outline" size="sm" className="max-md:h-10" onClick={() => useApp.getState().openWorldOpening(chatId, false)}>{t('world.open.edit')}</Button>
          <Button variant="ghost" size="sm" className="max-md:h-10" onClick={() => void useCardScenario()}>{t('world.open.useCard')}</Button>
        </Card>
      )}
      <div className="flex flex-wrap gap-2">
        {view.records + view.archive > 0 && (
          <Button variant="ghost" size="sm" className="max-md:h-10" onClick={() => openBook('all')} data-testid="look-at-world">
            {t('world.peek')}
          </Button>
        )}
      </div>
      {!isWorld && <p className="text-caption text-muted-foreground">{t('world.hidden')}</p>}
    </section>
  )

  const modelSection = isWorld ? null : (
    <section id={`world-model-${where}`} className="flex flex-col gap-3">
      <h3 className="flex items-center gap-2 text-heading font-semibold">
        <HeadingMark tone="slate" />
        {t('world.model')}
      </h3>
      <Card variant="padded" className="gap-1 py-3">
        <span className="text-caption text-muted-foreground">{t('world.modelNow')}</span>
        <span className="break-all font-mono text-caption">{view.play?.model || t('world.chatModel')}</span>
        {view.play && <span className="text-caption text-muted-foreground">{t(FROM_KEY[view.play.from])}</span>}
      </Card>
      {where === 'sheet' ? (
        <div className="flex flex-wrap items-center gap-2">
          <SoulModelPicker
            label={t('dash.set.chooseModel')}
            open={modelPickerOpen}
            onOpenChange={setModelPickerOpen}
            onPick={(ref) => void pickModel(ref)}
          />
          {view.play?.from === 'world' && (
            <Button size="sm" variant="ghost" className="max-md:h-10" onClick={() => void clearModel()}>
              {t('dash.set.useChatModel')}
            </Button>
          )}
        </div>
      ) : (
        <Button variant="outline" size="sm" className="self-start max-md:h-10" onClick={() => onOpenSettings?.()}>
          {t('world.settings.open')}
        </Button>
      )}
      <p className="text-caption text-muted-foreground">{t('world.modelHint')}</p>
    </section>
  )

  const errorCard = view.lastError && (
    <WorldErrorCard
      error={view.lastError}
      model={view.play?.model}
      busy={running || reading}
      onRetry={() => void handleWorldTurn()}
      onPickModel={() => {
        if (where === 'sheet') {
          setModelOpen(true)
          setModelPickerOpen(true)
        } else {
          onOpenSettings?.()
        }
      }}
    />
  )

  // Keep the chat overview compact. The full World hub still presents the controls inline.
  const enabled = (value: boolean) => t(value ? 'world.sum.on' : 'world.sum.off')
  const count = view.settings.secrets ?? 0
  const every = view.settings.hintEvery ?? 6
  const schedule = reading
    ? t('world.readProgress', { done: readDone + 1, total: readTotal })
    : running ? t('world.running') : !on ? enabled(false) : scheduleChips(t, { everyN: view.settings.everyN, dueIn: view.dueIn }).join(' · ')
  const tasks = (
    <>
      {profileSection}
      <div className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3" data-testid="world-tasks">
        <WorldTask title={t('world.card.when')} icon={Clock} tone="sky" summary={schedule}>
          {whenCard}
        </WorldTask>
        {fitCard && (
          <WorldTask title={t('world.fit.title')} icon={FilmSlate} tone="teal" testid="world-fit" summary={fitSummary(t, view.fit) ?? t('world.fit.unknown')}>
            {fitCard}
          </WorldTask>
        )}
        <WorldTask title={t('world.card.writes')} icon={BookOpen} tone="emerald" summary={writesChips(t, { recordsEveryN: view.settings.recordsEveryN, textMax: view.settings.textMax }).join(' · ')}>
          {writesCard}
        </WorldTask>
        {addsCard && (
          <WorldTask title={t('world.card.adds')} icon={Sparkle} tone="violet" summary={on ? addsChips(t, { insert: view.settings.insert, pause: view.pause, life: view.dice?.life }).join(' · ') : enabled(false)}>
            {addsCard}
          </WorldTask>
        )}
        {addsCard && view.dice && (
          <WorldTask title={t('world.opt.dice')} icon={DiceFive} tone="amber" testid="world-check" summary={on ? checkSummary(t, view.dice) : enabled(false)}>
            <Card className="gap-0 py-0">{diceFields}</Card>
          </WorldTask>
        )}
        {secretsCard && (
          <WorldTask title={t('world.secret.title')} icon={EyeSlash} tone="sky" summary={count ? t(every ? 'world.secret.chip' : 'world.secret.chipEvents', { n: count, every }) : t('world.secret.off')}>
            {secretsCard}
          </WorldTask>
        )}
        <WorldTask title={t('world.card.cast')} icon={UsersThree} tone="pink" summary={t(`world.cast.freq.${view.settings.cast}` as MsgKey)}>
          {castCard}
        </WorldTask>
        <WorldTask title={t('world.card.deck')} icon={Cards} tone="emerald" summary={view.settings.castDeck ? t('world.castdeck.left', { n: view.cast }) : enabled(false)}>
          {deckCard}
        </WorldTask>
        {tidyCard && (
          <WorldTask title={t('world.tidy.title')} icon={Broom} tone="amber" summary={enabled(view.settings.tidy !== false)}>
            {tidyCard}
          </WorldTask>
        )}
        {learnCard && (
          <WorldTask title={t('world.learn.title')} icon={Brain} tone="violet" summary={view.learn?.waiting ? t('world.learn.waiting') : enabled(view.settings.learn !== false)}>
            {learnCard}
          </WorldTask>
        )}
        {meanwhileCard}
        <WorldTask title={t('world.status')} icon={GlobeHemisphereWest} tone="teal" summary={view.usage.runs ? t('world.usage.total', { runs: view.usage.runs, tokens: formatK(view.usage.input + view.usage.output) }) : t('world.neverRan')}>
          {soFarSection}
        </WorldTask>
        {modelSection && (
          <WorldTask
            title={t('world.model')}
            icon={Robot}
            tone="slate"
            summary={view.play?.model || t('world.chatModel')}
            open={modelOpen}
            onOpenChange={(value) => {
              if (!value) setModelPickerOpen(false)
              setModelOpen(value)
            }}
          >
            {modelSection}
          </WorldTask>
        )}
      </div>
    </>
  )

  const hubOverview = where === 'hub' && (
    <div className="flex flex-col gap-3" data-testid="world-hub-overview">
      <div className="flex justify-end"><LayoutToolbar mode={overviewLayout} /></div>
      <LayoutGrid mode={overviewLayout} items={[
        { id: 'summary', label: t('world.tab.overview'), span: 3, content: <Card variant="padded" className="h-full gap-4 border-sky-500/30">
        <div className="flex flex-wrap items-start justify-between gap-3 max-md:flex-col">
          <div className="min-w-40 flex-1">
            <p className="text-caption font-medium text-muted-foreground">{t(isWorld ? 'world.overview.savedLabel' : 'world.overview.chatLabel')}</p>
            <h2 className="mt-1 text-heading font-semibold">{inForce && !inForce.builtIn && on ? inForce.name : t(('world.level.' + level) as MsgKey)}</h2>
            {!isWorld && on && <p className="mt-1 text-caption text-muted-foreground">{schedule}</p>}
            {sceneNow && <p className="mt-1 text-body text-muted-foreground">{t('world.direction', { d: sceneNow })}</p>}
            {events && view.eventWaiting && <p className="mt-1 text-body text-muted-foreground">{t(eventLineKey(view))}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            {!isWorld && <Button onClick={() => void handleWorldTurn()} disabled={!on || running || reading} className="max-md:min-h-11">{running ? t('world.running') : t('world.turn')}</Button>}
            {!isWorld && view.records > 0 && <Button variant="tonal" onClick={() => setSaveOpen(true)} data-testid="save-world">{t('world.save.btn')}</Button>}
            {!isWorld && view.records > 0 && <Button variant="outline" onClick={() => setNewChatOpen(true)} data-testid="overview-new-chat">{t('world.newchat.btn')}</Button>}
          </div>
        </div>
        <SoFarTiles kinds={view.kinds} notes={view.notes} archive={view.archive} cast={view.cast} fronts={events ? view.fronts : undefined} runs={view.usage.runs} onOpen={openBook} />
        {!isWorld && view.lastSummary && <RunSummary text={view.lastSummary} />}
        {isWorld && <p className="text-caption text-muted-foreground">{t('world.overview.startingConditions')}</p>}
        </Card> },
        { id: 'actions', label: t('world.overview.configure'), span: 1, content: <div className="flex h-full flex-col items-start gap-2 rounded-xl border border-border bg-card p-4">
        <Button variant="outline" onClick={() => setConfigureOpen(true)} data-testid="world-configure">{t('world.overview.configure')}</Button>
        {view.records + view.archive > 0 && <Button variant="ghost" onClick={() => openBook('all')}>{t('world.peek')}</Button>}
        </div> },
      ]} />
      <Dialog open={configureOpen} onOpenChange={setConfigureOpen}>
        <DialogContent className="flex max-h-[90dvh] flex-col gap-3 overflow-y-auto sm:max-w-4xl max-md:inset-0 max-md:h-dvh max-md:max-h-dvh max-md:w-full max-md:max-w-none max-md:translate-x-0 max-md:translate-y-0 max-md:rounded-none">
          <DialogHeader><DialogTitle>{t('world.overview.configure')}</DialogTitle><DialogDescription>{t(isWorld ? 'world.overview.savedLabel' : 'world.overview.chatLabel')}</DialogDescription></DialogHeader>
          <div className="flex min-w-0 flex-col gap-3">{tasks}</div>
        </DialogContent>
      </Dialog>
    </div>
  )

  return (
    <>
      <div className={cn('flex flex-col', where === 'sheet' ? 'gap-3' : 'gap-5')}>
        {errorCard}
        {where === 'hub' ? hubOverview : tasks}
      </div>
      {confirmDialog}
      <SaveWorldDialog open={saveOpen} onOpenChange={setSaveOpen} chatId={chatId} defaultName={chatTitle} />
      <NewWorldChatDialog
        open={newChatOpen}
        onOpenChange={setNewChatOpen}
        source={{ fromChatId: chatId }}
        defaultCharId={chatCharId}
        onCreate={onNavigate}
      />
      <Dialog open={book !== null} onOpenChange={(o) => { if (!o) setBook(null) }}>
        <DialogContent className="flex max-h-[85vh] flex-col gap-3 overflow-y-auto sm:max-w-4xl max-md:top-0 max-md:left-0 max-md:h-dvh max-md:max-h-dvh max-md:w-full max-md:max-w-none max-md:translate-x-0 max-md:translate-y-0 max-md:rounded-none max-md:ring-0" data-testid="world-book-dialog">
          <DialogHeader>
            <DialogTitle>{t('world.book.title')}</DialogTitle>
            {/* the list below has its own lead line; this one is for screen readers */}
            <DialogDescription className="sr-only">{t('world.book.lead')}</DialogDescription>
          </DialogHeader>
          {where === 'sheet' && (
            <Button variant="ghost" size="sm" className="self-start max-md:h-10" onClick={() => { setBook(null); onNavigate?.(); useApp.getState().focusWorldChat(chatId) }} data-testid="book-open-world">
              {t('world.book.openWorld')}
            </Button>
          )}
          {book && <WorldRecords wref={refOf(chatId)} initialKind={book.kind} gated={!isWorld} />}
        </DialogContent>
      </Dialog>
    </>
  )
}
