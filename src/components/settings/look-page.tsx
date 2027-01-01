// Settings, "Appearance": everything about how the app looks on one page (audit RPB-12). Coloured blocks with their own
// "Defaults", the rare things (text colours, custom CSS) folded at the end, and a live chat sample that stays in sight.
import { useState, type ReactNode } from 'react'
import { ArrowCounterClockwise, CaretDown, Check, Layout, MagicWand, Palette, Sparkle, TextAa, Trash, type Icon } from '@phosphor-icons/react'
import { toast } from 'sonner'
import { SaveBar } from '@/components/character/save-bar'
import { Markdown } from '@/components/markdown'
import { LookHelper, useOpenChatId } from '@/components/molfar/look-helper'
import { CustomCssSection, useCssDraft } from '@/components/settings/custom-css-section'
import { ProseColorsSection } from '@/components/settings/prose-colors-section'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { useIsMobile } from '@/hooks/use-mobile'
import { useT } from '@/hooks/use-t'
import type { MsgKey } from '@/lib/i18n'
import { defaultSettings, seedThemes } from '@/lib/seed'
import { CONTROL_SECTIONS, type ControlDef } from '@/lib/settings-index'
import { useApp } from '@/lib/store'
import type { AppSettings, ThemePreset } from '@/lib/types'
import { DEFAULT_AVATAR, cn, onImageError } from '@/lib/utils'

const TONES = {
  sky: { box: 'border-sky-500/40', head: 'bg-sky-500/10', ink: 'text-sky-700 dark:text-sky-300' },
  emerald: { box: 'border-emerald-500/40', head: 'bg-emerald-500/10', ink: 'text-emerald-700 dark:text-emerald-300' },
  violet: { box: 'border-violet-500/40', head: 'bg-violet-500/10', ink: 'text-violet-700 dark:text-violet-300' },
  amber: { box: 'border-amber-500/40', head: 'bg-amber-500/10', ink: 'text-amber-700 dark:text-amber-300' },
} as const

const LOOK = CONTROL_SECTIONS.find((s) => s.id === 'appearance')!
const BLOCKS: Record<string, { icon: Icon; tone: keyof typeof TONES }> = {
  'stg.group.theme': { icon: Palette, tone: 'sky' },
  'stg.group.text': { icon: TextAa, tone: 'emerald' },
  'stg.group.layout': { icon: Layout, tone: 'violet' },
}
/** What "Defaults" of a block puts back. The language is not a look: it stays. */
const RESET: Record<string, (keyof AppSettings)[]> = {
  ...Object.fromEntries((LOOK.groups ?? []).map((g) => [g.labelKey, g.keys.filter((k) => k !== 'language')])),
  'stg.group.theme': ['activeThemeId'],
}

function Block({ id, icon: BIcon, tone, reset, children }: { id: MsgKey; icon: Icon; tone: keyof typeof TONES; reset?: ReactNode; children: ReactNode }) {
  const t = useT()
  const c = TONES[tone]
  return (
    <section className={cn('overflow-hidden rounded-xl border bg-card', c.box)}>
      <div className={cn('flex min-h-12 items-center gap-2.5 px-4 py-1', c.head)}>
        <BIcon className={cn('size-5 shrink-0', c.ink)} weight="bold" aria-hidden="true" />
        <h3 className={cn('min-w-0 flex-1 text-[15px] font-semibold', c.ink)}>{t(id)}</h3>
        {reset}
      </div>
      <div className="px-4 py-2">{children}</div>
    </section>
  )
}

