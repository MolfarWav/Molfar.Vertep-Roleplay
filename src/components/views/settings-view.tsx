
import { beginImport, forEachImport } from "@/lib/import-progress"
import { t as tNow } from "@/lib/i18n"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Archive, BookOpen, MagnifyingGlass, Check, Export, ArrowSquareIn, Trash, FileCode, FileImage, FileText, Asterisk as RegexIcon, ArrowCounterClockwise, CaretRight, CaretDown, Minus, Plus } from '@phosphor-icons/react'
import { ProseColorsSection } from "@/components/settings/prose-colors-section"
import { CustomCssSection } from "@/components/settings/custom-css-section"
import { LeftoversRow } from "@/components/settings/leftovers-row"
import { PROSE_FONTS } from "@/components/theme-applier"
import { toast } from "sonner"
import { canOpenSettingsTab, openSettingsTab } from "@/lib/shell-bridge"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Slider } from "@/components/ui/slider"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select"
import { useApp } from "@/lib/store"
import { announceImportReport } from "@/components/presets/import-report-dialog"
import { useT } from "@/hooks/use-t"
import { useIsMobile } from "@/hooks/use-mobile"
import { MasterDetail } from "@/components/shell/master-detail"
import { SectionPage } from "@/components/shell/section-page"
import { resolveLanguage, type MsgKey } from "@/lib/i18n"
import { openExtensionsAt } from '@/lib/extensions-tab'
import { CONTROL_SECTIONS, SETTINGS_SECTIONS, searchSettings, type ControlDef, type SearchItem, type SectionDef } from "@/lib/settings-index"
import { backupSummary, type BackupSummary } from "@/lib/backup-summary"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import type { AppSettings, ThemePreset } from "@/lib/types"
import { extractCharaFromPng, regexExport, regexImport, regexScriptsOf } from "@/lib/interop"
import { downloadBlob, fileToRawBase64, importLorebookFiles, j } from "@/lib/engine"
import { addAssetsToBackup, importBackupFile } from "@/lib/backup-assets"
import { cn } from "@/lib/utils"
import { useConfirm } from "@/components/ui/confirm"
import { defaultSettings } from "@/lib/seed"
import { GuideSection } from "@/components/guide/guide-settings"

/** Scrolls to the row a search hit (or a link) points at and tints it for a moment. */
function useMarkedRow(box: React.RefObject<HTMLDivElement | null>, row: string | null, done: () => void) {
  useEffect(() => {
    if (!row) return
    // after the section, and on a phone the detail pane, have mounted
    const id = setTimeout(() => {
      const el = box.current?.querySelector<HTMLElement>(`[data-set="${row}"]`)
      el?.scrollIntoView({ block: "center" })
      el?.animate?.([{ backgroundColor: "color-mix(in srgb, var(--primary) 30%, transparent)" }, { backgroundColor: "transparent" }], { duration: 2000, easing: "ease-in" })
      done()
    }, 120)
    return () => clearTimeout(id)
  }, [box, row, done])
}

