
import { useEffect, useRef, useState } from 'react'
import { useApp } from '@/lib/store'
import { PuzzlePiece, Asterisk, Translate, Image, Waveform, Database, SquaresFour, DiceFive, Wrench, Lightning, BookOpenText, Plug } from '@phosphor-icons/react'
import { cn } from '@/lib/utils'
import { j } from '@/lib/engine'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { RegexView } from '@/components/views/regex-view'
import { TranslationTab } from '@/components/extensions/translation-tab'
import { ImageGenTab } from '@/components/extensions/image-gen-tab'
import { TtsTab } from '@/components/extensions/tts-tab'
import { DataBankTab } from '@/components/extensions/data-bank-tab'
import { BackgroundsTab } from '@/components/extensions/backgrounds-tab'
import { PluginsTab } from '@/components/extensions/plugins-tab'
import { McpTab } from '@/components/extensions/mcp-tab'
import { PluginPanelView, type PluginPanelDescriptor } from '@/components/extensions/plugin-panel'
import { SectionPage, PaneTitle, useSectionHost } from '@/components/shell/section-page'
import { onExtensionsTab, takeExtensionsTab } from '@/lib/extensions-tab'
import { useT } from '@/hooks/use-t'
import { pluginText } from '@/lib/plugin-text'

// plugin-chosen icons resolve through this map; unknown names fall back
const PANEL_ICONS: Record<string, typeof DiceFive> = {
  dices: DiceFive, wrench: Wrench, zap: Lightning, book: BookOpenText, plug: Plug, blocks: SquaresFour,
}

function ToolGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 max-w-full items-center gap-1.5 max-md:flex-wrap">
      <span className="shrink-0 px-0.5 text-caption font-semibold uppercase tracking-widest text-muted-foreground/80">{label}</span>
      {children}
    </div>
  )
}

const TRIGGER_CLS = "flex-none gap-1.5"
// a group's tabs wrap onto a second line on a narrow screen instead of
// running off the edge (the strip's own h-8 is a variant class, so h-auto
// has to name the same variant to win)
const LIST_CLS = "h-auto min-w-0 flex-wrap justify-start group-data-horizontal/tabs:h-auto"

