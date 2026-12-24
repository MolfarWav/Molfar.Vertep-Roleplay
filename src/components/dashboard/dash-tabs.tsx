// What the strip and the phone sheet share: the top block (scene, weather, the character switcher, "Since your last
// reply"), the tabs with their tone squares and corner counters, and the panels the tabs open.

import { useState, type ReactNode } from 'react'
import { CaretDown, DoorOpen, Flag, Notebook as NotebookIcon, Sparkle, X } from '@phosphor-icons/react'
import { Badge } from '@/components/ui/badge'
import { TONES } from '@/components/ui/tone'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { AvatarButton, Box, ChangeBadge, NameChip, SceneBlock, TONE_TAB, useAwayNames, type Tone } from './dash-common'
import { AttitudeCard, AwayList, HereCard, MoodCard, OthersGrid, OutfitCard, ThingsCard } from './dash-cards'
import { ThreadList } from './dash-threads'
import { SuggestCallout } from './dash-merge'
import { DashRelations } from './dash-relations'
import { AgendaBox } from './dash-agenda'
import { AgreementsBox } from './dash-agreements'
import { MeanwhileBox } from './dash-meanwhile'
import { cn } from '@/lib/utils'
import { DashCustomGrid, SceneLayout } from './dash-custom-layout'
import type { DashLayoutItem } from './dash-custom-layout'
import { useLang } from './use-lang'
import { useT } from '@/hooks/use-t'
import type { MsgKey } from '@/lib/i18n'
import { agendaOf, agendaOpen, canEditNotes, noteCounts, sortedThreads, type DashView } from '@/lib/dashboard'
import { personChanges, sinceChanges, sortChanges, tabCounts, tally, type DashChange } from '@/lib/dash-changes'
import { ChangeChip, useChangeText } from './change-chips'
import type { WorldHere } from '@/lib/world'

export type DashTabId = 'person' | 'here' | 'quests' | 'notes' | 'history'

const TAB_TONE: Record<DashTabId, Tone> = { person: 'people', here: 'place', quests: 'plot', notes: 'memory', history: 'scene' }
const TAB_LABEL: Record<DashTabId, MsgKey> = { person: 'dash.tab.person', here: 'dash.tab.here', quests: 'dash.threads', notes: 'dash.tab.notes', history: 'dash.tab.history' }
const TAB_GUIDE: Partial<Record<DashTabId, string>> = { person: 'dash.constellation', notes: 'dash.notebook' }

/** Tabs with a tone square before the label, the active one underlined in its tone, a counter in the top right corner of a tab that holds changes. */
export function DashTabs({ tabs, value, onValueChange, view, here, focus, render, guide }: {
  /** mark the tabs for the in-app guide (the phone sheet; the strip is not a guide target) */
  guide?: boolean
  tabs: DashTabId[]
  value: DashTabId
  onValueChange: (id: DashTabId) => void
  view: DashView
  here: WorldHere | null
  focus: string
  render: (id: DashTabId, editing?: boolean, resetToken?: number) => ReactNode
}) {
  const t = useT()
  const counts = tabCounts(view, here, focus)
  return (
    <Tabs value={value} onValueChange={(v) => onValueChange(v as DashTabId)} className="gap-0">
      <TabsList variant="line" className="group-data-horizontal/tabs:h-[46px] w-full gap-0 rounded-none border-b border-border p-0">
        {tabs.map((id) => {
          const look = TONE_TAB[TAB_TONE[id]]
          const count = id === value ? null : id === 'person' || id === 'here' || id === 'quests' ? counts[id] : null
          return (
            <TabsTrigger
              key={id}
              value={id}
              data-guide={guide ? TAB_GUIDE[id] : undefined}
              data-testid={`dash-tab-${id}`}
              className={cn('h-full min-w-0 flex-1 gap-1.5 rounded-none px-1 pt-3 text-[13px] font-semibold group-data-horizontal/tabs:after:bottom-0', look.line)}
            >
              <span className={cn('size-2 shrink-0', look.square)} aria-hidden="true" />
              <span className="truncate">{t(TAB_LABEL[id])}</span>
              <ChangeBadge count={count} className="absolute top-0 right-0.5" />
            </TabsTrigger>
          )
        })}
      </TabsList>
      {tabs.map((id) => (
        <TabsContent key={id} value={id}><SceneLayout key={id} tab={id}>{render(id)}</SceneLayout></TabsContent>
      ))}
    </Tabs>
  )
}

