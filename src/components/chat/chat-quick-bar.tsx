import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { useApp } from '@/lib/store'
import type { ID } from '@/lib/types'
import { DEFAULT_AVATAR, cn, shortModel, storedMediaUrl } from '@/lib/utils'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import type { HeaderAction } from './chat-header-menus'
import {
  Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator,
} from '@/components/ui/command'
import { ModelMark } from '@/components/model-mark'
import { EffectiveParams } from '@/components/chat/effective-params'
import { PresetPanel } from '@/components/chat/preset-panel'
import { AgentsSheet, AgentsTabContext, AgentsTabItems, useAgentsData } from '@/components/chat/agents-panel'
import { useT } from '@/hooks/use-t'
import type { MsgKey } from '@/lib/i18n'
import { replyRef } from '@/lib/reply-model'
import { ModelPaletteGroups, setUpModels, itemCls, activeItemCls, actionCls, GROUP_CAP, GroupCapHint } from '@/components/chat/model-palette'
import {
  Check, Cpu, GearSix, ListChecks, PencilSimple, Robot, SlidersHorizontal, User,
} from '@phosphor-icons/react'

// Header menus and the phone quick switcher share the same picker and actions.
type Tab = 'preset' | 'persona' | 'profile' | 'agents'

const TABS: { id: Tab; labelKey: MsgKey; icon: typeof SlidersHorizontal }[] = [
  { id: 'preset', labelKey: 'quick.preset' as const, icon: SlidersHorizontal },
  { id: 'persona', labelKey: 'quick.persona' as const, icon: User },
  { id: 'profile', labelKey: 'quick.model' as const, icon: Cpu },
  { id: 'agents', labelKey: 'quick.agents' as const, icon: Robot },
]

/** 950 -> "950", 13640 -> "13.6k" */
const compactTokens = (n: number) => (n < 1000 ? String(Math.round(n)) : `${(n / 1000).toFixed(1)}k`)

/** What a preset takes with a chat's picks: undefined = still loading, null = could not be counted. */
type PresetTotal = number | null | undefined

// the token totals fetched this session, per chat + preset + that chat's picks for the preset
const totalsCache = new Map<string, number | null>()

/** Fetches (two at a time, cached) the token total of each preset with this chat's picks while `enabled`. */
function usePresetTotals(presetIds: ID[], chatId: ID, picks: Record<ID, unknown> | undefined, enabled: boolean): (id: ID) => PresetTotal {
  const fetchPresetCosts = useApp((s) => s.fetchPresetCosts)
  const [, bump] = useState(0)
  const keyOf = (id: ID) => `${chatId}|${id}|${JSON.stringify(picks?.[id] ?? null)}`
  // biome-ignore lint/correctness/useExhaustiveDependencies: keys are rebuilt from the same inputs
  useEffect(() => {
    if (!enabled) return
    let live = true
    const todo = presetIds.filter((id) => !totalsCache.has(keyOf(id)))
    const worker = async () => {
      for (let id = todo.shift(); id && live; id = todo.shift()) {
        const key = keyOf(id)
        let total: number | null = null
        try { total = (await fetchPresetCosts(id, { chatId, only: 'total' })).total } catch { /* shown without a size */ }
        totalsCache.set(key, total)
        if (live) bump((n) => n + 1)
      }
    }
    void Promise.all([worker(), worker()])
    return () => { live = false }
  }, [enabled, chatId, presetIds.join(','), JSON.stringify(picks ?? null), fetchPresetCosts])
  return (id) => totalsCache.get(keyOf(id))
}

/** The second line of a preset in the picker: its size with this chat's picks (the context window is the model's, not the preset's). */
function presetMeta(p: object | undefined, total: PresetTotal, t: ReturnType<typeof useT>): string {
  if (!p) return 'none'
  return total === undefined ? '…' : total === null ? '' : t('pq.presetTokens', { n: compactTokens(total) })
}

/** `pill` is the header's compact trigger with the palette in a popover.
 *  `rows` is the phone menu's: your persona (opens its page), then Preset and
 *  Model as two large buttons that unfold the same palette in place.
 *  `onNavigate` runs when a choice leaves the chat for another page. */
type SwitchProps = { chatId: ID } & (
  | { variant: 'rows'; onNavigate?: () => void; renderHeader?: never }
  | { variant?: 'header'; onNavigate?: never; renderHeader: (actions: HeaderAction[], modelLabel: string) => React.ReactNode }
)

