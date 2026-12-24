import { useEffect, useState } from 'react'
import { ArrowClockwise, ArrowsIn, ArrowsOut, Flag, PushPin, GearSix, GlobeHemisphereWest, Heart, Star, UsersThree, X } from '@phosphor-icons/react'
import { PlaceHelp } from '@/components/guide/place-help'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Constellation } from './constellation'
import { HostilityBar, SignedBar } from './dash-bars'
import { Notebook } from './dash-notebook'
import { JournalBox } from './dash-journal'
import { StatChart, StoryList } from './dash-history'
import { EventList } from './dash-events'
import { cn } from '@/lib/utils'
import { BANDS, canEditNotes, journalOf, sortedThreads, type DashView } from '@/lib/dashboard'
import { DISPOSITION, type DispositionStat } from '@/lib/soul'
import { useT } from '@/hooks/use-t'
import { CarriedBanner } from './dash-carried'
import { AgeText, AvatarButton, AvatarImg, BandMark, bandTextClass, Box, ChangeBadge, CLASS_MARK, FooterLine, LiveDot, MARK, Notices, SceneBlock, useTx, GOLD_TEXT } from './dash-common'
import { HereCard, KnowsLine, MoodCard, OutfitCard } from './dash-cards'
import { personChanges, sceneChanges, tally } from '@/lib/dash-changes'
import type { WorldHere } from '@/lib/world'
import { ThreadList } from './dash-threads'
import { ManagePerson, PutBackButton, SuggestCallout } from './dash-merge'
import { useGuidePlace } from '@/components/guide/place'
import { DashRelations } from './dash-relations'
import { AgendaBox, leadPlanText } from './dash-agenda'
import { AgreementsBox } from './dash-agreements'
import { MeanwhileBox } from './dash-meanwhile'
import { PinPicker, type useStripPins } from './dash-pins'
import { LayoutGrid, LayoutToolbar, useLayoutMode } from '@/components/ui/layout-grid'