// ---------- Since your last reply ----------

const SINCE_SHOWN = 3
const SINCE_FOLD = 'rp.dash.since.folded'
const SINCE_PUT = 'rp.dash.since.put'
const readLocal = (key: string) => { try { return localStorage.getItem(key) ?? '' } catch { return '' } }
const writeLocal = (key: string, value: string) => { try { localStorage.setItem(key, value) } catch { /* this visit only */ } }

/** One chip per change (the first three, the rest behind "+N more"); a click opens the tab that holds it (and focuses the character it is about). Hidden when nothing changed. */
export function SinceRow({ changes, onPick }: { changes: DashChange[]; onPick: (c: DashChange) => void }) {
  const t = useT()
  const text = useChangeText()
  const [all, setAll] = useState(false)
  // folded stays folded on this device; × puts away these changes only, the next ones show again
  const [folded, setFolded] = useState(() => readLocal(SINCE_FOLD) === '1')
  const [put, setPut] = useState(() => readLocal(SINCE_PUT))
  const mark = JSON.stringify(changes)
  if (changes.length === 0 || put === mark) return null
  // what fell comes first, and only a few chips show at once: a long row would push the tabs off a phone's screen
  const sorted = sortChanges(changes)
  const shown = all ? sorted : sorted.slice(0, SINCE_SHOWN)
  const negative = sorted.some((c) => c.kind === 'fell')
  const hidden = sorted.length - shown.length
  return (
    <div className="flex flex-col gap-1.5 border-b border-border bg-muted/40 px-3 py-2" data-testid="dash-since">
      <div className={cn('flex min-h-10 items-center rounded-[10px] border font-semibold', TONES.sky.fill, TONES.sky.ink)} data-testid="dash-since-title">
        <button type="button" aria-expanded={!folded} data-testid="dash-since-fold" className="flex min-h-10 min-w-0 flex-1 items-center gap-2 px-3 py-1 text-left"
          onClick={() => { writeLocal(SINCE_FOLD, folded ? '' : '1'); setFolded(!folded) }}>
          <CaretDown aria-hidden="true" className={cn('size-4 shrink-0 transition-transform', folded && '-rotate-90')} />
          <Sparkle aria-hidden="true" className="size-4 shrink-0" />
          <span className="min-w-0 text-body">{t('dash.since.title')}</span>
          <span
            data-testid="dash-since-count"
            data-negative={negative ? 'true' : undefined}
            className={cn('ml-auto grid h-[22px] min-w-[22px] shrink-0 place-items-center rounded-full px-1.5 text-caption font-bold text-white', negative ? 'bg-red-600' : 'bg-sky-600')}
          >
            {sorted.length}
          </span>
        </button>
        <button type="button" aria-label={t('dash.since.put')} title={t('dash.since.put')} data-testid="dash-since-put" className="grid size-10 shrink-0 place-items-center text-muted-foreground hover:text-foreground"
          onClick={() => { writeLocal(SINCE_PUT, mark); setPut(mark) }}>
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>
      {!folded && (
      <div className="flex flex-wrap gap-1.5">
        {shown.map((c, i) => (
          <ChangeChip key={`${c.kind}-${c.who ?? ''}-${i}`} change={c} text={text(c)} onPick={onPick} />
        ))}
        {(hidden > 0 || all) && sorted.length > SINCE_SHOWN && (
          <button
            type="button"
            onClick={() => setAll(!all)}
            aria-expanded={all}
            className="inline-flex min-h-7 items-center border border-dashed border-border px-2 py-0.5 text-[12px] text-muted-foreground hover:text-foreground max-md:min-h-10"
          >
            {all ? t('dash.since.less') : t('dash.since.more', { n: hidden })}
          </button>
        )}
      </div>
      )}
    </div>
  )
}

/**
 * The top block: the scene (clock, date, weather, place), the 40 px character switcher with counters on the
 * others, and the "Since your last reply" row. \`onTab\` is told which tab a clicked chip belongs to.
 */
