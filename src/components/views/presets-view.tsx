
import { beginImport, forEachImport } from '@/lib/import-progress'
import { t as tNow, type MsgKey } from '@/lib/i18n'
import { useEffect, useRef, useState } from 'react'
import { BracketsCurly, CodeSimple, Faders, MagicWand, Wrench, SlidersHorizontal, Plus, Copy, Trash, Lock, SealCheck, Eye, ArrowSquareIn, Export, ArrowsOut, X, GitDiff, Books as LibraryIcon, DotsSixVertical, Star, DotsThreeVertical, PencilSimple, ChatCircle, CaretRight } from '@phosphor-icons/react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Pager, clampPage } from '@/components/ui/pager'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useConfirm } from '@/components/ui/confirm'
import { useApp } from '@/lib/store'
import { announceImportReport } from '@/components/presets/import-report-dialog'
import { useGuidePlace } from '@/components/guide/place'
import { GUIDE_DETAIL_EVENT } from '@/components/guide/events'
import { useT } from '@/hooks/use-t'
import { SectionPage, PaneTitle } from '@/components/shell/section-page'
import { useDragList } from '@/lib/drag-list'
import { presetExport, downloadJson } from '@/lib/interop'
import { estimateTokens, formatTokens, uid } from '@/lib/tokens'
import { cn } from '@/lib/utils'
import { DEFAULT_UTILITY_PROMPTS } from '@/lib/seed'
import type { Preset, PromptSection, SectionGroup, ID } from '@/lib/types'
import { SamplersPanel } from '@/components/views/samplers-panel'
import { MasterDetail } from '@/components/shell/master-detail'
import { PresetDiffDialog } from '@/components/presets/preset-diff-dialog'
import { ShapingPanel } from '@/components/presets/shaping-panel'
import { VariablesPanel } from '@/components/presets/variables-panel'
import { PromptPeekDialog } from '@/components/chat/prompt-peek-dialog'
import { TONES } from '@/components/ui/tone'
import { WorldTask } from '@/components/world/world-task'

const triggerOptions = ['normal', 'continue', 'impersonate', 'swipe', 'regenerate', 'quiet']

/**
 * Human labels + docs for the utility prompts, mirroring the standard
 * "Utility Prompts" drawer. The hints matter most for the blank-by-default
 * fields, where an empty box is a deliberate setting rather than an oversight.
 */
/** Same text apart from spacing: what the plugins' prompt defaults compare by too. */
const sameText = (a: string, b: string) => a.replace(/\s+/g, ' ').trim() === b.replace(/\s+/g, ' ').trim()

const UTILITY_PROMPT_META: Record<
  keyof Preset['utilityPrompts'],
  { labelKey: MsgKey; hintKey: MsgKey; placeholderKey?: MsgKey }
> = {
  impersonation: {
    labelKey: 'u.presetsView.impersonationPromptLabel' as const,
    hintKey: 'u.presetsView.impersonationPromptHint' as const,
  },
  continueNudge: {
    labelKey: 'u.presetsView.continueNudgeLabel' as const,
    hintKey: 'u.presetsView.continueNudgeHint' as const,
  },
  newChat: {
    labelKey: 'u.presetsView.newChatPromptLabel' as const,
    hintKey: 'u.presetsView.newChatPromptHint' as const,
  },
  groupNudge: {
    labelKey: 'u.presetsView.groupNudgeLabel' as const,
    hintKey: 'u.presetsView.groupNudgeHint' as const,
  },
  emptySend: {
    labelKey: 'u.presetsView.emptySendLabel' as const,
    hintKey: 'u.presetsView.emptySendHint' as const,
    placeholderKey: 'u.presetsView.emptySendPlaceholder' as const,
  },
  polish: {
    labelKey: 'u.presetsView.polishLabel' as const,
    hintKey: 'u.presetsView.polishHint' as const,
    placeholderKey: 'u.presetsView.polishPlaceholder' as const,
  },
}