export function DashWide({ pinState, chatId, notebookSignal, view, here, focus, onFocus, onRefresh, onReload, refreshing, onSettings, onClose, onWorld, fullscreen, onFullscreen, now, avatars, onPortrait, userName }: {
  pinState: ReturnType<typeof useStripPins>
  chatId: string
  /** changes each time the strip's note chips ask for the notebook: scroll it into view */
  notebookSignal?: number
  view: DashView
  here: WorldHere | null
  focus: string
  onFocus: (name: string) => void
  onRefresh: () => void
  /** read the state and the World DM's records again */
  onReload: () => void
  refreshing: boolean
  onSettings: () => void
  onClose: () => void
  /** close the dashboard and open this chat's World section */
  onWorld: () => void
  fullscreen: boolean
  onFullscreen: (on: boolean) => void
  now: number
  avatars: Record<string, string | undefined>
  /** opens the portrait dialog for a name (a click on the focused character's avatar) */
  onPortrait?: (name: string) => void
  userName: string
}) {
  const t = useT()
  const tx = useTx()
  const char = view.chars[focus]
  const [picking, setPicking] = useState(false)
  const [chartStat, setChartStat] = useState<DispositionStat>('trust')
  const mode = useLayoutMode('dashboard.full.v3')
  useGuidePlace('dashboard')
  useEffect(() => {
    if (!notebookSignal) return
    const el = document.getElementById('dash-notebook')
    el?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    el?.focus({ preventScroll: true })
  }, [notebookSignal])
  if (!char) return null

  const fullChars = view.order.filter((n) => view.chars[n] && (!view.chars[n].compact || view.present.includes(n)))
  const others = view.order.filter((n) => n !== focus && view.chars[n])
  const present = view.order.filter((n) => view.present.includes(n) && view.chars[n])
  const constName = tx('dash.const', char.constellation)
  const band = view.clock?.band ?? null
  const mine = personChanges(focus, char, here)
  const statCount = tally(mine.filter((c) => c.kind === 'fell' || c.kind === 'rose'))
  const scene = sceneChanges(view, here)
  const bandIdx = band ? (BANDS as readonly string[]).indexOf(band) : -1

  return (
    <div className="flex h-full min-w-0 flex-col overflow-y-auto">
      <div className="sticky top-0 z-10 flex shrink-0 flex-wrap items-center gap-2 border-b border-border bg-card px-4 py-2">
        <div className="flex min-w-0 flex-1 basis-72 flex-wrap gap-1.5">
          {fullChars.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => onFocus(n)}
              className={cn(
                'relative rounded-none border px-2.5 py-1 whitespace-nowrap font-heading text-[13px] transition-colors max-md:min-h-10',
                n === focus ? 'border-cta bg-cta/15 text-foreground' : 'border-border text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              {n}
              <span className="ml-1.5 text-caption opacity-70">{t(`soul.class.${view.chars[n].cls}`)}</span>
              {n !== focus && <ChangeBadge count={tally(personChanges(n, view.chars[n], here))} className="absolute -top-1.5 -right-1.5" />}
            </button>
          ))}
        </div>
        <span className="flex items-center gap-1.5 whitespace-nowrap font-mono text-caption text-muted-foreground">
          <LiveDot at={view.at} now={now} />
          <AgeText at={view.at} now={now} />
        </span>
        <Button variant="ghost" size="icon-sm" onClick={onRefresh} disabled={refreshing} aria-label={t('dash.refresh')} title={t('dash.refresh')} className="rounded-none">
          <ArrowClockwise className={cn(refreshing && 'animate-spin')} />
        </Button>
        <Button variant="outline" size="sm" className="rounded-none" aria-expanded={picking} onClick={() => setPicking(!picking)}>
          <PushPin weight={picking ? 'fill' : 'regular'} />
          {t('dash.strip.pins')}
        </Button>
        <LayoutToolbar mode={mode} />
        <Button variant="ghost" onClick={onWorld} aria-label={t('dash.world.open')} title={t('dash.world.open')} className="rounded-none max-md:size-10" data-testid="dash-world">
          <GlobeHemisphereWest aria-hidden="true" />
          <span className="max-sm:sr-only">{t('dash.world')}</span>
        </Button>
        <Button variant="ghost" size="icon-sm" onClick={() => onFullscreen(!fullscreen)} aria-label={fullscreen ? t('dash.full.exit') : t('dash.full.enter')} aria-pressed={fullscreen} title={fullscreen ? t('dash.full.exit') : t('dash.full.enter')} className="rounded-none max-md:size-10" data-testid="dash-fullscreen">
          {fullscreen ? <ArrowsIn /> : <ArrowsOut />}
        </Button>
        <PlaceHelp place="dashboard" className="rounded-none" />
        <Button data-guide="dash.settings" variant="ghost" size="icon-sm" onClick={onSettings} aria-label={t('dash.set.open')} title={t('dash.set.open')} className="rounded-none">
          <GearSix />
        </Button>
        <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label={t('dash.close')} title={t('dash.close')} className="rounded-none max-md:size-10">
          <X />
        </Button>
      </div>

      {picking && <PinPicker {...pinState} />}
      <div className="flex flex-col gap-3 p-4">
        <LayoutGrid mode={mode} columns={24} items={[
          { id: 'scene', label: t('dash.tab.here'), span: 24, content: <>
        <CarriedBanner chatId={chatId} inherit={view.inherit} />
        {(view.clock || here) && (
          <Box>
            <div className="grid grid-cols-1 gap-x-6 gap-y-3 min-[900px]:grid-cols-[minmax(0,1.1fr)_minmax(0,1.2fr)_minmax(0,1fr)]">
              <div className="min-w-0">
                <SceneBlock clock={view.clock} prev={view.prevClock} calendar={view.calendar} weatherSize={48} />
              </div>
              <div className="flex min-w-0 flex-col gap-3">
                <div className="flex flex-wrap gap-0.5">
                  {BANDS.map((b, i) => (
                    <span
                      key={b}
                      className={cn(
                        'border-b-2 px-2 py-0.5 font-heading text-[12px]',
                        b === band ? cn('border-cta bg-accent', bandTextClass(b)) : i < bandIdx ? 'border-border text-muted-foreground' : 'border-transparent text-muted-foreground/60',
                      )}
                    >
                      <BandMark band={b} className={cn('mr-1', b !== band && 'opacity-60')} />
                      {tx('dash.band', b)}
                    </span>
                  ))}
                </div>
                {present.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {present.map((n) => (
                      <AvatarButton key={n} name={n} url={avatars[n]} onFocus={onFocus} focused={n === focus} onPortrait={onPortrait} />
                    ))}
                  </div>
                )}
              </div>
              <HereCard here={here} scenePlace={view.clock?.place} chatId={chatId} onReload={onReload} count={tally(scene.filter((c) => c.tab === 'here'))} />
            </div>
          </Box>
        )}

        <SuggestCallout focus={focus} />
          </> },
          { id: 'meanwhile', label: t('world.mw.title'), span: 24, minSpan: 6, content: <MeanwhileBox chatId={chatId} events={2} /> },
          { id: 'constellation', label: t('dash.tab.constellation'), span: 8, minSpan: 6, content: <Box data-guide="dash.constellation" title={t('dash.tab.constellation')} tone="people" icon={Star} count={statCount}>
            <div className="flex flex-col items-center gap-1 px-10 pt-2">
              <Constellation stats={char.stats} prevStats={char.prev?.stats} id={char.constellation} prevId={char.prevConstellation} size={250} labels />
              <div className={cn('font-heading text-xl', GOLD_TEXT)}>{constName}</div>
              <div className="text-center text-xs text-muted-foreground">{tx('dash.constLine', char.constellation)}</div>
              <div data-guide="dash.familiarity"><KnowsLine char={char} className="text-center" /></div>
              <div className="text-center text-caption text-muted-foreground/80">{t('dash.const.legend')}</div>
              {char.prevConstellation && char.prevConstellation !== char.constellation && (
                <div className="text-caption text-muted-foreground">{t('dash.trace', { name: tx('dash.const', char.prevConstellation) })}</div>
              )}
            </div>
          </Box> },
          { id: 'attitude', label: t('dash.attitude'), span: 8, minSpan: 6, content: <div className="flex min-w-0 flex-col gap-3">
            <Box data-guide="dash.attitude" title={t('dash.attitude')} tone="people" icon={Heart} count={statCount} right={<ManagePerson name={focus} avatars={avatars} />}>
              <div className="flex flex-col gap-2.5">
                <div>
                  <Badge variant="outline" className={cn('rounded-none text-caption', MARK[CLASS_MARK[char.cls] ?? 'neutral'])}>{t(`soul.class.${char.cls}`)}</Badge>
                </div>
                {DISPOSITION.map((stat) => (
                  <SignedBar key={stat} stat={stat} value={char.stats[stat]} prev={char.prev?.stats[stat]} tier />
                ))}
                {char.cls === 'hostile' && char.hostility !== null && <HostilityBar value={char.hostility} />}
              </div>
            </Box>

          </div> },
          { id: 'mood', label: t('dash.mood'), span: 8, minSpan: 6, content: <div className="flex min-w-0 flex-col gap-3">
            <MoodCard char={char} count={tally(mine.filter((c) => c.kind === 'mood'))} />

          </div> },
          { id: 'relations', label: t('dash.pair.title'), span: 8, minSpan: 6, content: <DashRelations view={view} chatId={chatId} focus={focus} avatars={avatars} onReload={onReload} fullscreen={fullscreen} /> },
          { id: 'outfit', label: t('dash.outfit.title'), span: 16, minSpan: 6, content: <OutfitCard name={focus} char={char} here={here} chatId={chatId} onReload={onReload} count={tally(mine.filter((c) => c.kind === 'carry'))} /> },
          { id: 'events', label: t('dash.changed'), span: 12, minSpan: 6, content: <EventList events={view.events} userName={userName} compact /> },
          { id: 'story', label: t('dash.story'), span: 12, minSpan: 6, content: <StoryList char={char} compact /> },
          { id: 'turns', label: t('dash.chart'), span: 24, minSpan: 6, content: <StatChart char={char} stat={chartStat} onStat={setChartStat} /> },
          { id: 'notebook', label: t('dash.notebook', { name: focus }), span: 12, minSpan: 6, content: <Notebook id="dash-notebook" compact className="scroll-mt-16" name={focus} char={char} userName={userName} /> },
          { id: 'journal', label: t('dash.journal', { name: focus }), span: 12, minSpan: 6, content: <JournalBox chatId={chatId} name={focus} char={char} turn={view.turn} journal={journalOf(view)} wants={leadPlanText(view, focus)} /> },
          { id: 'threads', label: t('dash.threads'), span: 12, minSpan: 6, content: <Box data-guide="dash.threads" title={t('dash.threads')} tone="plot" icon={Flag} count={tally(scene.filter((c) => c.tab === 'quests'))}>
            <ThreadList threads={sortedThreads(view.threads)} editable={canEditNotes(view)} canAdd maxOpen={view.maxThreads} limits={view.limits} proposals={view.proposals} />
          </Box> },
          { id: 'plans', label: t('dash.plans'), span: 12, minSpan: 6, content: <AgendaBox view={view} chatId={chatId} focus={focus} onReload={onReload} /> },
          ...(view.agreements && (view.agreements.on || view.agreements.list.length > 0) ? [{ id: 'agreements', label: t('dash.agree'), span: 12, minSpan: 6, content: <AgreementsBox view={view} chatId={chatId} onReload={onReload} /> }] : []),
          { id: 'ensemble', label: t('dash.ensemble'), span: 24, minSpan: 6, content:
            <Box title={t('dash.ensemble')} tone="people" icon={UsersThree}>
              {others.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('dash.ensemble.none')}</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {others.map((n) => {
                    const c = view.chars[n]
                    const body = (
                      <>
                        <AvatarImg name={n} url={avatars[n]} className="size-8" />
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                            <span className="truncate font-heading text-[13px]">{n}</span>
                            <span className="text-caption text-muted-foreground">{t(`soul.class.${c.cls}`)}</span>
                            {!view.present.includes(n) && <span className="text-caption text-muted-foreground">{t('dash.absent')}</span>}
                            {!c.rated && <span className="text-caption text-muted-foreground">{t('dash.unrated')}</span>}
                          </span>
                          <span className={cn('text-[12px]', GOLD_TEXT)}>{tx('dash.const', c.constellation)}</span>
                        </span>
                        {c.cls === 'hostile' && c.hostility !== null && <HostilityBar value={c.hostility} className="w-28 shrink-0 [&>div:first-child]:hidden" />}
                        <ChangeBadge count={tally(personChanges(n, c, here))} />
                      </>
                    )
                    const row = 'flex w-full min-w-0 items-center gap-2.5 border border-border bg-background/40 px-2 py-1.5 text-left'
                    const away = !view.present.includes(n)
                    // someone out of the scene is folded and cannot be opened: the way back sits on the row (#598)
                    return (
                      <li key={n} className={away && !c.compact ? 'flex min-w-0 items-center gap-2' : undefined}>
                        {c.compact && away ? (
                          <div className={cn(row, 'flex-wrap')}>{body}<PutBackButton name={n} className="ml-auto" /></div>
                        ) : (
                          <>
                            <button type="button" onClick={() => onFocus(n)} className={cn(row, 'rounded-none hover:bg-muted')}>{body}</button>
                            {away && <PutBackButton name={n} />}
                          </>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
            </Box> },
          { id: 'details', label: t('dash.err.details'), span: 24, content: <>
        <div className="flex flex-col gap-1 border-t border-border pt-2 text-caption text-muted-foreground">
          <div className="flex flex-wrap gap-x-2">
            {view.fast ? <span>{t('dash.footer.fast')}</span> : <span className="font-mono break-all">{view.sensorModel}</span>}
            <span>·</span>
            <FooterLine view={view} chatId={chatId} />
          </div>
          <span>{t('dash.footer.tokens', { in: view.usage.inTokens, out: view.usage.outTokens, calls: view.usage.calls })}</span>
          <span>{t('dash.footer.rule')}</span>
          <Notices view={view} />
        </div>
          </> },
        ]} />
      </div>
    </div>
  )
}