export function DashTop({ view, here, focus, onFocus, avatars, onPortrait, weatherSize, onTab, awayNames, clock = true, portraits = true, changes = true }: {
  view: DashView
  here: WorldHere | null
  focus: string
  onFocus: (name: string) => void
  avatars: Record<string, string | undefined>
  onPortrait?: (name: string) => void
  weatherSize: number
  onTab: (id: DashTabId) => void
  /** the people the director says are not in the scene; left out, the director's list in the store decides (a test passes it) */
  awayNames?: string[]
  clock?: boolean
  portraits?: boolean
  changes?: boolean
}) {
  // everyone in the scene gets a portrait; `compact` only trims what the prompt insert says about the fifth and later (#236)
  const present = view.order.filter((n) => view.present.includes(n) && view.chars[n])
  // the director says these are not in the scene (#499): their portraits fade and one line says so, in words (a fade alone is hover-less and colour-only)
  const t = useT()
  const stored = useAwayNames(present)
  const away = awayNames ? present.filter((n) => awayNames.includes(n)) : stored
  const pick = (c: DashChange) => {
    if (c.who && c.who !== focus) onFocus(c.who)
    onTab(c.tab)
  }
  return (
    <>
      {((clock && view.clock) || (portraits && present.length > 0)) && (
        <div className="flex flex-col gap-3 border-b border-border px-3 py-3">
          {clock && <SceneBlock clock={view.clock} prev={view.prevClock} calendar={view.calendar} weatherSize={weatherSize} />}
          {portraits && present.length > 0 && (
            <div className="flex flex-wrap gap-2.5 pt-1">
              {present.map((n) => (
                <AvatarButton
                  key={n}
                  name={n}
                  url={avatars[n]}
                  onFocus={onFocus}
                  focused={n === focus}
                  onPortrait={onPortrait}
                  big
                  away={away.includes(n)}
                  count={n === focus ? null : tally(personChanges(n, view.chars[n], here))}
                />
              ))}
            </div>
          )}
          {portraits && away.length > 0 && (
            <p className="flex items-start gap-1.5 text-caption text-muted-foreground" data-testid="dash-director-away">
              <DoorOpen className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              {t('dash.awayDirector', { names: away.map((n) => n.split(/\s[-—–]\s/)[0]).join(', ') })}
            </p>
          )}
        </div>
      )}
      {changes && <SinceRow changes={sinceChanges(view, here, focus)} onPick={pick} />}
    </>
  )
}

// ---------- panels ----------

/** Person: attitude, mood and state, outfit and things, then the other characters present as tiles. */
export function PersonPanel({ view, here, chatId, onReload, focus, onFocus, avatars, narrow, priority, editing, resetToken }: {
  view: DashView; here: WorldHere | null; chatId: string; onReload: () => void; focus: string; onFocus: (name: string) => void
  avatars: Record<string, string | undefined>; narrow?: boolean; priority?: 'outfit' | 'mood'; editing?: boolean; resetToken?: number
}) {
  const char = view.chars[focus]
  const lang = useLang()
  if (!char) return null
  const labels = lang === 'uk' ? ['Пропозиція', 'Ставлення', 'Стосунки', 'Настрій', 'Одяг і речі', 'Інші присутні', 'Відсутні'] : ['Suggestion', 'Attitude', 'Relations', 'Mood', 'Outfit and things', 'Others present', 'Away']
  const items: DashLayoutItem[] = [
    { id: 'attitude', label: labels[1], content: <AttitudeCard name={focus} char={char} narrow={narrow} avatars={avatars} /> },
    { id: 'relations', label: labels[2], content: <DashRelations view={view} chatId={chatId} focus={focus} avatars={avatars} onReload={onReload} compact /> },
    { id: 'mood', label: labels[3], content: <MoodCard char={char} /> },
    { id: 'outfit', label: labels[4], content: <OutfitCard name={focus} char={char} here={here} chatId={chatId} onReload={onReload} /> },
    { id: 'others', label: labels[5], content: <OthersGrid view={view} here={here} focus={focus} onFocus={onFocus} avatars={avatars} /> },
    { id: 'away', label: labels[6], content: <AwayList view={view} avatars={avatars} /> },
  ]
  if (priority) { const index = items.findIndex((item) => item.id === priority); if (index > 0) items.unshift(...items.splice(index, 1)) }
  return <>
    <SuggestCallout focus={focus} />
    <DashCustomGrid tab="person" items={items} editing={editing} resetToken={resetToken} />
  </>
}