export function LookPage({ renderControl, extraOpen, onExtraOpen, detailRef }: {
  renderControl: (c: ControlDef) => ReactNode
  /** "More: text colours and CSS" is unfolded */
  extraOpen: boolean
  onExtraOpen: (open: boolean) => void
  detailRef: React.RefObject<HTMLDivElement | null>
}) {
  const t = useT()
  const settings = useApp((s) => s.settings)
  const themes = useApp((s) => s.themes)
  const updateSettings = useApp((s) => s.updateSettings)
  const isMobile = useIsMobile()
  const [defaults] = useState(defaultSettings)
  const css = useCssDraft()
  const [molfar, setMolfar] = useState(false)
  const chatId = useOpenChatId()

  const resetButton = (id: string) => {
    const keys = (RESET[id] ?? []).filter((k) => settings[k] !== defaults[k])
    const restore = () => {
      const before = Object.fromEntries(keys.map((k) => [k, settings[k]])) as Partial<AppSettings>
      updateSettings(Object.fromEntries(keys.map((k) => [k, defaults[k]])) as Partial<AppSettings>)
      toast.success(t('stg.look.restored'), { action: { label: t('tr.field.undo'), onClick: () => updateSettings(before) } })
    }
    return (
      <Button variant="ghost" size="sm" className="shrink-0 max-md:h-10" disabled={keys.length === 0} onClick={restore}
        aria-label={t('stg.look.restoreOne', { name: t(id as MsgKey) })} {...(id === 'stg.group.text' ? { 'data-set': 'appearance-reset' } : {})}>
        <ArrowCounterClockwise aria-hidden="true" />{t('stg.look.restore')}
      </Button>
    )
  }

  const body = (
    <div ref={detailRef} className="@container p-4 max-md:pt-0">
      <div className="mx-auto flex max-w-5xl flex-col gap-4 @3xl:grid @3xl:grid-cols-[minmax(0,1fr)_minmax(270px,340px)] @3xl:items-start">
        <div className="sticky top-0 z-10 -mx-4 bg-background px-4 py-2 @3xl:top-4 @3xl:order-2 @3xl:mx-0 @3xl:bg-transparent @3xl:p-0">
          <ChatSample settings={settings} />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          {(LOOK.groups ?? []).map((g) => {
            const look = BLOCKS[g.labelKey]!
            return (
              <Block key={g.labelKey} id={g.labelKey} icon={look.icon} tone={look.tone} reset={resetButton(g.labelKey)}>
                {g.keys.flatMap((k) => LOOK.controls.filter((c) => c.key === k)).map(renderControl)}
                {g.labelKey === 'stg.group.theme' && <div className="flex flex-wrap items-center gap-2 border-t border-border/60 py-2">
                  <p className="min-w-0 flex-1 basis-56 text-caption text-muted-foreground">{t('look.menu.hint')}</p>
                  <Button variant="tonal" size="sm" className="max-md:h-10" data-testid="look-open-settings" data-set="look-molfar" onClick={() => setMolfar(true)}><MagicWand weight="duotone" aria-hidden="true" />{t('look.open')}</Button>
                  <LookHelper open={molfar} onOpenChange={setMolfar} start="newTheme" chatId={chatId} />
                </div>}
                {g.labelKey === 'stg.group.theme' && <Themes themes={themes} active={settings.activeThemeId} onPick={(id) => updateSettings({ activeThemeId: id })} />}
                {g.labelKey === 'stg.group.theme' && <DropTheme theme={themes.find((x) => x.id === settings.activeThemeId)} />}
              </Block>
            )
          })}
          <section className={cn('overflow-hidden rounded-xl border bg-card', TONES.amber.box)}>
            <button type="button" aria-expanded={extraOpen} onClick={() => onExtraOpen(!extraOpen)}
              className={cn('flex min-h-12 w-full items-center gap-2.5 px-4 py-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset', TONES.amber.head)}>
              <Sparkle className={cn('size-5 shrink-0', TONES.amber.ink)} weight="bold" aria-hidden="true" />
              <span className={cn('min-w-0 flex-1 text-[15px] font-semibold', TONES.amber.ink)}>{t('stg.group.extra')}</span>
              {css.dirty && <span className="size-2 shrink-0 rounded-full bg-amber-500" role="img" aria-label={t('cd.unsaved')} />}
              <CaretDown className={cn('size-4 shrink-0 text-muted-foreground transition-transform', !extraOpen && '-rotate-90')} aria-hidden="true" />
            </button>
            {extraOpen && (
              <div className="flex flex-col gap-6 px-4 py-4">
                <ProseColorsSection />
                <CustomCssSection css={css} />
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  )

  return (
    <>
      {/* a phone scrolls the page itself: an inner scroller would keep the sample from staying on top */}
      {isMobile ? <div className="flex-1">{body}</div> : <ScrollArea className="min-h-0 flex-1">{body}</ScrollArea>}
      <div className="shrink-0 bg-background max-md:sticky max-md:bottom-0 max-md:z-20">
        <SaveBar rows={css.rows} saving={false} saved={css.saved} discarded={css.discarded} onSave={css.save} onDiscard={css.discard} onUndo={css.undo} onForget={css.forget} />
      </div>
    </>
  )
}

function Themes({ themes, active, onPick }: { themes: ThemePreset[]; active: string; onPick: (id: string) => void }) {
  const t = useT()
  return (
    <div className="grid grid-cols-2 gap-2.5 py-2 @xl:grid-cols-3" data-set="theme" role="group" aria-label={t('stg.themes.pick')}>
      {themes.map(({ id, name, colors: c }) => (
        <button key={id} type="button" aria-pressed={active === id} onClick={() => onPick(id)}
          className={cn('overflow-hidden rounded-lg border-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring', active === id ? 'border-cta' : 'border-border hover:border-muted-foreground')}>
          {/* a tiny chat in the theme's own colours: a line of talk, an answer and a button */}
          <span aria-hidden="true" className="flex h-[68px] flex-col justify-between p-2.5" style={{ backgroundColor: c.chatBg }}>
            <span className="h-2.5 w-1/2 rounded-full" style={{ backgroundColor: c.quotes }} />
            <span className="h-2.5 w-2/3 rounded-full" style={{ backgroundColor: c.mainText, opacity: 0.55 }} />
            <span className="h-2.5 w-1/3 self-end rounded-full" style={{ backgroundColor: c.cta || c.accent }} />
          </span>
          <span className="flex min-h-10 items-center gap-2 px-2.5 text-sm">
            <span className="min-w-0 flex-1 truncate">{name}</span>
            {active === id && <Check className="size-4 shrink-0 text-cta" weight="bold" aria-label={t('stg.themes.active')} />}
          </span>
        </button>
      ))}
    </div>
  )
}

/** Under the cards, for a theme the user made: the only kind that can go. Undo puts it back where it was. */
function DropTheme({ theme }: { theme: ThemePreset | undefined }) {
  const t = useT()
  const [busy, setBusy] = useState(false)
  if (!theme || theme.builtin || seedThemes.some((s) => s.id === theme.id)) return null
  const drop = async () => {
    const { dropTheme, saveTheme, updateSettings } = useApp.getState()
    setBusy(true)
    const gone = await dropTheme(theme.id)
    setBusy(false)
    if (!gone) return
    updateSettings({ activeThemeId: defaultSettings().activeThemeId })
    toast.success(t('look.theme.deleted', { name: theme.name }), { action: { label: t('tr.field.undo'), onClick: () => void saveTheme(theme).then((ok) => { if (ok) updateSettings({ activeThemeId: theme.id }) }) } })
  }
  return (
    <Button variant="ghost" size="sm" className="mb-2 max-w-full text-destructive max-md:h-10" disabled={busy} onClick={() => void drop()} data-testid="theme-delete">
      <Trash aria-hidden="true" /><span className="truncate">{t('look.theme.delete', { name: theme.name })}</span>
    </Button>
  )
}

const WIDTH: Record<string, string> = { compact: '76%', comfortable: '90%' }

/** Two lines of a chat drawn with the chat's own classes, so the theme, the font, the spacing and the portraits show at once. */
function ChatSample({ settings: s }: { settings: AppSettings }) {
  const t = useT()
  const card = useApp((x) => x.characters.find((c) => c.id === x.activeCharacterId && !c.isGroup) ?? x.characters.find((c) => !c.isGroup))
  const pad = s.messageSpacing === 'compact' ? 'py-1' : s.messageSpacing === 'cozy' ? 'py-2' : 'py-3'
  return (
    <figure aria-label={t('stg.look.sample')} data-testid="look-sample" className="max-h-[24dvh] overflow-hidden rounded-xl border border-border bg-background px-3 py-2 @3xl:max-h-[70dvh] @3xl:overflow-y-auto">
      <figcaption className="text-caption text-muted-foreground max-md:sr-only">{t('stg.look.sample')}</figcaption>
      <div className="look-stage mx-auto flex flex-col transition-[width]" data-no-av={s.hideAvatars ? '' : undefined} style={{ width: WIDTH[s.chatWidth] ?? '100%' }}>
        {s.dayDividers && (
          <div className="my-2 flex items-center gap-3" aria-hidden="true">
            <div className="h-px flex-1 bg-border" />
            <span className="text-caption font-medium tracking-wider text-muted-foreground uppercase">{t('stg.look.today')}</span>
            <div className="h-px flex-1 bg-border" />
          </div>
        )}
        <div className={cn('ls-row', s.hideAvatars && 'no-av', pad)}>
          {!s.hideAvatars && (
            <div className="ls-av"><div className="ls-arch">
              <img src={card?.avatar || DEFAULT_AVATAR} alt="" onError={(e) => { const el = e.currentTarget; onImageError(el, () => { el.src = DEFAULT_AVATAR }) }} />
            </div></div>
          )}
          <div className={cn('ls-col', s.italicNarration && 'narration-italic')}><Markdown content={t('stg.prose.sample')} /></div>
        </div>
        <div className={cn('ls-row is-user', pad)}>
          <div className={cn('ls-col', s.italicNarration && 'narration-italic')}><Markdown content={t('stg.themes.sampleUser')} /></div>
        </div>
      </div>
    </figure>
  )
}