export function PresetsView() {
  const t = useT()
  const presets = useApp((s) => s.presets)
  const updatePreset = useApp((s) => s.updatePreset)
  const setChatPreset = useApp((s) => s.setChatPreset)
  const duplicatePreset = useApp((s) => s.duplicatePreset)
  const deletePreset = useApp((s) => s.deletePreset)
  const activeChatId = useApp((s) => s.activeChatId)
  const chats = useApp((s) => s.chats)
  const __focus = useApp.getState().focusPresetId
  useEffect(() => { if (__focus) useApp.setState({ focusPresetId: null }) }, [])
  // the preset in use right now: the open chat's own, else the one new chats
  // start with. The view opens on it, since that's the one you're about to tweak.
  const activePresetId = chats.find((c) => c.id === activeChatId)?.presetId
  const activeId = activePresetId && presets.some((p) => p.id === activePresetId)
    ? activePresetId
    : (presets.find((p) => p.isDefault)?.id ?? null)
  const [selectedId, setSelectedId] = useState(__focus ?? activeId ?? presets[0]?.id ?? null)
  // two separate things, as in the chat's own Preset panel: this chat only, and what new chats start with
  const useInChat = (p: { id: ID; name: string }) => {
    if (!activeChatId) return
    void setChatPreset(activeChatId, { presetId: p.id }).then(() => toast.success(t('preset.usingInChat', { name: p.name })))
  }
  const makeDefault = (p: { id: ID; name: string }) => {
    updatePreset(p.id, { isDefault: true })
    toast.success(t('pc.madeDefault', { name: p.name }))
  }
  const [detailOpen, setDetailOpen] = useState(false)
  useGuidePlace('presets', presets.length > 0)
  const [peekOpen, setPeekOpen] = useState(false)
  const [confirm, confirmDialog] = useConfirm()
  const [diffOpen, setDiffOpen] = useState(false)
  const importRef = useRef<HTMLInputElement>(null)
  const preset = presets.find((p) => p.id === selectedId) ?? presets[0]

  const select = (id: string) => {
    setSelectedId(id)
    setDetailOpen(true)
  }
  // the guide's "Show me" wants an open preset (a phone shows the list first)
  useEffect(() => {
    const on = (e: Event) => {
      const id = selectedId ?? useApp.getState().presets[0]?.id
      if ((e as CustomEvent<string>).detail === 'presets' && id) select(id)
    }
    window.addEventListener(GUIDE_DETAIL_EVENT, on)
    return () => window.removeEventListener(GUIDE_DETAIL_EVENT, on)
  }, [selectedId])

  const importPreset = useApp((st) => st.importPreset)
  const handleImport = async (files: FileList | null) => {
    const file = files?.[0]
    if (!file || !preset) return
    // one file cannot be split: the bar moves by its steps
    const run = beginImport(tNow('imp.title.presets'), 1)
    run.start(file.name, tNow('imp.step.reading'))
    try {
      let json: unknown
      try { json = JSON.parse(await file.text()) } catch { toast.error(tNow('u.presetsView.invalidJson')); run.finish(false, tNow('u.presetsView.invalidJson')); return }
      run.step(tNow('imp.step.checking'), 0.3)
      try {
        const r = await importPreset(json, file.name.replace(/\.json$/i, ''), preset)
        run.step(tNow('imp.step.saving'), 0.9)
        setSelectedId(r.preset.id)
        toast.success(tNow('u.presetsView.imported', undefined, { name: r.preset.name, n: r.preset.sections.length, scripts: r.scripts ? tNow('u.presetsView.importedScripts', undefined, { n: r.scripts }) : '' }))
        announceImportReport(r.preset.name, r.report)
        run.finish(true)
      } catch (e) { toast.error(String((e as Error).message ?? e)); run.finish(false, String((e as Error).message ?? e)) }
    } finally { run.end() }
  }

    // presets accumulate for years; the sidebar pages through them
  const PRESET_PAGE = 100
  const [presetPage, setPresetPage] = useState(0)
  const pagedPresets = presets.slice(clampPage(presetPage, presets.length, PRESET_PAGE) * PRESET_PAGE, (clampPage(presetPage, presets.length, PRESET_PAGE) + 1) * PRESET_PAGE)

  return (
    <SectionPage section="presets" count={presets.length} hideOnPhone={detailOpen && !!preset}>
    <MasterDetail layoutId="presets"
      detailOpen={detailOpen && !!preset}
      onBack={() => setDetailOpen(false)}
      detailTitle={preset?.name}
      masterWidth="w-56"
      master={
        <aside data-guide="presets.list" className="flex h-full min-h-0 flex-col">
        <div className="flex items-center gap-2 border-b border-border px-3 py-2">
          <PaneTitle section="presets" icon={<SlidersHorizontal className="size-4 text-primary" aria-hidden="true" />} />
          {/* import lives here so mobile can import without opening a preset */}
          <input
            ref={importRef}
            type="file"
            accept=".json"
            className="sr-only"
            onChange={(e) => { handleImport(e.target.files); e.target.value = '' }}
            aria-label={t('u.presetsView.importPresetFile')}
          />
          <Button variant="ghost" size="sm" className="ml-auto size-7 p-0 max-md:size-10" onClick={() => importRef.current?.click()} aria-label={t('u.presetsView.importPreset')}>
            <ArrowSquareIn className="size-4" aria-hidden="true" />
          </Button>
          <Button variant="ghost" size="sm" className="size-7 p-0 max-md:size-10" onClick={() => { const src = preset ?? presets[0]; if (src) { const id = duplicatePreset(src.id); select(id) } }} aria-label={t('u.presetsView.newPresetCopy')}>
            <Plus className="size-4" aria-hidden="true" />
          </Button>
        </div>
        <ScrollArea className="min-h-0 flex-1">
          <ul className="flex flex-col p-1.5">
            {pagedPresets.map((p) => (
              <li key={p.id} className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => select(p.id)}
                  className={cn('relative flex min-h-11 min-w-0 flex-1 flex-col justify-center gap-0.5 rounded-md px-2 py-1.5 text-left text-sm max-md:min-h-12 max-md:pr-7', p.id === preset?.id ? 'bg-accent' : 'hover:bg-accent/50')}
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="min-w-0 flex-1 truncate">{p.name}</span>
                    {p.isDefault && <Star weight="fill" className="size-3.5 shrink-0 text-amber-500" role="img" aria-label={t('pc.default')} />}
                    {p.readOnly && <Lock className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />}
                  </span>
                  <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    {p.id === activeId && <Badge variant="secondary"><SealCheck aria-hidden="true" />{t('pv.inUse')}</Badge>}
                    <span>{t('pres.count', { on: p.sections.filter((s) => s.enabled).length, n: p.sections.length })}</span>
                  </span>
                  <CaretRight className="absolute right-2 top-1/2 size-4 -translate-y-1/2 text-muted-foreground md:hidden" aria-hidden="true" />
                </button>
                <DropdownMenu>
                  <DropdownMenuTrigger render={
                    <Button variant="ghost" size="icon-sm" className="size-7 shrink-0 text-muted-foreground max-md:size-10" aria-label={t('u.presetsView.actionsFor', { name: p.name })}>
                      <DotsThreeVertical className="size-4" aria-hidden="true" />
                    </Button>
                  } />
                  <DropdownMenuContent align="end">
                    {activeChatId && (
                      <DropdownMenuItem disabled={p.id === activePresetId} onClick={() => useInChat(p)}>
                        <ChatCircle className="size-4" aria-hidden="true" />{t('preset.useInChat')}
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem disabled={p.isDefault} onClick={() => makeDefault(p)} title={t('pc.makeDefaultTip')}>
                      <Star className="size-4" aria-hidden="true" />{t('pc.makeDefault')}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => { const id = duplicatePreset(p.id); select(id) }}>
                      <Copy className="size-4" aria-hidden="true" />{t('u.presetsView.duplicate')}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="text-destructive"
                      disabled={p.id === 'default' || presets.length <= 1}
                      onClick={() => void confirm({
                        title: t('u.presetsView.deletePresetTitle', { name: p.name }),
                        description: t('u.presetsView.deletePresetBody'),
                      }).then((yes) => {
                        if (!yes) return
                        deletePreset(p.id)
                        setSelectedId(presets.find((x) => x.id !== p.id)?.id ?? '')
                        setDetailOpen(false)
                      })}
                    >
                      <Trash className="size-4" aria-hidden="true" />{t('u.presetsView.delete')}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            ))}
          </ul>
          <Pager total={presets.length} page={clampPage(presetPage, presets.length, PRESET_PAGE)} pageSize={PRESET_PAGE} onPage={setPresetPage} />
        </ScrollArea>
      </aside>
      }
      detail={
        preset ? (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {/* header + part buttons scroll WITH the editor (mobile keyboard room) */}
          <ScrollArea className="min-h-0 flex-1">
          <header className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2">
            <Input
              value={preset.name}
              disabled={preset.readOnly}
              onChange={(e) => updatePreset(preset.id, { name: e.target.value })}
              className="h-9 w-full text-sm font-medium md:w-auto md:min-w-72 md:flex-1"
              aria-label={t('u.presetsView.presetName')}
            />
            {preset.readOnly && <Badge variant="outline">{t('u.presetsView.stockReadOnly')}</Badge>}
            <div className="ml-auto flex items-center justify-end gap-1.5">
              {preset.id === activeId ? (
                <Badge variant="secondary"><SealCheck aria-hidden="true" />{t('pv.inUse')}</Badge>
              ) : (
                <Button variant="outline" size="sm" className="max-md:h-10" title={activeChatId ? t('preset.useInChat') : t('pc.makeDefaultTip')}
                  onClick={() => (activeChatId ? useInChat(preset) : makeDefault(preset))}>{t('pv.use')}</Button>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger render={
                  <Button variant="ghost" size="icon-sm" className="max-md:size-10" aria-label={t('pv.more')} title={t('pv.more')}>
                    <DotsThreeVertical className="size-4" aria-hidden="true" />
                  </Button>
                } />
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuItem onClick={() => importRef.current?.click()}>
                    <ArrowSquareIn className="size-4" aria-hidden="true" />{t('pv.import')}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => {
                    // the saved setups of its Choices travel with the file (#526)
                    void useApp.getState().loadPresetSetups().then((setups) => {
                      downloadJson(presetExport(preset, useApp.getState().regexScripts, setups[preset.id]), `${preset.name.replace(/[^\w-]+/g, '_')}.json`)
                      toast.success(t('pv.exported'))
                    })
                  }}>
                    <Export className="size-4" aria-hidden="true" />{t('pv.export')}
                  </DropdownMenuItem>
                  <DropdownMenuItem disabled={presets.length < 2} onClick={() => setDiffOpen(true)}>
                    <GitDiff className="size-4" aria-hidden="true" />{t('pv.compare')}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => { const id = duplicatePreset(preset.id); setSelectedId(id) }}>
                    <Copy className="size-4" aria-hidden="true" />{t('pv.duplicate')}
                  </DropdownMenuItem>
                  <DropdownMenuItem disabled={preset.isDefault} onClick={() => makeDefault(preset)} title={t('pc.makeDefaultTip')}>
                    <Star className="size-4" aria-hidden="true" />{preset.isDefault ? t('pc.default') : t('pc.makeDefault')}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    className="text-destructive"
                    disabled={preset.readOnly || preset.id === 'default' || presets.length <= 1}
                    onClick={() => void confirm({
                      title: t('pv.deleteQ', { name: preset.name }),
                      description: t('pv.deleteHint'),
                    }).then((yes) => {
                      if (!yes) return
                      deletePreset(preset.id); setSelectedId(presets.find((p) => p.id !== preset.id)?.id ?? ''); setDetailOpen(false)
                    })}
                  >
                    <Trash className="size-4" aria-hidden="true" />{t('pv.delete')}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>

            <div className="px-4 pt-3">
              <Button data-guide="presets.peek" variant="outline" size="sm" className="max-md:h-10" onClick={() => setPeekOpen(true)}>
                <Eye className="size-3.5" aria-hidden="true" />{t('pv.peek')}
              </Button>
            </div>

            <div data-guide="presets.tabs" className="grid grid-cols-[repeat(auto-fit,minmax(min(9rem,45%),1fr))] gap-2 px-4 pt-3">
              <WorldTask showTitle testid="preset-part-samplers" title={t('u.presetsView.samplers')} tone="sky" icon={Faders} className="max-h-[90dvh] sm:max-w-3xl"
                summary={t('pres.sum.samplers')}>
                <div className={cn('flex flex-col gap-3 px-0.5 pb-1 [&>*]:w-full', preset.readOnly && 'pointer-events-none opacity-60')}>
                  <SamplersPanel preset={preset} />
                </div>
              </WorldTask>
              <WorldTask showTitle testid="preset-part-shaping" title={t('u.presetsView.shaping')} tone="violet" icon={MagicWand} className="max-h-[90dvh] sm:max-w-3xl"
                summary={t('pres.sum.shaping')}>
                <div className={cn('flex flex-col gap-3 px-0.5 pb-1 [&>*]:w-full', preset.readOnly && 'pointer-events-none opacity-60')}>
                  <ShapingPanel preset={preset} />
                </div>
              </WorldTask>
              <WorldTask showTitle testid="preset-part-utility" title={t('u.presetsView.utilityPrompts')} tone="amber" icon={Wrench} className="max-h-[90dvh] sm:max-w-3xl"
                summary={t('pres.sum.utility')}>
                <div className={cn('flex flex-col gap-3 px-0.5 pb-1 [&>*]:w-full', preset.readOnly && 'pointer-events-none opacity-60')}>
                  {(Object.entries(preset.utilityPrompts) as [keyof Preset['utilityPrompts'], string][]).map(([key, val]) => (
                    <div key={key} className="flex flex-col gap-1">
                      <div className="flex min-h-6 items-center justify-between gap-2">
                        <Label className="text-xs">{UTILITY_PROMPT_META[key] ? t(UTILITY_PROMPT_META[key].labelKey) : key}</Label>
                        {!preset.readOnly && key in DEFAULT_UTILITY_PROMPTS && !sameText(val, DEFAULT_UTILITY_PROMPTS[key]) && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-6 text-xs"
                            onClick={() => updatePreset(preset.id, { utilityPrompts: { ...preset.utilityPrompts, [key]: DEFAULT_UTILITY_PROMPTS[key] } })}
                          >
                            {t('preset.restoreDefault')}
                          </Button>
                        )}
                      </div>
                      <Textarea
                        value={val}
                        rows={2}
                        disabled={preset.readOnly}
                        onChange={(e) => updatePreset(preset.id, { utilityPrompts: { ...preset.utilityPrompts, [key]: e.target.value } })}
                        aria-label={UTILITY_PROMPT_META[key] ? t(UTILITY_PROMPT_META[key].labelKey) : key}
                        placeholder={UTILITY_PROMPT_META[key]?.placeholderKey ? t(UTILITY_PROMPT_META[key].placeholderKey!) : undefined}
                        className="text-sm"
                      />
                      {UTILITY_PROMPT_META[key]&& (
                        <p className="text-caption leading-relaxed text-muted-foreground">
                          {t(UTILITY_PROMPT_META[key].hintKey)}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </WorldTask>
              <WorldTask showTitle testid="preset-part-variables" title={t('u.presetsView.variables')} tone="emerald" icon={BracketsCurly} className="max-h-[90dvh] sm:max-w-3xl"
                summary={preset.variables?.length ? t('pres.sum.vars', { n: preset.variables.length }) : t('pres.sum.noVars')}>
                <div className={cn('flex flex-col gap-3 px-0.5 pb-1 [&>*]:w-full', preset.readOnly && 'pointer-events-none opacity-60')}>
                  <VariablesPanel preset={preset} />
                </div>
              </WorldTask>
              <WorldTask showTitle testid="preset-part-regex" title={t('preset.regexTab')} tone="pink" icon={CodeSimple} className="max-h-[90dvh] sm:max-w-3xl"
                summary={t('pres.sum.regex')}>
                <div className={cn('flex flex-col gap-3 px-0.5 pb-1 [&>*]:w-full', preset.readOnly && 'pointer-events-none opacity-60')}>
                  <PresetRegexPanel preset={preset} />
                </div>
              </WorldTask>
            </div>
            {preset.readOnly && (
              <div className="px-4 pt-3">
                <Button size="sm" className="max-md:h-10" onClick={() => { const id = duplicatePreset(preset.id); setSelectedId(id); toast.success(t('pv.copyMade')) }}>
                  {t('pv.editableCopy')}
                </Button>
              </div>
            )}
            <div className={cn('p-4', preset.readOnly && 'pointer-events-none opacity-60')}>
                {preset.readOnly && (
                  <p role="note" className="mb-3 rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                    {t('pv.stockNote')}
                  </p>
                )}
                <SectionEditor preset={preset} onSelect={select} />
              </div>
            </ScrollArea>

          <PromptPeekDialog
            open={peekOpen}
            onOpenChange={setPeekOpen}
            chatId={activeChatId ?? chats[0]?.id ?? null}
            title={t('u.presetsView.promptPeek', { name: preset.name })}
          />
          {confirmDialog}
          <PresetDiffDialog open={diffOpen} onOpenChange={setDiffOpen} preset={preset} />
        </div>
        ) : (
          <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">{t('u.presetsView.noPresets')}</div>
        )
      }
    />
    </SectionPage>
  )
}


/** Macros offered as one-tap hints under the prompt editors. */
const MACRO_HINTS = [
  '{{char}}', '{{user}}', '{{persona}}', '{{scenario}}', '{{time}}', '{{date}}',
  '{{random:a,b}}', '{{pick:a,b}}', '{{roll:d20}}', '{{lastMessage}}', '{{getvar::name}}', '{{setvar::name::value}}',
]
function SectionEditor({ preset, onSelect }: { preset: Preset; onSelect?: (id: string) => void }) {
  const t = useT()
  const updatePreset = useApp((s) => s.updatePreset)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [maximizedId, setMaximizedId] = useState<string | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const ro = preset.readOnly
  const library = preset.library ?? []
  // whole-row drag (press+move), plain click opens, live reorder preview —
  // exactly one commit on release
  const { containerRef, dragId, ordered, rowProps } = useDragList(preset.sections, (next) =>
    updatePreset(preset.id, { sections: next.map((s, i) => ({ ...s, order: i })) }))
  const upSection = (id: string, patch: Partial<PromptSection>) =>
    updatePreset(preset.id, { sections: preset.sections.map((s) => s.id === id ? { ...s, ...patch } : s) })
  /** Remove from the active order → the library (re-addable, never lost). */
  const removeToLibrary = (id: string) => {
    const sec = preset.sections.find((s) => s.id === id)
    if (!sec) return
    updatePreset(preset.id, {
      sections: preset.sections.filter((s) => s.id !== id).map((s, i) => ({ ...s, order: i })),
      library: [...library, sec],
    })
    setExpandedId(null)
  }
  /** Bring a library prompt (or a fresh known one) back into the order. */
  const addFromLibrary = (sec: PromptSection) => {
    updatePreset(preset.id, {
      sections: [...preset.sections, { ...sec, order: preset.sections.length }],
      library: library.filter((l) => l.id !== sec.id),
    })
    setExpandedId(sec.id)
    setAddOpen(false)
  }
  const addBlank = () => {
    const sec: PromptSection = {
      id: uid('sec'), name: tNow('pres.newPrompt'), enabled: true, role: 'system', marker: null, content: '',
      position: 'relative', depth: 4, order: preset.sections.length,
      injectionTriggers: [...triggerOptions], forbidOverrides: false, groupId: null,
    }
    updatePreset(preset.id, { sections: [...preset.sections, sec] })
    setExpandedId(sec.id)
    setAddOpen(false)
  }
  const deleteFromLibrary = (id: string) =>
    updatePreset(preset.id, { library: library.filter((l) => l.id !== id) })
  // Known marker identifiers that aren't currently placed (in order or library)
  const maximized = preset.sections.find((s) => s.id === maximizedId) ?? null
  const opened = preset.sections.find((s) => s.id === expandedId) ?? null

  const addGroup = () => {
    const g: SectionGroup = { id: uid('grp'), name: tNow('pres.newGroup'), wrapFormat: 'xml' }
    updatePreset(preset.id, { groups: [...(preset.groups ?? []), g] })
  }
  const upGroup = (id: ID, patch: Partial<SectionGroup>) =>
    updatePreset(preset.id, { groups: (preset.groups ?? []).map((g) => g.id === id ? { ...g, ...patch } : g) })
  const delGroup = (id: ID) => updatePreset(preset.id, {
    groups: (preset.groups ?? []).filter((g) => g.id !== id),
    sections: preset.sections.map((sec) => sec.groupId === id ? { ...sec, groupId: null } : sec),
  })
  const groupName = (id: ID | null) => (preset.groups ?? []).find((g) => g.id === id)?.name ?? null

  return (
    <div ref={containerRef} className="mx-auto flex max-w-3xl flex-col gap-1.5">
      {/* Groups: consecutive same-group sections merge into one wrapped block
          (xml tags or a markdown heading) at assembly */}
      {!ro && (preset.groups ?? []).length > 0 && (
        <div className="flex flex-col gap-1.5 rounded-md border border-border px-2.5 py-2">
          <p className="text-caption text-muted-foreground">{t('preset.groups.help')}</p>
          {(preset.groups ?? []).map((g) => (
            <div key={g.id} className="flex flex-wrap items-center gap-1.5">
              <Input
                value={g.name}
                onChange={(e) => upGroup(g.id, { name: e.target.value })}
                className="h-7 w-40 text-xs"
                aria-label={t('u.presetsView.groupName', { name: g.name })}
              />
              <Select value={g.wrapFormat} onValueChange={(v) => v && upGroup(g.id, { wrapFormat: v as never })}>
                <SelectTrigger className="h-7 w-28 text-caption" aria-label={t('u.presetsView.wrapFormatFor', { name: g.name })}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="xml">{t('u.presetsView.xmlTags')}</SelectItem>
                  <SelectItem value="markdown">{t('u.presetsView.markdownHeading')}</SelectItem>
                  <SelectItem value="none">{t('u.presetsView.mergeOnly')}</SelectItem>
                </SelectContent>
              </Select>
              <Button variant="ghost" size="icon-sm" className="text-muted-foreground hover:text-destructive" aria-label={t('u.presetsView.deleteGroup', { name: g.name })} onClick={() => delGroup(g.id)}>
                <Trash className="size-3.5" aria-hidden="true" />
              </Button>
            </div>
          ))}
        </div>
      )}
      {!ro && (
        <Button variant="ghost" size="sm" className="h-7 self-start text-caption text-muted-foreground" onClick={addGroup}>
          <Plus className="size-3.5" aria-hidden="true" /> {t('u.presetsView.addGroup')}
        </Button>
      )}
      {ordered.map((s) => {
        return (
          <div
            key={s.id}
            data-rowid={s.id}
            className={cn(
              'flex flex-col rounded-md border border-l-4',
              TONES[s.marker ? 'sky' : s.role === 'user' ? 'amber' : s.role === 'assistant' ? 'emerald' : 'violet'].fill,
              !s.enabled && 'opacity-50',
              expandedId === s.id && 'border-primary/60',
              dragId === s.id && 'opacity-50 ring-1 ring-primary/50',
            )}
          >
            {/* Row header — grab anywhere to drag, click to expand */}
            <div
              {...(ro ? {} : rowProps(s.id, () => setExpandedId(s.id)))}
              className={cn('flex flex-wrap items-center gap-2 px-2.5 py-2', !ro && 'cursor-grab active:cursor-grabbing')}
            >
              {!ro && <DotsSixVertical className="size-3.5 shrink-0 text-muted-foreground/60" aria-hidden="true" />}
              <Switch checked={s.enabled} disabled={ro} onCheckedChange={(v) => upSection(s.id, { enabled: v })} aria-label={t('u.presetsView.enable', { name: s.name })} />
              <span className="flex min-w-0 flex-1 items-center gap-2">
                <span className="truncate text-sm font-medium">{s.name}</span>
                {s.locked && (
                  <span className="shrink-0 text-muted-foreground" role="img" aria-label={t('u.presetsView.lockedByAuthor')} title={t('u.presetsView.lockedByAuthorTip')}>
                    <Lock className="size-3.5" aria-hidden="true" />
                  </span>
                )}
                {s.marker && <Badge variant="outline" className="shrink-0 text-caption">{s.marker}</Badge>}
                {s.content && <Badge variant="secondary" className="shrink-0 text-caption">{formatTokens(estimateTokens(s.content))} {t('u.presetsView.tok')}</Badge>}
              </span>
              {/* explicit open control — the whole-row tap can be claimed by
                  the drag gesture (touch hold, or browsers that don't
                  synthesize a click after our scroll blocker), so opening
                  must not depend on it. A real button never starts a drag. */}
              {ro ? (
                // a stock preset cannot be edited: a lock says so, a pencil promised an edit
                <span className="flex size-8 shrink-0 items-center justify-center text-muted-foreground" role="img" aria-label={t('u.presetsView.readOnlyStock')}>
                  <Lock className="size-4" aria-hidden="true" />
                </span>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 w-8 shrink-0 p-0"
                  onClick={() => setExpandedId(s.id)}
                  aria-label={t('u.presetsView.edit', { name: s.name })}
                  aria-haspopup="dialog"
                >
                  <PencilSimple className="size-4" aria-hidden="true" />
                </Button>
              )}
            </div>

          </div>
        )
      })}
      <Popover open={addOpen} onOpenChange={(o) => !ro && setAddOpen(o)}>
        <PopoverTrigger render={
          <Button variant="outline" size="sm" className="mt-1 w-fit text-xs" disabled={ro} aria-label={t('u.presetsView.addPrompt')}>
            <Plus className="size-3.5" aria-hidden="true" />{t('u.presetsView.addPrompt')}
          </Button>
        } />
        <PopoverContent align="start" className="w-72 p-2">
          <div className="flex flex-col gap-1">
            <button type="button" onClick={addBlank} className="flex items-center justify-between rounded-md px-2 py-1.5 text-left text-xs hover:bg-accent">
              <span>{t('u.presetsView.newCustomPrompt')}</span>
              <Badge variant="secondary" className="text-caption">{t('u.presetsView.text')}</Badge>
            </button>
            {library.length > 0 && (
              <>
                <p className="mt-1 px-2 text-caption font-semibold uppercase tracking-wider text-muted-foreground">
                  {t('u.presetsView.removed')}
                </p>
                {library.map((l) => (
                  <div key={l.id} className="flex items-center gap-1">
                    <button type="button" onClick={() => addFromLibrary(l)} className="flex min-w-0 flex-1 items-center justify-between rounded-md px-2 py-1.5 text-left text-xs hover:bg-accent">
                      <span className="truncate">{l.name}</span>
                      {l.marker && <Badge variant="outline" className="shrink-0 text-caption">{l.marker}</Badge>}
                    </button>
                    <Button
                      variant="ghost" size="sm" className="size-6 shrink-0 p-0 text-muted-foreground hover:text-destructive"
                      aria-label={t('u.presetsView.deleteForever', { name: l.name })} onClick={() => deleteFromLibrary(l.id)}
                    >
                      <Trash className="size-3" aria-hidden="true" />
                    </Button>
                  </div>
                ))}
              </>
            )}

          </div>
        </PopoverContent>
      </Popover>

      {/* One prompt's editor. Main Prompt is fully editable CUSTOM text (its content is the fallback when the
          character card has no system prompt of its own). Other engine markers are built by the engine (card
          fields, world info, history), but the engine HONORS typed content as an override — the nsfw marker's
          engine text is empty, so its text lives entirely here. Chat history is the one exception: its turns are
          inherently user/assistant, so its role stays fixed and there is nothing to override. */}
      <Dialog open={!!opened} onOpenChange={(o) => !o && setExpandedId(null)}>
        <DialogContent data-testid="prompt-popup" className="flex max-h-[90dvh] flex-col gap-3 overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="pr-10">{opened?.name}</DialogTitle>
          </DialogHeader>
          {opened && ((s: PromptSection) => (
            s.marker && s.marker !== 'main' ? (
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {s.marker === 'chatHistory' ? (
                    <span className="text-caption text-muted-foreground">
                      {t('u.presetsView.roleFixed')}
                    </span>
                  ) : (
                    <>
                      <span className="text-caption text-muted-foreground">{t('u.presetsView.sendAs')}</span>
                      <Select value={s.role} onValueChange={(v) => v && upSection(s.id, { role: v as never })}>
                        <SelectTrigger className="h-7 w-24 text-caption" aria-label={t('u.presetsView.role')} disabled={ro}><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="system">{t('u.presetsView.roleSystem')}</SelectItem>
                          <SelectItem value="user">{t('u.presetsView.roleUser')}</SelectItem>
                          <SelectItem value="assistant">{t('u.presetsView.roleAssistant')}</SelectItem>
                        </SelectContent>
                      </Select>
                      <span className="text-caption text-muted-foreground">
                        {s.marker === 'nsfw' ? t('u.presetsView.emptySendsNothing') : t('u.presetsView.emptyUsesEngine')}
                      </span>
                    </>
                  )}
                  <Button
                    variant="ghost" size="sm" className="ml-auto h-6 text-caption text-muted-foreground hover:text-foreground"
                    disabled={ro}
                    onClick={() => removeToLibrary(s.id)}
                  >
                    <LibraryIcon className="size-3" aria-hidden="true" />
                    {t('u.presetsView.remove')}
                  </Button>
                </div>
                {s.marker !== 'chatHistory' && (
                  <Textarea
                    value={s.content}
                    disabled={ro}
                    onChange={(e) => upSection(s.id, { content: e.target.value })}
                    aria-label={t('u.presetsView.contentAria', { name: s.name })}
                    className="max-h-96 min-h-20 font-mono text-xs"
                    style={{ fieldSizing: 'content' } as React.CSSProperties}
                  />
                )}
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Input
                    value={s.name}
                    disabled={ro}
                    onChange={(e) => upSection(s.id, { name: e.target.value })}
                    className="h-7 w-44 text-xs"
                    aria-label={t('u.presetsView.sectionName')}
                  />
                  <Select value={s.role} onValueChange={(v) => v && upSection(s.id, { role: v as never })}>
                    <SelectTrigger className="h-7 w-24 text-caption" aria-label={t('u.presetsView.role')} disabled={ro}><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="system">{t('u.presetsView.roleSystem')}</SelectItem>
                      <SelectItem value="user">{t('u.presetsView.roleUser')}</SelectItem>
                      <SelectItem value="assistant">{t('u.presetsView.roleAssistant')}</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={s.position} onValueChange={(v) => v && upSection(s.id, { position: v as never })}>
                    <SelectTrigger className="h-7 w-28 text-caption" aria-label={t('u.presetsView.position')} disabled={ro}><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="relative">{t('u.presetsView.positionRelative')}</SelectItem>
                      <SelectItem value="in-chat">{t('u.presetsView.positionInChat')}</SelectItem>
                    </SelectContent>
                  </Select>
                  {s.position === 'in-chat' && (
                    <Input type="number" value={s.depth} disabled={ro} onChange={(e) => upSection(s.id, { depth: Number(e.target.value) })} className="h-7 w-14 text-caption" aria-label={t('u.presetsView.depth')} />
                  )}
                  <Select value={s.groupId ?? 'none'} onValueChange={(v) => upSection(s.id, { groupId: v === 'none' ? null : v })}>
                    <SelectTrigger className="h-7 w-28 text-caption" aria-label={t('u.presetsView.groupFor', { name: s.name })} disabled={ro || !(preset.groups ?? []).length}>
                      <SelectValue>{(v) => v === 'none' ? t('u.presetsView.noGroup') : (groupName(v as ID) ?? t('u.presetsView.noGroup'))}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">{t('u.presetsView.noGroup')}</SelectItem>
                      {(preset.groups ?? []).map((g) => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <Input
                    value={s.condition ?? ''}
                    disabled={ro}
                    onChange={(e) => upSection(s.id, { condition: e.target.value })}
                    className="h-7 w-40 font-mono text-caption"
                    placeholder={t('u.presetsView.conditionPlaceholder')}
                    aria-label={t('u.presetsView.conditionFor', { name: s.name })}
                  />
                  <Button variant="ghost" size="icon-sm" className="ml-auto" onClick={() => setMaximizedId(s.id)} aria-label={t('u.presetsView.maximizeEditor')}>
                    <ArrowsOut aria-hidden="true" />
                  </Button>
                </div>

                {(s.locked || s.note) && (
                  <div className="flex flex-col gap-1 rounded-md bg-muted/50 px-2.5 py-2 text-caption text-muted-foreground">
                    {s.locked && (
                      <span className="flex items-center gap-1.5 font-medium text-foreground">
                        <Lock className="size-3.5 shrink-0" aria-hidden="true" />
                        {s.enabled ? t('u.presetsView.authorLockedOn') : t('u.presetsView.authorLockedOff')}
                      </span>
                    )}
                    {s.note && <p className="whitespace-pre-line"><span className="font-medium text-foreground">{t('u.presetsView.authorNote')} </span>{s.note}</p>}
                  </div>
                )}

                <Textarea
                  value={s.content}
                  disabled={ro}
                  onChange={(e) => upSection(s.id, { content: e.target.value })}
                  aria-label={t('u.presetsView.contentAria', { name: s.name })}
                  placeholder={s.marker === 'main' ? t('u.presetsView.mainPlaceholder') : t('u.presetsView.promptContent')}
                  className="max-h-96 min-h-28 font-mono text-xs"
                  style={{ fieldSizing: 'content' } as React.CSSProperties}
                />

                <div className="flex flex-wrap items-center gap-1 text-caption text-muted-foreground">
                  <span className="mr-1">{t('u.presetsView.macros')}</span>
                  {MACRO_HINTS.map((m) => (
                    <code key={m} className="rounded bg-muted px-1 py-0.5">{m}</code>
                  ))}
                </div>

                <div className="flex flex-col gap-2 rounded-md border border-primary/40 bg-primary/5 px-2.5 py-2">
                  <div className="flex flex-wrap items-center gap-2 text-caption text-muted-foreground">
                    <span>{t('u.presetsView.triggers')}</span>
                    {triggerOptions.map((tg) => (
                      <button
                        key={tg}
                        type="button"
                        disabled={ro}
                        onClick={() => upSection(s.id, { injectionTriggers: s.injectionTriggers.includes(tg) ? s.injectionTriggers.filter((x) => x !== tg) : [...s.injectionTriggers, tg] })}
                        className={cn('rounded-full border px-1.5 py-0.5', s.injectionTriggers.includes(tg) ? 'border-primary bg-primary/15 text-primary' : 'border-border')}
                      >
                        {tg}
                      </button>
                    ))}
                    <label className="ml-auto flex items-center gap-1">
                      <Switch checked={s.forbidOverrides} disabled={ro} onCheckedChange={(v) => upSection(s.id, { forbidOverrides: v })} aria-label={t('u.presetsView.forbidOverrides')} />
                      {t('u.presetsView.forbidOverrides')}
                    </label>
                  </div>

                  <div className="border-t border-primary/20 pt-1.5">
                    <Button
                      variant="ghost" size="sm" className="h-7 text-xs text-muted-foreground hover:text-foreground"
                      disabled={ro}
                      onClick={() => removeToLibrary(s.id)}
                    >
                      <LibraryIcon className="size-3.5" aria-hidden="true" />
                      {t('pres.remove')}
                    </Button>
                  </div>
                </div>
              </div>
            )
          ))(opened)}
        </DialogContent>
      </Dialog>

      {/* Maximized editor */}
      <Dialog open={!!maximized} onOpenChange={(o) => !o && setMaximizedId(null)}>
        <DialogContent className="flex h-[85dvh] flex-col sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {maximized?.name}
              {maximized?.marker && <Badge variant="outline" className="text-caption">{maximized.marker}</Badge>}
              <span className="ml-auto mr-6 text-xs font-normal text-muted-foreground">
                {maximized ? formatTokens(estimateTokens(maximized.content)) : 0} {t('unit.tok')}
              </span>
            </DialogTitle>
          </DialogHeader>
          {maximized && (
            <>
              <Textarea
                value={maximized.content}
                disabled={ro}
                onChange={(e) => upSection(maximized.id, { content: e.target.value })}
                aria-label={t('u.presetsView.contentMaximized', { name: maximized.name })}
                className="min-h-0 flex-1 resize-none font-mono text-sm"
              />
              <div className="flex flex-wrap items-center gap-1 text-caption text-muted-foreground">
                {MACRO_HINTS.map((m) => (
                  <code key={m} className="rounded bg-muted px-1 py-0.5">{m}</code>
                ))}
                <Button variant="outline" size="sm" className="ml-auto text-xs" onClick={() => setMaximizedId(null)}>
                  <X className="size-3.5" aria-hidden="true" />{t('u.presetsView.close')}
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

/** Regex scripts bound to this preset (scope 'preset'): the last tab of the
 *  preset editor. Lists what runs while the preset is active, binds existing
 *  scripts to it, makes new ones, unbinds back to global. */
function PresetRegexPanel({ preset }: { preset: Preset }) {
  const t = useT()
  const scripts = useApp((s) => s.regexScripts)
  const updateRegex = useApp((s) => s.updateRegex)
  const addRegex = useApp((s) => s.addRegex)
  const deleteRegex = useApp((s) => s.deleteRegex)
  const [confirm, confirmDialog] = useConfirm()
  const [bindId, setBindId] = useState('')
  const ro = preset.readOnly
  const bound = scripts
    .filter((r) => r.scope === 'preset' && r.scopeTargetId === preset.id)
    .sort((a, b) => a.order - b.order)
  // only free (global) scripts: binding one bound elsewhere would silently move it
  const candidates = scripts.filter((r) => r.scope === 'global')
  const pick = candidates.some((r) => r.id === bindId) ? bindId : ''

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <p className="text-xs font-medium">{t('preset.regexTitle')} · {bound.length}</p>
        {!ro && bound.length > 0 && (
          <Button
            variant="ghost" size="sm" className="ml-auto h-6 text-caption text-destructive"
            onClick={() => void confirm({
              title: t('preset.regexDeleteAllTitle', { n: bound.length }),
              description: t('preset.regexDeleteAllBody'),
            }).then((yes) => {
              if (!yes) return
              for (const r of bound) deleteRegex(r.id)
              toast.success(t('preset.regexDeleteAll'))
            })}
            aria-label={t('preset.regexDeleteAll')}
          >
            <Trash className="size-3" aria-hidden="true" />
            {t('preset.regexDeleteAll')}
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">{t('preset.regexHint')}</p>
      {bound.length === 0 && (
        <p className="rounded-md border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
          {t('preset.regexEmpty')}
        </p>
      )}
      {bound.map((r) => (
        <div key={r.id} className={cn('flex flex-wrap items-center gap-2 rounded-md border border-border px-2.5 py-1.5', !r.enabled && 'opacity-60')}>
          <Switch checked={r.enabled} disabled={ro} onCheckedChange={(v) => updateRegex(r.id, { enabled: v })} aria-label={t('pres.enable', { name: r.name })} />
          <span className="min-w-0 flex-1 truncate text-xs font-medium">{r.name}</span>
          <code className="hidden min-w-0 max-w-56 truncate font-mono text-caption text-muted-foreground sm:block">
            {r.find || '—'} → {r.replace || '—'}
          </code>
          <Button
            variant="ghost" size="sm" className="h-6 text-caption text-muted-foreground hover:text-foreground"
            disabled={ro}
            onClick={() => updateRegex(r.id, { scope: 'global', scopeTargetId: null })}
          >
            {t('preset.regexUnbind')}
          </Button>
        </div>
      ))}
      {!ro && (
        <div className="flex flex-wrap items-center gap-1.5">
          <Select value={pick} onValueChange={(v) => v && setBindId(v)} disabled={candidates.length === 0}>
            <SelectTrigger className="h-7 w-44 text-caption" aria-label={candidates.length === 0 ? t('preset.regexNoFree') : t('preset.regexPick')}>
              <SelectValue placeholder={candidates.length === 0 ? t('preset.regexNoFree') : t('preset.regexPick')} />
            </SelectTrigger>
            <SelectContent>
              {candidates.map((r) => (
                <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline" size="sm" className="h-7 text-xs"
            disabled={!pick}
            onClick={() => { if (!pick) return; updateRegex(pick, { scope: 'preset', scopeTargetId: preset.id }); setBindId(''); toast.success(t('preset.regexBind')) }}
          >
            {t('preset.regexBind')}
          </Button>
          <Button
            variant="outline" size="sm" className="h-7 text-xs"
            onClick={() => { const id = addRegex('preset'); updateRegex(id, { scopeTargetId: preset.id }); toast.success(t('preset.regexNew')) }}
          >
            <Plus className="size-3.5" aria-hidden="true" />{t('preset.regexNew')}
          </Button>
        </div>
      )}
      {confirmDialog}
    </div>
  )
}