export function SettingsView() {
  const tr = useT()
  const settings = useApp((s) => s.settings)
  const updateSettings = useApp((s) => s.updateSettings)
  const themes = useApp((s) => s.themes)
  const section = useApp((s) => s.selectedSettingsSection)
  const setSection = useApp((s) => s.setSettingsSection)
  const isMobile = useIsMobile()
  const [confirm, confirmDialog] = useConfirm()
  const [query, setQuery] = useState("")
  const [detailOpen, setDetailOpen] = useState(false)
  // a narrow window shows the section list first, like a phone
  const [compact, setCompact] = useState(false)
  // the folded blocks ("More") opened in this visit, by section
  const [unfolded, setUnfolded] = useState<Record<string, boolean>>({})
  const [marked, setMarked] = useState<string | null>(null)
  const detailRef = useRef<HTMLDivElement>(null)
  const clearMark = useCallback(() => setMarked(null), [])
  useMarkedRow(detailRef, marked, clearMark)
  // deep-links (palette "Settings: …") open the section directly; the plain
  // Settings tab opens on the section LIST first — one tap to pick, like Chats.
  const initialSection = useRef(section)
  useEffect(() => {
    if (section !== initialSection.current) setDetailOpen(true)
  }, [section])

  const lang = resolveLanguage(settings.language)
  const navItems = SETTINGS_SECTIONS.map((s) => ({ id: s.id, label: tr(s.labelKey) }))
  const activeLabel = navItems.find((n) => n.id === section)?.label ?? tr("nav.settings")
  const q = query.trim()
  const hits = useMemo(() => (q ? searchSettings(q, lang) : []), [q, lang])

  const open = (id: string, row = "") => {
    setQuery("")
    setSection(id)
    setDetailOpen(true)
    const folded = CONTROL_SECTIONS.find((s) => s.id === id)?.groups?.some((g) => g.folded && g.keys.includes(row as keyof AppSettings))
    if (folded) setUnfolded((u) => ({ ...u, [id]: true }))
    setMarked(row || null)
  }
  const openHit = (hit: SearchItem) => {
    if (hit.view) {
      setQuery("")
      const { setView } = useApp.getState()
      if (hit.tab) openExtensionsAt(hit.tab, setView)
      else setView(hit.view)
    }
    else open(hit.section, hit.row)
  }

  // Custom CSS is injected last, so a `.mes_text { font-family: … }` rule in it
  // beats the Chat Font picker — the picker then looks broken. Say so instead.
  const cssPinsProseFont = /\.mes_text[^{]*\{[^}]*font-family/i.test(settings.customCss)
  const defaults = useMemo(() => defaultSettings(), [])

  const renderControl = (c: ControlDef) => {
    // the stored value may be unset or an old string: show what is in effect
    const value = c.key === "language" ? lang : settings[c.key]
    const label = tr(c.labelKey)
    if (c.kind === "switch") {
      return (
        <label key={c.key} data-set={c.key} className="flex items-center justify-between gap-3 py-1.5 text-sm max-md:min-h-11">
          <span className="flex min-w-0 flex-col">
            {label}
            {c.hintKey && <span className="text-caption text-muted-foreground">{tr(c.hintKey)}</span>}
          </span>
          <Switch checked={c.defaultOn ? value !== false : (value as boolean)} onCheckedChange={(v) => updateSettings({ [c.key]: v })} />
        </label>
      )
    }
    if (c.kind === "slider") {
      const now = value as number
      const set = (v: number) => updateSettings({ [c.key]: Math.min(c.max, Math.max(c.min, v)) })
      const changed = now !== defaults[c.key]
      return (
        <div key={c.key} data-set={c.key} className="flex flex-col gap-1.5 py-1.5">
          <div className="flex items-center justify-between gap-2 text-sm">
            <span className="min-w-0">{label}</span>
            <span className="flex shrink-0 items-center gap-1">
              {changed && (
                <Button variant="ghost" size="icon-sm" className="max-md:size-10" onClick={() => set(defaults[c.key] as number)} aria-label={`${tr("stg.toDefault")}: ${label}`} title={tr("stg.toDefault")}>
                  <ArrowCounterClockwise aria-hidden="true" />
                </Button>
              )}
              <Button variant="outline" size="icon-sm" className="max-md:size-10" disabled={now <= c.min} onClick={() => set(now - c.step)} aria-label={tr("stg.less", { name: label })}>
                <Minus aria-hidden="true" />
              </Button>
              <span className="w-14 text-center font-mono text-xs text-muted-foreground">{String(now)}{c.unit ?? ""}</span>
              <Button variant="outline" size="icon-sm" className="max-md:size-10" disabled={now >= c.max} onClick={() => set(now + c.step)} aria-label={tr("stg.more", { name: label })}>
                <Plus aria-hidden="true" />
              </Button>
            </span>
          </div>
          <Slider
            value={[now]}
            min={c.min}
            max={c.max}
            step={c.step}
            onValueChange={(v) => updateSettings({ [c.key]: Array.isArray(v) ? v[0] : v })}
            aria-label={label}
          />
        </div>
      )
    }
    const note = c.key === "proseFont" && cssPinsProseFont ? tr("stg.proseFont.cssNote") : null
    const options = c.key === "proseFont" ? PROSE_FONTS.map((f) => [f.id, f.label] as const) : c.options
    const optionLabel = (o: (typeof options)[number]) => (o[2] ? tr(o[2]) : o[1])
    return (
      <div key={c.key} data-set={c.key} className="flex items-center justify-between gap-3 py-1.5 text-sm">
        <span className="flex min-w-0 flex-col">
          {label}
          {c.hintKey && <span className="text-caption text-muted-foreground">{tr(c.hintKey)}</span>}
          {note && <span className="text-caption text-muted-foreground">{note}</span>}
        </span>
        <Select value={(value as string | undefined) ?? c.fallback} onValueChange={(v) => v && updateSettings({ [c.key]: v, ...(c.key === 'language' ? { languageChosen: true } : {}) })}>
          <SelectTrigger className="w-40 shrink-0 max-md:min-h-10" aria-label={label}>
            <SelectValue>{(v: string) => { const o = options.find(([x]) => x === v); return o ? optionLabel(o) : v }}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {options.map((o) => (
              <SelectItem
                key={o[0]}
                value={o[0]}
                // the font picker previews itself: every option renders in its
                // own face, so the effect of a pick is visible before committing
                style={c.key === "proseFont" ? { fontFamily: PROSE_FONTS.find((f) => f.id === o[0])?.stack } : undefined}
              >
                {optionLabel(o)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    )
  }

  // "Restore defaults" for the look fields only: the language follows the
  // browser, and the theme, colours and custom CSS have their own sections
  const APPEARANCE_RESET = (CONTROL_SECTIONS.find((x) => x.id === "appearance")?.controls ?? []).map((c) => c.key).filter((k) => k !== "language")
  const restoreAppearance = () =>
    void confirm({
      title: tr("stg.appearance.restoreTitle"),
      description: tr("stg.appearance.restoreBody"),
      actionLabel: tr("stg.appearance.restoreAction"),
      destructive: false,
    }).then((yes) => {
      if (!yes) return
      const d = defaultSettings()
      updateSettings(Object.fromEntries(APPEARANCE_RESET.map((k) => [k, d[k]])) as Partial<AppSettings>)
      toast.success(tr("stg.appearance.restored"))
    })

  const renderSection = (s: SectionDef) => (
    <div key={s.id} className="flex flex-col gap-1">
      <div className="mb-1 flex items-center gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{tr(s.labelKey)}</h3>
        {s.id === "appearance" && (
          <Button variant="outline" size="sm" className="ml-auto h-8 text-xs max-md:h-10" onClick={restoreAppearance} data-testid="appearance-reset" data-set="appearance-reset">
            <ArrowCounterClockwise className="size-3.5" aria-hidden="true" />{tr("stg.appearance.restore")}
          </Button>
        )}
      </div>
      <div className="flex flex-col gap-4">
        {(s.groups ?? []).map((g) => {
          const controls = g.keys.flatMap((k) => s.controls.filter((c) => c.key === k))
          const rows = <div className="rounded-lg border border-border px-3 py-1.5">{controls.map(renderControl)}</div>
          if (g.folded) {
            return (
              <Collapsible key={g.labelKey} open={!!unfolded[s.id]} onOpenChange={(v) => setUnfolded((u) => ({ ...u, [s.id]: v }))} className="flex flex-col gap-1">
                <CollapsibleTrigger className="group/more flex min-h-9 items-center gap-1.5 rounded-md text-left text-xs font-medium text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 max-md:min-h-10">
                  <CaretDown className="size-3.5 -rotate-90 transition-transform group-data-[panel-open]/more:rotate-0" aria-hidden="true" />
                  {tr(g.labelKey)}
                </CollapsibleTrigger>
                <CollapsibleContent>{rows}</CollapsibleContent>
              </Collapsible>
            )
          }
          return (
            <div key={g.labelKey} className="flex flex-col gap-1">
              <h4 className="text-xs font-medium text-foreground">{tr(g.labelKey)}</h4>
              {rows}
            </div>
          )
        })}
      </div>
    </div>
  )

  // the search results, shared by the detail pane and (on a phone or in a narrow window, where typing
  // never opens the detail pane) the master pane itself
  const searchResults = q ? (
    hits.length ? (
      <div className="flex flex-col gap-1">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{tr("stg.results")}</h3>
        <div className="flex flex-col rounded-lg border border-border p-1" data-testid="settings-hits">
          {hits.map((hit) => {
            const where = hit.view === "models" ? null : hit.view ? tr("stg.inTools") : hit.row ? navItems.find((n) => n.id === hit.section)?.label : null
            return (
              <button
                key={`${hit.section}.${hit.row}.${hit.labelKey}`}
                type="button"
                onClick={() => openHit(hit)}
                className="flex min-h-10 flex-col justify-center rounded-md px-2.5 py-1 text-left text-sm transition-colors hover:bg-accent"
              >
                {tr(hit.labelKey)}
                {where && <span className="text-caption text-muted-foreground">{where}</span>}
              </button>
            )
          })}
        </div>
      </div>
    ) : (
      <p className="py-8 text-center text-sm text-muted-foreground">{tr("stg.noMatch", { q })}</p>
    )
  ) : null

  return (
    <SectionPage section="settings" hideOnPhone={detailOpen}>
    <MasterDetail layoutId="settings"
      detailOpen={detailOpen}
      onBack={() => setDetailOpen(false)}
      detailTitle={activeLabel}
      masterWidth="w-56"
      onCompact={setCompact}
      master={
        <div className="flex h-full min-h-0 flex-col">
          <div className="border-b border-border p-2">
            <div className="relative">
              <MagnifyingGlass className="absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={tr("stg.search")}
                className="h-8 pl-7 text-sm max-md:h-10"
                aria-label={tr("stg.search")}
              />
            </div>
          </div>
          <ScrollArea className="min-h-0 flex-1">
            {(isMobile || compact) && searchResults ? (
              <div className="flex flex-col gap-4 p-3">{searchResults}</div>
            ) : (
              <nav className="flex flex-col gap-0.5 p-1.5" aria-label={tr("stg.sections")}>
                {navItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => open(item.id)}
                    className={cn(
                      "relative flex min-h-11 items-center rounded-md px-3 text-left text-sm transition-colors max-md:min-h-12 max-md:pr-8",
                      section === item.id && !q ? "bg-accent text-accent-foreground" : "text-foreground hover:bg-accent/50",
                    )}
                  >
                    {item.label}
                    <CaretRight className="absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground md:hidden" aria-hidden="true" />
                  </button>
                ))}
              </nav>
            )}
          </ScrollArea>
        </div>
      }
      detail={
        <ScrollArea className="min-h-0 flex-1">
          <div ref={detailRef} className="mx-auto flex max-w-2xl flex-col gap-5 p-4">
            {searchResults ?? (section === "themes" ? (
              <ThemesSection themes={themes} activeThemeId={settings.activeThemeId} onPick={(id) => updateSettings({ activeThemeId: id })} />
            ) : section === "prose" ? (
              <ProseColorsSection />
            ) : section === "custom-css" ? (
              <CustomCssSection />
            ) : section === "studio-import" ? (
              <STImportSection onBackup={() => open("data", "data-restore")} />
            ) : section === "data" ? (
              <DataSection />
            ) : section === "guide" ? (
              <GuideSection />
            ) : (
              renderSection(CONTROL_SECTIONS.find((s) => s.id === section) ?? CONTROL_SECTIONS[0]!)
            ))}
          </div>
        </ScrollArea>
      }
    />
    {confirmDialog}
    </SectionPage>
  )
}

function ThemesSection({ themes, activeThemeId, onPick }: {
  themes: ThemePreset[]
  activeThemeId: string
  onPick: (id: string) => void
}) {
  const tr = useT()
  return (
    <div className="flex flex-col gap-3" data-set="theme">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{tr("stg.sec.themes")}</h3>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {themes.map((theme) => (
          <button
            key={theme.id}
            type="button"
            aria-pressed={activeThemeId === theme.id}
            onClick={() => onPick(theme.id)}
            className={cn(
              "flex flex-col gap-2 rounded-lg border p-2 text-left transition-colors",
              activeThemeId === theme.id ? "border-primary bg-accent" : "border-border hover:bg-accent/50",
            )}
          >
            <ThemeSample colors={theme.colors} />
            <span className="flex items-center gap-2 px-1 text-sm">
              <span className="min-w-0 flex-1 truncate">{theme.name}</span>
              {activeThemeId === theme.id && <Check className="size-4 text-primary" aria-label={tr("stg.themes.active")} />}
            </span>
          </button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        {tr("stg.themes.noteLead")}{" "}
        <SectionLink id="prose">{tr("stg.sec.prose")}</SectionLink>{tr("stg.themes.noteMid")}
        <SectionLink id="custom-css">{tr("stg.sec.css")}</SectionLink> {tr("stg.themes.noteTail")}
      </p>
    </div>
  )
}

/** A tiny chat in a theme's own colours: two lines of talk, the accent and a button. */
function ThemeSample({ colors: c }: { colors: ThemePreset["colors"] }) {
  const tr = useT()
  return (
    <span aria-hidden="true" className="flex flex-col gap-1 rounded-md border p-2 text-caption leading-snug" style={{ backgroundColor: c.chatBg, borderColor: c.borders, color: c.mainText }}>
      <span className="self-start rounded-md border px-2 py-1" style={{ backgroundColor: c.charTint, borderColor: c.borders }}>
        <span className="mr-1 inline-block size-2 rounded-full" style={{ backgroundColor: c.accent }} />
        <span style={{ color: c.quotes }}>{tr("stg.themes.sampleChar")}</span>
      </span>
      <span className="self-end rounded-md border px-2 py-1 italic" style={{ backgroundColor: c.userTint, borderColor: c.borders, color: c.italics }}>
        {tr("stg.themes.sampleUser")}
      </span>
      <span className="self-end rounded-md px-2 py-0.5 font-semibold" style={{ backgroundColor: c.cta || c.accent, color: c.chatBg }}>
        {tr("stg.themes.sampleButton")}
      </span>
    </span>
  )
}

function SectionLink({ id, children }: { id: string; children: React.ReactNode }) {
  const setSection = useApp((s) => s.setSettingsSection)
  return (
    <button type="button" onClick={() => setSection(id)} className="text-primary underline underline-offset-2 hover:no-underline">
      {children}
    </button>
  )
}

function STImportSection({ onBackup }: { onBackup: () => void }) {
  const tr = useT()
  const presetInput = useRef<HTMLInputElement>(null)
  const charInput = useRef<HTMLInputElement>(null)
  const regexInput = useRef<HTMLInputElement>(null)
  const chatInput = useRef<HTMLInputElement>(null)
  const loreInput = useRef<HTMLInputElement>(null)

  const handlePresets = async (files: FileList | null) => {
    if (!files) return
    const importPreset = useApp.getState().importPreset
    await forEachImport(tNow("imp.title.presets"), Array.from(files), (f) => f.name, async (file, run) => {
      try {
        run.step(tNow("imp.step.reading"), 0.1)
        const json = JSON.parse(await file.text())
        run.step(tNow("imp.step.checking"), 0.4)
        const r = await importPreset(json, file.name.replace(/\.json$/i, ""))
        toast.success(r.scripts ? tNow("stg.import.presetDoneScripts", undefined, { name: r.preset.name, n: r.preset.sections.length, s: r.scripts }) : tNow("stg.import.presetDone", undefined, { name: r.preset.name, n: r.preset.sections.length }))
        announceImportReport(r.preset.name, r.report)
        return true
      } catch (e) {
        // a plain sentence for the player; the parser's own text goes into the toast's description
        toast.error(tNow("imp.err.presetDamaged"), { description: (e as Error).message || "invalid JSON" })
        return false
      }
    })
  }

  const handleCharacters = async (files: FileList | null) => {
    if (!files) return
    const cards: unknown[] = []
    // one unit per file read, one for the batch that saves them
    const run = beginImport(tNow("imp.title.cards"), files.length + 1, { count: false })
    try {
    for (const file of Array.from(files)) {
      if (run.cancelled()) break
      run.start(file.name, tNow("imp.step.reading"))
      let ok = true
      try {
        const lower = file.name.toLowerCase()
        if (lower.endsWith(".png")) {
          const json = await extractCharaFromPng(file)
          if (!json) { toast.error(`${file.name}: ${tNow("stg.import.noCardData")}`); run.finish(false, tNow("stg.import.noCardData")); continue }
          cards.push(json)
        } else if (lower.endsWith(".charx")) {
          // a charx package IS a zip with card.json — the plugin unpacks it
          const r = await j<Record<string, unknown>>("/import/zip", {
            method: "POST",
            body: JSON.stringify({ zipBase64: await fileToRawBase64(file) }),
          })
          const got = (r.characters as string[] | undefined)?.length ?? 0
          if (got) toast.success(tNow("stg.import.cardDone", undefined, { file: file.name }))
          else toast.error(`${file.name}: ${tNow("stg.import.noCardJson")}`)
          run.finish(got > 0, got > 0 ? "" : tNow("stg.import.noCardJson"))
          continue
        } else {
          let json = JSON.parse(await file.text()) as Record<string, unknown>
          // native wrappers: unwrap the first card-shaped value
          if (!json || typeof json.name !== "string") {
            for (const key of ["character", "card", "data"]) {
              const inner = (json as Record<string, unknown>)?.[key]
              if (inner && typeof inner === "object" && typeof (inner as { name?: unknown }).name === "string") { json = inner as Record<string, unknown>; break }
            }
          }
          cards.push(json)
        }
      } catch { ok = false; toast.error(`${file.name}: ${tNow("stg.import.noParse")}`) }
      run.finish(ok, ok ? "" : tNow("stg.import.noParse"))
    }
    if (cards.length && !run.cancelled()) {
      run.start("", tNow("imp.step.saving"))
      try {
        // the studio-import plugin normalizes raw card JSON into card.json files
        const r = await j<{ characters: string[]; regex: string[] }>("/import/batch", { method: "POST", body: JSON.stringify({ cards }) })
        // regex scripts a card carries arrive as that character's scripts
        const nScripts = r.regex?.length ?? 0
        toast.success(nScripts ? tNow("stg.import.cardsDoneScripts", undefined, { n: r.characters.length, s: nScripts }) : tNow("stg.import.cardsDone", undefined, { n: r.characters.length }))
        run.step(tNow("imp.step.refreshing"))
        await useApp.getState().hydrate()
        run.finish(true)
      } catch (e) { toast.error(String((e as Error).message ?? e)); run.finish(false, String((e as Error).message ?? e)) }
    }
    } finally { run.end() }
  }

  const handleRegex = async (files: FileList | null) => {
    if (!files) return
    await forEachImport(tNow("imp.title.regex"), Array.from(files), (f) => f.name, async (file, run) => {
      try {
        const json = JSON.parse(await file.text())
        const arr = regexScriptsOf(json)
        // one round trip per FILE, not per script: a shared regex bundle runs
        // to dozens of scripts, and the normalizer takes them as a batch
        // every script goes through the importer and comes out in the portable shape (a Marinara file's
        // word placements and flags become the numbers the normalizer reads)
        const valid = arr.flatMap((item: unknown, i) => {
          const rx = regexImport(item)
          return rx ? [regexExport({ ...rx, id: "", order: i })] : []
        })
        if (!valid.length) throw new Error(tNow("stg.import.noRegex"))
        run.step(tNow("imp.step.saving"), 0.5)
        const r = await j<{ regex: string[] }>("/import/batch", { method: "POST", body: JSON.stringify({ regex: valid }) })
        const ok = r.regex.length
        if (ok > 0) {
          toast.success(tNow("stg.import.regexDone", undefined, { file: file.name, n: ok }))
          await useApp.getState().hydrate()
          return true
        }
        throw new Error(tNow("stg.import.noRegex"))
      } catch (e) { throw new Error((e as Error).message || tNow("stg.import.badJson")) }
    })
  }

  const handleLorebooks = async (files: FileList | null) => {
    if (!files) return
    const ids = await importLorebookFiles(Array.from(files))
    if (!ids.length) return
    toast.success(tNow("stg.import.booksDone", undefined, { n: ids.length }))
    await useApp.getState().hydrate()
  }

  const handleChats = async (files: FileList | null) => {
    if (!files) return
    const state = useApp.getState()
    const char = state.characters.find((c) => c.id === state.activeCharacterId) ?? state.characters.find((c) => !c.isGroup)
    if (!char) { toast.error(tNow("stg.import.noCharacter")); return }
    await forEachImport(tNow("imp.title.chats"), Array.from(files), (f) => f.name, async (file, run) => {
      try {
        const text = await file.text()
        run.step(tNow("imp.step.checking"), 0.3)
        // public chat jsonl: one message object per line — posted raw, the
        // studio-import plugin rebuilds the chat server-side and links it by name
        const lines = text.split("\n").filter((l) => l.trim()).map((l) => { try { return JSON.parse(l) } catch { return null } }).filter(Boolean)
        if (!lines.length) throw new Error(tNow("stg.import.noMessages"))
        run.step(tNow("imp.step.saving"), 0.5)
        const r = await j<{ chats: string[] }>("/import/batch", {
          method: "POST",
          body: JSON.stringify({ chats: [{ character: char.name, file: file.name.replace(/\.jsonl$/i, ""), lines }] }),
        })
        toast.success(tNow("stg.import.chatDone", undefined, { name: char.name, n: r.chats.length }))
        return true
      } catch (e) { throw new Error((e as Error).message || tNow("stg.import.noParse")) }
    })
    await useApp.getState().hydrate()
  }

  const rows: { id: string; icon: typeof FileCode; title: MsgKey; desc: MsgKey; accept: string; ref: React.RefObject<HTMLInputElement | null>; onFiles: (f: FileList | null) => void }[] = [
    { id: "presets", icon: FileCode, title: "stg.import.presets", desc: "stg.import.presetsDesc", accept: ".json", ref: presetInput, onFiles: handlePresets },
    { id: "characters", icon: FileImage, title: "stg.import.characters", desc: "stg.import.charactersDesc", accept: ".png,.json,.charx", ref: charInput, onFiles: handleCharacters },
    { id: "regex", icon: RegexIcon, title: "stg.import.regex", desc: "stg.import.regexDesc", accept: ".json", ref: regexInput, onFiles: handleRegex },
    { id: "lorebooks", icon: BookOpen, title: "stg.import.lorebooks", desc: "stg.import.lorebooksDesc", accept: ".json", ref: loreInput, onFiles: handleLorebooks },
    { id: "chats", icon: FileText, title: "stg.import.chats", desc: "stg.import.chatsDesc", accept: ".jsonl,.txt", ref: chatInput, onFiles: handleChats },
  ]

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{tr("stg.sec.import")}</h3>
      <div className="flex flex-col gap-2">
        {rows.map((r) => (
          <div key={r.id} data-set={`import-${r.id}`} className="flex items-center gap-3 rounded-lg border border-border p-3">
            <r.icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{tr(r.title)}</p>
              <p className="text-caption text-muted-foreground">{tr(r.desc)}</p>
            </div>
            <input
              ref={r.ref}
              type="file"
              accept={r.accept}
              multiple
              className="sr-only"
              onChange={(e) => { r.onFiles(e.target.files); e.target.value = "" }}
              aria-label={tr("stg.import.one", { name: tr(r.title) })}
            />
            <Button variant="outline" size="sm" className="max-md:h-10" onClick={() => r.ref.current?.click()}>
              <ArrowSquareIn className="size-3.5" aria-hidden /> {tr("stg.import.choose")}
            </Button>
          </div>
        ))}
        {/* one way to restore a backup: it says first what it will do */}
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed border-border p-3">
          <Archive className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">{tr("stg.import.backupTitle")}</p>
            <p className="text-caption text-muted-foreground">{tr("stg.import.backupDesc")}</p>
          </div>
          <Button variant="outline" size="sm" className="max-md:h-10" onClick={onBackup}>
            {tr("stg.import.backupGo")}
          </Button>
        </div>
      </div>
    </div>
  )
}

const SUMMARY_COUNTS = ["characters", "groups", "lorebooks", "presets", "regex", "personas", "themes", "chats", "databank"] as const

function DataSection() {
  const tr = useT()
  const resetAll = useApp((s) => s.resetAll)
  const hydrate = useApp((s) => s.hydrate)
  const lang = resolveLanguage(useApp((s) => s.settings.language))
  const importInput = useRef<HTMLInputElement>(null)
  const [resetOpen, setResetOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  // the chosen file waits here until the player has read what restoring it will do
  const [pending, setPending] = useState<{ file: File; summary: BackupSummary } | null>(null)

  /** Full backup: the engine zips every stored entity (characters, chats,
   *  presets, lorebooks, regex, personas) in the public interchange shapes. */
  const handleExport = async () => {
    setBusy(true)
    try {
      const r = await j<{ filename: string; base64: string }>("/export/backup")
      // the zip's files only point at pictures in the engine's store: add their bytes
      const withPictures = await addAssetsToBackup(r.base64).catch(() => null)
      downloadBlob(withPictures?.base64 ?? r.base64, r.filename)
      const notes = [
        withPictures?.included ? tNow("backup.pictures", undefined, { n: withPictures.included }) : "",
        withPictures?.missing ? tNow("backup.picturesMissing", undefined, { n: withPictures.missing }) : "",
        withPictures ? "" : tNow("backup.picturesSkipped"),
      ].filter(Boolean)
      toast.success(tNow("stg.data.saved"), { description: [r.filename, ...notes].join(" · ") })
    } catch (e) {
      toast.error(String((e as Error).message ?? e))
    } finally { setBusy(false) }
  }

  const choose = async (files: FileList | null) => {
    const file = files?.[0]
    if (!file) return
    const summary = backupSummary(new Uint8Array(await file.arrayBuffer()))
    if (summary) setPending({ file, summary })
    else toast.error(tNow("stg.data.askBad"))
  }

  /** Restore: the zip goes back through the studio-import plugin, which
   *  re-imports every entry it understands (also a SillyTavern backup). */
  const restore = async (file: File) => {
    setBusy(true)
    const run = beginImport(tNow("imp.title.backup"), 1)
    run.start(file.name, tNow("imp.step.reading"))
    try {
      run.step(tNow("imp.step.pictures"), 0.15)
      const { summary, restored, failed, spriteCount } = await importBackupFile(file, (body) => j<Record<string, unknown>>("/import/zip", { method: "POST", body: JSON.stringify(body) }), (i, n) => run.step(tNow("imp.step.unpacking"), 0.3 + 0.6 * (i / n)))
      const list = (key: string) => (summary[key] as unknown[] | undefined) ?? []
      const parts = SUMMARY_COUNTS.filter((k) => list(k).length).map((k) => tNow(`stg.data.n.${k}`, undefined, { n: list(k).length }))
      if (spriteCount) parts.push(tNow("stg.data.n.sprites", undefined, { n: spriteCount }))
      if (restored) parts.push(tNow("backup.picturesRestored", undefined, { n: restored }))
      if (failed) toast.error(tNow("backup.picturesFailed", undefined, { n: failed }))
      const done = parts.length ? tNow("stg.data.restored", undefined, { list: parts.join(", ") }) : tNow("stg.data.nothing")
      const skipped = list("errors").length
      toast.success(done, { description: skipped ? tNow("stg.data.skipped", undefined, { n: skipped }) : undefined })
      run.step(tNow("imp.step.refreshing"), 0.9)
      await hydrate()
      run.finish(true)
      run.end(done)
    } catch (e) {
      toast.error(String((e as Error).message ?? e))
      run.finish(false, String((e as Error).message ?? e))
      run.end()
    } finally { setBusy(false) }
  }

  const info = pending?.summary
  const counts = info ? { c: info.characters, n: info.chats } : { c: 0, n: 0 }

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{tr("stg.sec.data")}</h3>
      <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
        <p className="text-caption text-muted-foreground">{tr("stg.data.intro")}</p>
        <Button className="justify-start gap-2 max-md:h-11" disabled={busy} onClick={() => void handleExport()} data-set="data-save">
          <Export className="size-4" aria-hidden /> {tr("stg.data.save")}
        </Button>
        <input
          ref={importInput}
          tabIndex={-1}
          type="file"
          accept=".zip"
          className="sr-only"
          onChange={(e) => { void choose(e.target.files); e.target.value = "" }}
          aria-label={tr("stg.data.restore")}
        />
        <Button variant="outline" className="justify-start gap-2 bg-transparent max-md:h-11" disabled={busy} onClick={() => importInput.current?.click()} data-set="data-restore">
          <ArrowSquareIn className="size-4" aria-hidden /> {tr("stg.data.restore")}
        </Button>
        <p className="text-caption text-muted-foreground">
          {tr("stg.data.profile")}
          {canOpenSettingsTab() && (
            <>
              {' '}
              <button type="button" className="underline underline-offset-2 hover:text-foreground" onClick={() => void openSettingsTab('backup').catch((e: unknown) => toast.error(String((e as Error).message ?? e)))}>
                {tr("stg.data.profileOpen")}
              </button>
            </>
          )}
        </p>
      </div>
      <div className="flex flex-col gap-2 rounded-lg border border-border p-3" data-set="data-leftovers">
        <LeftoversRow />
      </div>
      {/* apart from the rest: the one action here that undoes choices */}
      <div className="mt-6 flex flex-col gap-2 border-t border-border pt-4">
        <Button
          variant="outline"
          className="justify-start gap-2 bg-transparent text-destructive hover:text-destructive max-md:h-11"
          onClick={() => setResetOpen(true)}
          data-set="data-reset"
        >
          <Trash className="size-4" aria-hidden /> {tr("stg.data.reset")}
        </Button>
      </div>
      <AlertDialog open={!!pending} onOpenChange={(o) => { if (!o) setPending(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tr("stg.data.askTitle")}</AlertDialogTitle>
            <AlertDialogDescription render={<div className="flex flex-col gap-2" />}>
              {info && (
                <>
                  <p className="break-all font-medium text-foreground">{pending?.file.name}</p>
                  <p>{info.date ? tr("stg.data.askFrom", { date: new Date(info.date).toLocaleDateString(lang === "uk" ? "uk-UA" : "en-GB", { dateStyle: "long" }), ...counts }) : tr("stg.data.askIn", counts)}</p>
                  <p>{tr("stg.data.askAdds")}</p>
                  {info.app && <p>{tr("stg.data.askReplaces")}</p>}
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("chats.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => { const file = pending?.file; setPending(null); if (file) void restore(file) }}>
              {tr("stg.data.restore")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={resetOpen} onOpenChange={setResetOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tr("stg.data.resetTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{tr("stg.data.resetBody")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("chats.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => { resetAll(); toast.success(tNow("stg.data.resetDone")) }}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {tr("stg.data.resetAction")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