export function ChatQuickSwitch({ chatId, variant, onNavigate, renderHeader }: SwitchProps) {
  const chat = useApp((s) => s.chats.find((c) => c.id === chatId))
  const presets = useApp((s) => s.presets)
  const personas = useApp((s) => s.personas)
  const favorites = useApp((s) => s.favorites)
  const models = useApp((s) => s.models)
  const picked = useApp((s) => s.modelFor(chatId))
  const setChatModel = useApp((s) => s.setChatModel)
  const updateChat = useApp((s) => s.updateChat)
  const setChatPreset = useApp((s) => s.setChatPreset)
  const t = useT()
  const [panelOpen, setPanelOpen] = useState(false)
  const focusPreset = useApp((s) => s.focusPreset)
  const focusPersona = useApp((s) => s.focusPersona)
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<Tab>('preset')
  const [agentsOpen, setAgentsOpen] = useState(false)
  // the agent whose permissions the sheet asks for when it opens from an "Allow…" button
  const [agentsFocus, setAgentsFocus] = useState<string | null>(null)
  const agents = useAgentsData(chatId, open && tab === 'agents')
  const shownPresets = presets.slice(0, GROUP_CAP)
  const totalOf = usePresetTotals([...new Set([chat?.presetId, presets.find((p) => p.isDefault)?.id, ...shownPresets.map((p) => p.id)].filter((x): x is ID => !!x))], chatId, chat?.presetVars, open && tab === 'preset')
  if (!chat) return null
  // 0.9.2: a chat runs on its own model, else the one chosen last (else the engine's pick)
  const model = replyRef(picked, models)

  const preset = presets.find((p) => p.id === chat.presetId) ?? presets.find((p) => p.isDefault)
  const persona = personas.find((p) => p.id === chat.personaId) ?? personas.find((p) => p.isDefault)
  // resolve through the catalog so qualified refs AND legacy bare names agree
  const current = model ? (models.find((m) => m.ref === model) ?? models.find((m) => m.id === model) ?? null) : null
  const starred = current ? favorites.find((f) => f.ref === current.ref) : undefined
  const modelName = starred?.name ?? (current ? shortModel(current.id) : model ? shortModel(model) : null)
  const modelLabel = !modelName ? t('model.connect') : chat.model ? modelName : t('model.auto', { name: modelName })
  // which models are offered and starred is chosen in the shell's Settings only
  const setUp = setUpModels
  const choose = (ref: string, label: string, provider: string) =>
    pick(() => {
      void setChatModel(chatId, ref)
      toast.success(t('quick.modelIs', { name: label }), { description: provider })
    })

  const pick = (fn: () => void) => {
    fn()
    setOpen(false)
  }
  // a choice that opens another page also closes the menu the rows sit in
  const go = (fn: () => void) => pick(() => { fn(); onNavigate?.() })

  const agentsLine = agents.list ? t('ag.onCount', { n: agents.list.items.filter((it) => it.on).length }) : '—'

  const searchPlaceholder =
    tab === 'preset' ? t('quick.searchPreset') : tab === 'persona' ? t('quick.searchPersona') : tab === 'agents' ? t('ag.search') : t('quick.searchModel')

  const body = (
    <>
          {/* tab bar */}
          <div className="flex items-center gap-1 border-b border-border bg-muted/40 p-1.5" role="tablist" aria-label={t('quick.tabs')}>
            {TABS.map((tb) => (
              <button
                key={tb.id}
                type="button"
                role="tab"
                aria-selected={tab === tb.id}
                onClick={() => setTab(tb.id)}
                className={cn(
                  'flex min-w-0 items-center justify-center gap-1.5 rounded-md px-1.5 py-1.5 text-caption font-medium transition-colors',
                  'flex-1',
                  tab === tb.id ? 'bg-card text-foreground shadow-sm ring-1 ring-border' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                )}
              >
                <tb.icon className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{tb.id === 'agents' ? t('ag.tab') : t(tb.labelKey)}</span>
              </button>
            ))}
          </div>

          {/* live context line for the active tab */}
          {tab === 'preset' && (
            <div className="flex w-full flex-wrap items-center gap-1 border-b border-border bg-card pr-2 pb-1 hover:bg-accent/30">
              <button
                type="button"
                onClick={() => pick(() => setPanelOpen(true))}
                className="flex min-w-[9rem] flex-1 items-center gap-2 px-3 py-2 text-left"
                title={t('pc.openTip')}
                data-testid="preset-panel-open"
              >
                <SlidersHorizontal className="size-4 shrink-0 text-amber-500" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold">{preset?.name ?? t('quick.noPreset')}</span>
                  <span className="block truncate font-mono text-caption text-muted-foreground">{presetMeta(preset, preset ? totalOf(preset.id) : undefined, t)}</span>
                </span>
              </button>
              {/* the two actions stand out: the fonts are alike, so color and shape carry the weight */}
              <button
                type="button"
                onClick={() => pick(() => setPanelOpen(true))}
                className="flex shrink-0 items-center gap-1.5 rounded-md bg-[color-mix(in_oklab,var(--primary)_70%,black)] px-2.5 py-1.5 text-caption font-semibold text-white shadow-sm hover:brightness-110 dark:bg-[color-mix(in_oklab,var(--primary)_80%,white)] dark:text-primary-foreground"
                title={t('pc.openTip')}
              >
                <ListChecks className="size-3.5" aria-hidden="true" /> {t('pc.open')}
                {preset && preset.variables.length > 0 && (
                  <span className="rounded-full bg-black/15 px-1.5 text-caption font-bold tabular-nums dark:bg-white/25">{preset.variables.length}</span>
                )}
              </button>
              <button
                type="button"
                onClick={() => { if (preset) go(() => focusPreset(preset.id)) }}
                className="flex shrink-0 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1.5 text-caption font-medium text-foreground hover:border-primary/60 hover:bg-accent"
                title={t('quick.openPreset')}
              >
                <PencilSimple className="size-3.5" aria-hidden="true" /> {t('quick.edit')}
              </button>
            </div>
          )}
          {tab === 'persona' && (
            <button
              type="button"
              onClick={() => { if (persona) go(() => focusPersona(persona.id)) }}
              className="flex w-full items-center gap-2 border-b border-border bg-card px-3 py-2 text-left hover:bg-accent/50"
              title={t('quick.openPersona')}
            >
              <img
                src={(persona?.avatar && storedMediaUrl(persona.avatar)) || DEFAULT_AVATAR}
                alt=""
                className="size-7 shrink-0 rounded-full object-cover"
                onError={(e) => { (e.target as HTMLImageElement).src = DEFAULT_AVATAR }}
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-semibold">
                  {persona?.name ?? t('quick.noPersona')}
                  {persona?.pronouns ? <span className="ml-1 font-normal text-muted-foreground">· {persona.pronouns}</span> : null}
                </span>
                <span className="block truncate text-caption text-muted-foreground">
                  {persona?.title || persona?.description || '—'}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-1 text-caption text-muted-foreground">
                <PencilSimple className="size-3" aria-hidden="true" /> {t('quick.edit')}
              </span>
            </button>
          )}
          {tab === 'profile' && (
            <div className="flex w-full items-center gap-2 border-b border-border bg-card px-3 py-2">
              <ModelMark model={current?.ref ?? model ?? ''} className="size-4 shrink-0 text-emerald-500" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-semibold">{modelLabel}</span>
                <span className="block truncate font-mono text-caption text-muted-foreground">
                  {current ? `${current.provider} · ${current.id}` : model ?? '—'}
                </span>
              </span>
              <button
                type="button"
                onClick={() => go(() => setUp(current?.ref ?? model))}
                className="flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-caption text-muted-foreground hover:bg-accent hover:text-foreground"
                title={t('quick.modelHint')}
              >
                <GearSix className="size-3" aria-hidden="true" /> {t('quick.setup')}
              </button>
            </div>
          )}
          {tab === 'agents' && <AgentsTabContext chatId={chatId} data={agents} />}
          {tab === 'profile' && <EffectiveParams modelRef={current?.ref ?? model ?? null} preset={preset} />}

          <Command>
            <CommandInput placeholder={searchPlaceholder} />
            <CommandList>
              <CommandEmpty>{t('quick.none')}</CommandEmpty>

              {tab === 'preset' && (
                <CommandGroup heading={chat.archived ? `${t('quick.presets')} · ${t('chats.archive.readOnly')}` : `${t('quick.presets')} · ${presets.length}`} className="flex flex-col gap-0.5">
                  {shownPresets.map((p) => {
                    const active = p.id === preset?.id
                    return (
                      <CommandItem key={p.id} value={`preset ${p.name}`} disabled={chat.archived === true} onSelect={() => pick(() => { if (p.id !== preset?.id) void setChatPreset(chatId, { presetId: p.id }) })}
                        className={cn(itemCls, active && activeItemCls)}>
                        <span className={cn(
                          'flex size-5 shrink-0 items-center justify-center rounded-full',
                          active ? 'bg-amber-500/15 text-amber-500' : 'text-transparent',
                        )}>
                          <Check className="size-3" aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={cn('block truncate text-xs', active && 'font-semibold')}>{p.name}</span>
                          <span className="block truncate font-mono text-caption text-muted-foreground">{presetMeta(p, totalOf(p.id), t)}</span>
                        </span>
                        {p.isDefault && (
                          <span className="shrink-0 rounded-full bg-muted px-1.5 py-0.5 text-caption text-muted-foreground">{t('quick.default')}</span>
                        )}
                      </CommandItem>
                    )
                  })}
                  {presets.length > GROUP_CAP && <GroupCapHint hidden={presets.length - GROUP_CAP} />}
                </CommandGroup>
              )}

              {tab === 'persona' && (
                <CommandGroup heading={`${t('quick.personas')} · ${personas.length}`} className="flex flex-col gap-0.5">
                  {personas.slice(0, GROUP_CAP).map((p) => {
                    const active = p.id === persona?.id
                    return (
                      <CommandItem key={p.id} value={`persona ${p.name} ${p.title ?? ''}`} onSelect={() => pick(() => updateChat(chatId, { personaId: p.id }))}
                        className={cn(itemCls, active && activeItemCls)}>
                        <img
                          src={(p.avatar && storedMediaUrl(p.avatar)) || DEFAULT_AVATAR}
                          alt=""
                          className="size-6 shrink-0 rounded-full object-cover"
                          onError={(e) => { (e.target as HTMLImageElement).src = DEFAULT_AVATAR }}
                        />
                        <span className="min-w-0 flex-1">
                          <span className={cn('flex items-center gap-1 truncate text-xs', active && 'font-semibold')}>
                            <span className="truncate">{p.name}</span>
                            {active && <Check className="size-3 shrink-0 text-sky-500" aria-hidden="true" />}
                          </span>
                          <span className="block truncate text-caption text-muted-foreground">
                            {p.title || p.description || '—'}
                          </span>
                        </span>
                      </CommandItem>
                    )
                  })}
                  {personas.length > GROUP_CAP && <GroupCapHint hidden={personas.length - GROUP_CAP} />}
                  <CommandSeparator className="my-1.5" />
                  <CommandItem value="edit personas" onSelect={() => { if (persona) go(() => focusPersona(persona.id)) }}
                    className={actionCls}>
                    <PencilSimple className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="flex-1 text-xs">{t('quick.editPersonas')}</span>
                  </CommandItem>
                </CommandGroup>
              )}

              {tab === 'agents' && (
                <AgentsTabItems chatId={chatId} data={agents} itemCls={itemCls} activeItemCls={activeItemCls} actionCls={actionCls} onManage={() => pick(() => { setAgentsFocus(null); setAgentsOpen(true) })} onAllow={(id) => pick(() => { setAgentsFocus(id); setAgentsOpen(true) })} />
              )}

              {tab === 'profile' && (
                <ModelPaletteGroups value={current?.ref ?? model} onPick={choose} onSettings={() => go(() => setUp(null))} />
              )}
            </CommandList>
          </Command>
    </>
  )

  if (variant === 'rows') {
    const unfold = (next: Tab) => {
      setTab(next)
      setOpen(true)
    }
    const rowCls = 'flex min-h-11 min-w-0 flex-col items-start justify-center rounded-lg border px-3 py-1.5 text-left transition-colors'
    return (
      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={() => { if (persona) { focusPersona(persona.id); onNavigate?.() } }}
          className="flex min-h-12 w-full items-center gap-3 rounded-lg px-1 text-left hover:bg-accent/50"
          title={t('quick.openPersona')}
        >
          <img
            src={(persona?.avatar && storedMediaUrl(persona.avatar)) || DEFAULT_AVATAR}
            alt=""
            className="size-11 shrink-0 rounded-lg object-cover"
            onError={(e) => { (e.target as HTMLImageElement).src = DEFAULT_AVATAR }}
          />
          <span className="min-w-0 flex-1">
            <span className="block text-caption uppercase tracking-wider text-muted-foreground">{t('quick.playAs')}</span>
            <span className="block truncate font-heading text-base">{persona?.name ?? t('quick.noPersona')}</span>
          </span>
          <PencilSimple className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => unfold('preset')} aria-expanded={open && tab === 'preset'}
            className={cn(rowCls, open && tab === 'preset' ? 'border-amber-500/60 bg-accent' : 'border-border hover:bg-accent/50')}>
            <span className="flex items-center gap-1 text-caption uppercase tracking-wider text-amber-500"><SlidersHorizontal className="size-3" aria-hidden="true" />{t('quick.preset')}</span>
            <span className="w-full truncate text-sm">{preset?.name ?? '—'}</span>
          </button>
          <button type="button" onClick={() => { if (model) unfold('profile'); else go(() => setUp(null)) }} aria-expanded={open && tab === 'profile'}
            className={cn(rowCls, open && tab === 'profile' ? 'border-emerald-500/60 bg-accent' : 'border-border hover:bg-accent/50')}>
            <span className="flex items-center gap-1 text-caption uppercase tracking-wider text-emerald-500"><Cpu className="size-3" aria-hidden="true" />{t('quick.model')}</span>
            <span className="w-full truncate font-mono text-xs">{modelLabel}</span>
          </button>
        </div>
        <button type="button" onClick={() => unfold('agents')} aria-expanded={open && tab === 'agents'}
          className={cn(rowCls, 'w-full', open && tab === 'agents' ? 'border-violet-500/60 bg-accent' : 'border-border hover:bg-accent/50')}>
          <span className="flex items-center gap-1 text-caption uppercase tracking-wider text-violet-500"><Robot className="size-3" aria-hidden="true" />{t('quick.agents')}</span>
          <span className="w-full truncate text-sm">{agentsLine}</span>
        </button>
        {/* the tiles open their list over the menu, as the header buttons do on a wide screen */}
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent data-testid="quick-switch-popup" className="flex max-h-[92dvh] flex-col gap-0 overflow-y-auto p-0 sm:max-w-xl" aria-describedby={undefined}>
            <DialogTitle className="border-b border-border p-3 pr-12">{t('chat.header.generation')}</DialogTitle>
            {body}
          </DialogContent>
        </Dialog>
        <PresetPanel chatId={chatId} open={panelOpen} onOpenChange={setPanelOpen} />
        <AgentsSheet chatId={chatId} open={agentsOpen} onOpenChange={setAgentsOpen} data={agents} focusAgent={agentsFocus} />
      </div>
    )
  }

  return (
    <>
      {renderHeader(TABS.map(({ id, icon }) => ({
        key: id, icon,
        label: id === 'agents' ? t('ag.tab') : id === 'profile' ? t('details.model') : id === 'persona' ? t('chats.panel.persona') : t('chats.panel.preset'),
        value: id === 'agents' ? agentsLine : id === 'profile' ? modelLabel : id === 'persona' ? persona?.name : preset?.name,
        tint: id === 'agents' ? 'text-violet-500' : id === 'profile' ? 'text-emerald-500' : id === 'persona' ? 'text-sky-500' : 'text-amber-500',
        // with nothing to answer, "Model" goes straight to the place that connects one
        onSelect: () => { if (id === 'profile' && !model) { setUp(null); return } setTab(id); setOpen(true) },
      })), modelLabel)}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[92dvh] flex-col gap-0 p-0 sm:max-w-xl" aria-describedby={undefined}>
          <DialogTitle className="border-b border-border p-3 pr-12">{t('chat.header.generation')}</DialogTitle>
          {body}
        </DialogContent>
      </Dialog>

      <PresetPanel chatId={chatId} open={panelOpen} onOpenChange={setPanelOpen} />
      <AgentsSheet chatId={chatId} open={agentsOpen} onOpenChange={setAgentsOpen} data={agents} focusAgent={agentsFocus} />
    </>
  )
}