export function ExtensionsView() {
  const t = useT()
  // a "set it up" button elsewhere may ask for a tab (openExtensionsAt)
  const [asked] = useState(takeExtensionsTab)
  const [tab, setTab] = useState(asked ?? 'regex')
  // panels are PLUGIN-provided UI: every app plugin may export a uiPanel hook
  // (label, icon, items, fields); no plugin → no tabs
  const [panels, setPanels] = useState<PluginPanelDescriptor[]>([])
  // strip stays blank until the panel list resolves: rendering the static tabs
  // first makes plugin tabs PREPEND a frame later and yank the selection —
  // the visible "Regex flashes then jumps to Tool Calling" glitch
  const [ready, setReady] = useState(false)
  const pickedTab = useRef(asked !== null)
  useEffect(() => onExtensionsTab((t) => { pickedTab.current = true; setTab(t) }), [])
  const reloadPanels = () => j<{ panels: PluginPanelDescriptor[] }>('/__panels')
    .then((r) => { setPanels(Array.isArray(r.panels) ? r.panels : []); setReady(true) })
    .catch(() => { setPanels([]); setReady(true) })
  useEffect(() => { void reloadPanels() }, [])
  // plugin tabs lead the strip, so a fresh Tools visit opens on the first one
  const firstPanelValue = panels[0] ? `panel:${panels[0].label}` : null
  useEffect(() => {
    if (!pickedTab.current && firstPanelValue) setTab(firstPanelValue)
  }, [firstPanelValue])
  // "Open in Backgrounds" from a world: land on that tab (the tab reads and clears the folder)
  const focusFolder = useApp((s) => s.focusBackgroundFolderId)
  useEffect(() => {
    if (focusFolder) { pickedTab.current = true; setTab('backgrounds') }
  }, [focusFolder])

  // Header + tab strip scroll WITH the tab content (mobile keyboard room).
  // The regex tab is a full master/detail workspace with its own internal
  // scrolling — there the strip stays pinned above it so leaving the
  // workspace is always possible.
  // as a page the big title above says it; the compact bar is the drawer's
  const headerRow = useSectionHost() === 'drawer' ? (
    <header className="flex items-center gap-2 border-b border-border px-4 py-2.5">
      <PaneTitle section="extensions" icon={<PuzzlePiece className="size-4 text-primary" aria-hidden="true" />} />
    </header>
  ) : null
  // Grouped toolbar: plugin panels first, then text/voice generation,
  // then system tabs. Each group is its OWN TabsList pill (Base UI tabs only
  // lay out triggers that are direct children of a list — wrapper boxes
  // inside one shared list collapse and paint the tabs over the content).
  const strip = (
        <div className="border-b border-border bg-muted/20 px-3 py-2">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            {panels.length > 0 && (
              <ToolGroup label={t('ext.group.tools')}>
                <TabsList className={LIST_CLS}>
                  {panels.map((p) => {
                    const Icon = PANEL_ICONS[p.icon ?? ''] ?? PuzzlePiece
                    const value = `panel:${p.label}`
                    return (
                      <TabsTrigger key={value} value={value} className={TRIGGER_CLS}>
                        <Icon className="size-3.5" aria-hidden="true" /> {pluginText(p.label)}
                      </TabsTrigger>
                    )
                  })}
                </TabsList>
              </ToolGroup>
            )}
            <ToolGroup label={t('ext.group.text')}>
              <TabsList className={LIST_CLS}>
                <TabsTrigger value="regex" className={TRIGGER_CLS}><Asterisk className="size-3.5" aria-hidden="true" /> {t('u.extensionsView.regex')}</TabsTrigger>
                <TabsTrigger value="translation" className={TRIGGER_CLS}><Translate className="size-3.5" aria-hidden="true" /> {t('u.extensionsView.translation')}</TabsTrigger>
                <TabsTrigger value="image-gen" className={TRIGGER_CLS}><Image className="size-3.5" aria-hidden="true" /> {t('u.extensionsView.imageGeneration')}</TabsTrigger>
                <TabsTrigger value="tts" className={TRIGGER_CLS}><Waveform className="size-3.5" aria-hidden="true" /> {t('u.extensionsView.tts')}</TabsTrigger>
                <TabsTrigger value="data-bank" className={TRIGGER_CLS}><Database className="size-3.5" aria-hidden="true" /> {t('u.extensionsView.dataBank')}</TabsTrigger>
              </TabsList>
            </ToolGroup>
            <ToolGroup label={t('ext.group.system')}>
              <TabsList className={LIST_CLS}>
                <TabsTrigger value="backgrounds" className={TRIGGER_CLS}><Image className="size-3.5" aria-hidden="true" /> {t('u.extensionsView.backgrounds')}</TabsTrigger>
                <TabsTrigger value="mcp" className={TRIGGER_CLS}><Plug className="size-3.5" aria-hidden="true" /> {t('u.extensionsView.mcp')}</TabsTrigger>
                <TabsTrigger value="plugins" className={TRIGGER_CLS}><SquaresFour className="size-3.5" aria-hidden="true" /> {t('u.extensionsView.plugins')}</TabsTrigger>
              </TabsList>
            </ToolGroup>
          </div>
        </div>
  )

  return (
    <SectionPage section="extensions">
    <div className="flex h-full min-h-0 flex-col">
      {headerRow}
      {!ready ? (
        <div className="flex flex-col gap-3 p-4" role="status" aria-label={t('u.extensionsView.loading')}>
          <div className="h-9 w-full max-w-xl animate-pulse rounded-lg bg-muted" />
          <div className="h-24 w-full max-w-lg animate-pulse rounded-lg bg-muted/60" />
        </div>
      ) : (
      <Tabs value={tab} onValueChange={(v) => { if (v) { pickedTab.current = true; setTab(v) } }} className="flex min-h-0 flex-1 flex-col">
        {tab === 'regex' && (
          <>
            {strip}
            {/* Regex is a full master/detail workspace, so it renders full-bleed
                rather than inside the narrow settings column. */}
            <TabsContent value="regex" className="mt-0 min-h-0 flex-1 data-[state=inactive]:hidden">
              <RegexView />
            </TabsContent>
          </>
        )}
        <ScrollArea className={cn('min-h-0 flex-1', tab === 'regex' && 'hidden')}>
          {strip}
          <div className="mx-auto max-w-3xl p-4">
            <TabsContent value="translation" className="mt-0"><TranslationTab /></TabsContent>
            <TabsContent value="image-gen" className="mt-0"><ImageGenTab /></TabsContent>
            <TabsContent value="tts" className="mt-0"><TtsTab /></TabsContent>
            <TabsContent value="data-bank" className="mt-0"><DataBankTab /></TabsContent>
            <TabsContent value="backgrounds" className="mt-0"><BackgroundsTab /></TabsContent>
            <TabsContent value="mcp" className="mt-0"><McpTab /></TabsContent>
            <TabsContent value="plugins" className="mt-0"><PluginsTab /></TabsContent>
            {panels.map((p) => (
              <TabsContent key={`panel:${p.label}`} value={`panel:${p.label}`} className="mt-0">
                <PluginPanelView panel={p} reload={reloadPanels} />
              </TabsContent>
            ))}
          </div>
        </ScrollArea>
      </Tabs>
      )}
    </div>
    </SectionPage>
  )
}
