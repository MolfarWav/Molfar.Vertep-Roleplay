// The help list ("?" in the rail): the five things a new player asks first as cards, then every help tip by topic, each
// folded to its title; a search replaces both with one ranked run. A dialog on desktop, a full-height bottom sheet on
// phones. "Show me" hands the tip to the guide host, which closes the list, opens the place and points at the element.
import { useCallback, useMemo, useRef, type ReactNode } from 'react'
import { ArrowLeft, ArrowsClockwise, Brain, CaretDown, CaretRight, ChatCircleDots, Compass, Cpu, GlobeHemisphereWest, Graph, MagnifyingGlass, PlayCircle, Question, SlidersHorizontal, Trash, User, UsersThree, type Icon } from '@phosphor-icons/react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useT } from '@/hooks/use-t'
import { RAIL_HUES, RAIL_TILES, type RailHue } from '@/components/shell/rail-hues'
import { HELP_GROUPS, canShowMe, helpTopic, searchHelp, tipText, type HelpGroup, type Text, type Tip } from '@/lib/guide'
import { QUICK_HELP, type QuickHelp } from '@/lib/help-quick'
import type { Lang, MsgKey } from '@/lib/i18n'
import { TIPS } from '@/lib/guide-tips'
import { canOpenModelSettings } from '@/lib/shell-bridge'
import { useApp } from '@/lib/store'
import { cn } from '@/lib/utils'

const GROUP_KEY: Record<HelpGroup, MsgKey> = {
  chat: 'guide.group.chat',
  story: 'guide.group.story',
  characters: 'guide.group.characters',
  world: 'guide.group.world',
  canvas: 'guide.group.canvas',
  setup: 'guide.group.setup',
  help: 'guide.group.help',
}

const GROUP_LOOK: Record<HelpGroup, { icon: Icon; hue: RailHue }> = {
  chat: { icon: ChatCircleDots, hue: 'rose' },
  story: { icon: Brain, hue: 'violet' },
  characters: { icon: User, hue: 'emerald' },
  world: { icon: GlobeHemisphereWest, hue: 'lime' },
  canvas: { icon: Graph, hue: 'teal' },
  setup: { icon: SlidersHorizontal, hue: 'sky' },
  help: { icon: Question, hue: 'zinc' },
}

const QUICK_ICON: Record<QuickHelp['icon'], Icon> = { play: PlayCircle, model: Cpu, rewrite: ArrowsClockwise, delete: Trash, group: UsersThree }

const TIPS_BY_ID = new Map(TIPS.map((tip) => [tip.id, tip]))

/** An article's long text: paragraphs split on a blank line, a run of "- " lines is a list. */
function ArticleText({ text, lang }: { text: Text; lang: Lang }) {
  const blocks = tipText(text, lang).split(/\n{2,}/)
  return (
    <div className="flex flex-col gap-2">
      {blocks.map((block, i) => {
        const lines = block.split('\n')
        if (lines.every((line) => line.startsWith('- '))) {
          return (
            <ul key={i} className="list-disc pl-5">
              {lines.map((line, k) => (
                <li key={k}>{line.slice(2)}</li>
              ))}
            </ul>
          )
        }
        return <p key={i}>{block}</p>
      })}
    </div>
  )
}

/** Where the reader is in the list. The guide host keeps it, so "Back to help" lands on the same page. */
export interface HelpNav {
  query: string
  /** a card's page */
  quick: string | null
  topic: HelpGroup | null
  /** the topic's "What changed lately" is unfolded */
  news: boolean
  /** the unfolded tips */
  open: string[]
}
export const HELP_START: HelpNav = { query: '', quick: null, topic: null, news: false, open: [] }

interface Props {
  open: boolean
  onClose: () => void
  nav: HelpNav
  onNav: (patch: Partial<HelpNav>) => void
  onShowMe: (tip: Tip) => void
  onConnect: () => void
  /** the footer link: the commands and macros reference */
  onReference: () => void
  lang: Lang
  mobile: boolean
}