/** Here: the place and what is in it, then the things. */
export function HerePanel({ view, here, chatId, onReload, focus, onFocus, editing, resetToken }: {
  view: DashView; here: WorldHere | null; chatId: string; onReload: () => void; focus: string; onFocus: (name: string) => void; editing?: boolean; resetToken?: number
}) {
  const lang = useLang()
  const items: DashLayoutItem[] = [
    { id: 'place', label: lang === 'uk' ? 'Місце' : 'Place', content: <HereCard here={here} scenePlace={view.clock?.place} chatId={chatId} onReload={onReload} /> },
    { id: 'things', label: lang === 'uk' ? 'Речі' : 'Things', content: <ThingsCard view={view} here={here} focus={focus} onFocus={onFocus} /> },
  ]
  return <DashCustomGrid tab="here" items={items} editing={editing} resetToken={resetToken} defaultSpan={4} />
}

/** Quests: the strip's short flat list, or the phone's whole list with Add. */
export function QuestsPanel({ view, full, chatId, focus, onReload, allPlans, editing, resetToken }: { view: DashView; full?: boolean; allPlans?: boolean; chatId?: string; focus?: string; onReload?: () => void; editing?: boolean; resetToken?: number }) {
  const t = useT()
  const lang = useLang()
  const items: DashLayoutItem[] = [
    { id: 'threads', label: t('dash.threads'), content: <Box title={t('dash.threads')} tone="plot" icon={Flag} data-guide={full ? 'dash.threads' : undefined}>{full ? <ThreadList threads={sortedThreads(view.threads)} editable={canEditNotes(view)} canAdd maxOpen={view.maxThreads} limits={view.limits} proposals={view.proposals} /> : <ThreadList threads={sortedThreads(view.threads)} limit={3} openOnly editable={canEditNotes(view)} limits={view.limits} proposals={view.proposals} />}</Box> },
  ]
  if (chatId && focus && onReload && view.chars[focus]) items.push({ id: 'agenda', label: lang === 'uk' ? 'Плани' : 'Agenda', content: <div className="flex min-w-0 flex-col gap-2"><AgendaBox key={focus} view={view} chatId={chatId} focus={focus} onReload={onReload} />{allPlans && view.agendaCfg?.on && view.order.filter((name) => name !== focus && view.chars[name] && agendaOpen(agendaOf(view, name)).length > 0).map((name) => <AgendaBox key={name} view={view} chatId={chatId} focus={name} onReload={onReload} />)}</div> })
  if (chatId && onReload && view.agreements && (view.agreements.on || view.agreements.list.length > 0)) items.push({ id: 'agreements', label: t('dash.agree'), content: <AgreementsBox view={view} chatId={chatId} onReload={onReload} /> })
  if (chatId) items.push({ id: 'meanwhile', label: t('world.mw.title'), content: <MeanwhileBox chatId={chatId} /> })
  return <DashCustomGrid tab="quests" items={items} editing={editing} resetToken={resetToken} defaultSpan={4} />
}

/** Notes (the strip): the note counts and the name chip; each opens the notebook in the wide view. */
export function NotesPanel({ view, focus, onNotebook, editing, resetToken }: { view: DashView; focus: string; onNotebook: () => void; editing?: boolean; resetToken?: number }) {
  const t = useT()
  const char = view.chars[focus]
  if (!char) return null
  const counts = noteCounts(char)
  const item: DashLayoutItem = { id: 'notes-summary', label: t('dash.tab.notebook'), content: <Box title={t('dash.tab.notebook')} tone="memory" icon={NotebookIcon}><div className="flex flex-wrap items-center gap-1.5"><Badge render={<button type="button" onClick={onNotebook} title={t('dash.notes.open')} />} variant="outline" className="cursor-pointer rounded-none text-caption hover:bg-muted">{t('dash.notes.about', { n: counts.about })}</Badge><Badge render={<button type="button" onClick={onNotebook} title={t('dash.notes.open')} />} variant="outline" className="cursor-pointer rounded-none text-caption hover:bg-muted">{t('dash.notes.heard', { n: counts.heard })}</Badge><NameChip char={char} onClick={onNotebook} /></div></Box> }
  return <DashCustomGrid tab="notes" items={[item]} editing={editing} resetToken={resetToken} defaultSpan={4} />
}