export function HelpList(p: Props) {
  const t = useT()
  const { nav, onNav, lang } = p
  const hasChats = useApp((s) => s.chats.length > 0)
  const searchRef = useRef<HTMLInputElement>(null)
  const ranked = nav.query.trim() !== ''
  const found = useMemo(() => (ranked ? searchHelp(TIPS, nav.query) : []), [ranked, nav.query])
  const topics = useMemo(() => HELP_GROUPS.map((id) => ({ id, ...helpTopic(TIPS, id) })), [])
  const quick = QUICK_HELP.find((q) => q.id === nav.quick)
  const toggle = (id: string) => onNav({ open: nav.open.includes(id) ? nav.open.filter((x) => x !== id) : [...nav.open, id] })
  /** A "See also" link: leave the search so the target is in its topic, open it, scroll to it. */
  const jump = useCallback(
    (tip: Tip) => {
      onNav({ query: '', quick: null, topic: tip.help ?? null, news: nav.news || (!!tip.since && !tip.helpBody), open: [...nav.open, tip.id] })
      requestAnimationFrame(() =>
        requestAnimationFrame(() => document.querySelector(`[data-help-id="${CSS.escape(tip.id)}"]`)?.scrollIntoView({ block: 'start' })),
      )
    },
    [onNav, nav.news, nav.open],
  )

  const showMe = (tip: Tip, main = false) =>
    !tip.open && !tip.target ? null : canShowMe(tip.open, { hasChats, narrow: p.mobile }) ? (
      <Button variant={main ? 'default' : 'outline'} size={main ? 'lg' : 'sm'} className={cn('w-fit', !main && 'max-md:h-10')} onClick={() => p.onShowMe(tip)}>
        <Compass aria-hidden="true" />{t('guide.showMe')}
      </Button>
    ) : (
      <p className="text-caption text-muted-foreground">{t('guide.needsChat')}</p>
    )

  const row = (tip: Tip, withGroup = false) => {
    const open = nav.open.includes(tip.id)
    const related = (tip.related ?? []).flatMap((id) => TIPS_BY_ID.get(id) ?? []).filter((x) => x.help && x.id !== tip.id)
    return (
      <li key={tip.id} data-help-id={tip.id} className="scroll-mt-4">
        <button type="button" aria-expanded={open} aria-controls={`help-${tip.id}`} onClick={() => toggle(tip.id)}
          className="flex min-h-11 w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
          <span className={cn('min-w-0 flex-1', open && 'font-semibold')}>{tipText(tip.helpTitle ?? tip.title, lang)}</span>
          {withGroup && tip.help && <span className="shrink-0 text-caption text-muted-foreground">{t(GROUP_KEY[tip.help])}</span>}
          <Caret open={open} />
        </button>
        {open && (
          <div id={`help-${tip.id}`} className="flex flex-col gap-2.5 px-3 pt-1 pb-4 text-sm leading-relaxed text-foreground/90">
            <p>{tipText(tip.helpBody ?? tip.body, lang)}</p>
            {tip.where && (
              <p className="text-muted-foreground">
                <span className="font-medium text-foreground">{t('guide.help.where')}:</span> {tipText(tip.where, lang)}
              </p>
            )}
            {tip.details && <ArticleText text={tip.details} lang={lang} />}
            {showMe(tip)}
            {related.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-caption text-muted-foreground">{t('guide.help.related')}:</span>
                {related.map((x) => (
                  <Button key={x.id} variant="outline" size="sm" className="h-7 px-2 text-caption max-md:h-10" onClick={() => jump(x)}>
                    {tipText(x.helpTitle ?? x.title, lang)}
                  </Button>
                ))}
              </div>
            )}
          </div>
        )}
      </li>
    )
  }

  let content: ReactNode
  if (ranked) {
    content = found.length > 0 ? <ul className="flex flex-col pt-1">{found.map((tip) => row(tip, true))}</ul> : (
      <div className="flex flex-col items-center gap-1 px-4 py-10 text-center" role="status">
        <p className="font-heading text-[17px] text-foreground">{t('guide.help.empty')}</p>
        <p className="max-w-xs text-sm text-muted-foreground">{t('guide.help.emptyHint')}</p>
      </div>
    )
  } else if (quick) {
    content = (
      <div className="flex flex-col gap-4 pt-1">
        <Button variant="ghost" className="-ml-1 w-fit max-md:h-10" onClick={() => onNav({ quick: null })}><ArrowLeft aria-hidden="true" />{t('guide.place.all')}</Button>
        <h3 className="font-heading text-[24px] leading-tight">{tipText(quick.title, lang)}</h3>
        <ol className="flex flex-col gap-3">
          {quick.steps.map((step, i) => (
            <li key={step.en} className="flex items-start gap-3 text-[15px] leading-relaxed">
              <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full bg-cta/20 text-sm font-bold text-[color-mix(in_oklch,var(--cta),var(--foreground)_35%)]">{i + 1}</span>
              <span className="min-w-0 flex-1 pt-0.5">{tipText(step, lang)}</span>
            </li>
          ))}
        </ol>
        {quick.connect
          ? canOpenModelSettings() && <Button size="lg" className="w-fit" onClick={p.onConnect}><Cpu aria-hidden="true" />{t('home.first.connect')}</Button>
          : showMe(quick, true)}
      </div>
    )
  } else {
    content = (
      <>
        <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-6">
          {QUICK_HELP.map((q, i) => {
            const QIcon = QUICK_ICON[q.icon]
            return (
              <button key={q.id} type="button" data-testid={q.id} onClick={() => onNav({ quick: q.id })}
                className={cn('flex min-h-[76px] items-center gap-3 rounded-xl border px-3.5 py-3 text-left outline-none hover:brightness-110 focus-visible:ring-2 focus-visible:ring-ring', RAIL_TILES[q.tone], i < 3 ? 'sm:col-span-2' : 'sm:col-span-3')}>
                <QIcon weight="fill" className={cn('size-7 shrink-0', RAIL_HUES[q.tone])} aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-[16px] leading-tight font-semibold">{tipText(q.title, lang)}</span>
                  <span className="mt-1 block text-caption leading-snug text-muted-foreground">{tipText(q.body, lang)}</span>
                </span>
              </button>
            )
          })}
        </div>
        <h3 className="mt-6 mb-2 text-sm font-semibold text-muted-foreground">{t('guide.help.topics')}</h3>
        <div className="flex flex-col gap-2">
          {topics.map(({ id, steady, news }) => {
            const open = nav.topic === id
            const { icon: TIcon, hue } = GROUP_LOOK[id]
            return (
              <section key={id} className="rounded-lg border border-border bg-card">
                <button type="button" aria-expanded={open} onClick={() => onNav({ topic: open ? null : id, news: false })}
                  className="flex min-h-12 w-full items-center gap-3 rounded-lg px-3.5 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
                  <TIcon className={cn('size-5 shrink-0', RAIL_HUES[hue])} aria-hidden="true" />
                  <span className="min-w-0 flex-1 font-semibold">{t(GROUP_KEY[id])}</span>
                  <span className="text-caption text-muted-foreground">{steady.length + news.length}</span>
                  <Caret open={open} />
                </button>
                {open && (
                  <div className="border-t border-border p-1">
                    <ul>{steady.map((tip) => row(tip))}</ul>
                    {news.length > 0 && (
                      <div className={cn(steady.length > 0 && 'mt-1 border-t border-border pt-1')}>
                        <button type="button" aria-expanded={nav.news} onClick={() => onNav({ news: !nav.news })}
                          className="flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-left text-sm text-muted-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
                          <span className="flex-1">{t('guide.help.changed')}</span>
                          <span className="text-caption">{news.length}</span>
                          <Caret open={nav.news} />
                        </button>
                        {nav.news && <ul>{news.map((tip) => row(tip))}</ul>}
                      </div>
                    )}
                  </div>
                )}
              </section>
            )
          })}
        </div>
      </>
    )
  }

  const body = (
    <>
      <div className="relative shrink-0 px-4 pb-3 md:px-6">
        <MagnifyingGlass className="pointer-events-none absolute top-5 left-7 size-4 -translate-y-1/2 text-muted-foreground md:left-9" aria-hidden="true" />
        <Input
          ref={searchRef}
          type="search"
          value={nav.query}
          onChange={(e) => onNav({ query: e.target.value })}
          placeholder={t('guide.help.search')}
          aria-label={t('guide.help.search')}
          className="h-10 pl-9 text-[16px] md:text-sm"
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-5 md:px-6" data-testid="help-results">{content}</div>
      <div className="shrink-0 border-t border-border px-4 py-2 md:px-6">
        <Button variant="ghost" size="sm" className="-ml-2 max-md:h-10" onClick={p.onReference}>
          {t('guide.help.reference')}
        </Button>
      </div>
    </>
  )

  if (p.mobile) {
    return (
      <Sheet open={p.open} onOpenChange={(o) => { if (!o) p.onClose() }}>
        <SheetContent
          side="bottom"
          className="gap-0 p-0 data-[side=bottom]:h-[100dvh] data-[side=bottom]:max-h-none data-[side=bottom]:rounded-none"
        >
          <SheetHeader className="shrink-0 pr-14">
            <SheetTitle className="font-heading text-lg">{t('guide.help.title')}</SheetTitle>
            <SheetDescription className="sr-only">{t('guide.help.desc')}</SheetDescription>
          </SheetHeader>
          {body}
        </SheetContent>
      </Sheet>
    )
  }
  return (
    <Dialog open={p.open} onOpenChange={(o) => { if (!o) p.onClose() }}>
      <DialogContent
        initialFocus={searchRef}
        className="flex h-[min(820px,calc(100dvh-4rem))] max-h-none flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl"
      >
        <DialogHeader className="shrink-0 px-4 pt-4 pb-3 pr-12 md:px-6">
          <DialogTitle className="font-heading text-lg">{t('guide.help.title')}</DialogTitle>
          <DialogDescription className="sr-only">{t('guide.help.desc')}</DialogDescription>
        </DialogHeader>
        {body}
      </DialogContent>
    </Dialog>
  )
}

function Caret({ open }: { open: boolean }) {
  const Mark = open ? CaretDown : CaretRight
  return <Mark className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
}
