
import { beginImport, forEachImport } from "@/lib/import-progress"
import { t as tNow } from "@/lib/i18n"
import { useEffect, useMemo, useRef, useState } from "react"
import { Archive, BookOpen, MagnifyingGlass, Check, DownloadSimple, UploadSimple, Trash, FileCode, FileImage, FileText, Asterisk as RegexIcon, ArrowCounterClockwise, CaretRight } from '@phosphor-icons/react'
import { ProseColorsSection } from "@/components/settings/prose-colors-section"
import { CustomCssSection } from "@/components/settings/custom-css-section"
import { CardTasksSection } from "@/components/settings/card-tasks-section"
import { LeftoversRow } from "@/components/settings/leftovers-row"
import { HelperModelsSection } from "@/components/settings/helper-models-section"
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
import { resolveLanguage, t, type MsgKey } from "@/lib/i18n"
import type { AppSettings } from "@/lib/types"
import { extractCharaFromPng, regexExport, regexImport, regexScriptsOf } from "@/lib/interop"
import { downloadBlob, fileToRawBase64, importLorebookFiles, j } from "@/lib/engine"
import { addAssetsToBackup, importBackupFile } from "@/lib/backup-assets"
import { cn } from "@/lib/utils"
import { useConfirm } from "@/components/ui/confirm"
import { defaultSettings } from "@/lib/seed"
import { GuideSection } from "@/components/guide/guide-settings"

const VIEW_OPTIONS: [string, string, MsgKey?][] = [["portrait", "Portrait", "sprites.view.portrait"], ["bust", "Waist up", "sprites.view.bust"], ["full", "Full body", "sprites.view.full"]]

type ControlDef =
  | { kind: "switch"; key: keyof AppSettings; label: string; labelKey?: MsgKey; hintKey?: MsgKey; defaultOn?: boolean }
  | { kind: "slider"; key: keyof AppSettings; label: string; min: number; max: number; step: number; unit?: string }
  | { kind: "select"; key: keyof AppSettings; label: string; labelKey?: MsgKey; hintKey?: MsgKey; fallback?: string; options: [string, string, MsgKey?][] }

interface SectionDef {
  id: string
  label: string
  controls: ControlDef[]
  /** optional sub-blocks (heading + border each); a control in no group is not shown, so list them all */
  groups?: { label: string; keys: (keyof AppSettings)[] }[]
}

const SECTIONS: SectionDef[] = [
  {
    id: "appearance",
    label: "Appearance",
    groups: [
      { label: "Text", keys: ["language", "proseFont", "fontScale", "lineSpacing", "paragraphSpacing", "quoteStyle"] },
      { label: "Layout", keys: ["chatWidth", "uiScale", "avatarScale", "messageSpacing", "hideAvatars", "dayDividers"] },
      { label: "Motion", keys: ["reducedMotion"] },
    ],
    controls: [
      // NOTE: no light/dark pick here — the Themes section is the single
      // source of truth (a light theme like Daylight switches the mode).
      { kind: "select", key: "language", label: "Interface Language", options: [["en", "English"], ["uk", "Українська"]] },
      { kind: "select", key: "proseFont", label: "Chat Font", options: PROSE_FONTS.map((f) => [f.id, f.label]) },
      { kind: "select", key: "chatWidth", label: "Chat Width", options: [["full", "Full"], ["comfortable", "Comfortable"], ["compact", "Compact"]] },
      { kind: "slider", key: "fontScale", label: "Font Scale", min: 70, max: 150, step: 5, unit: "%" },
      { kind: "slider", key: "lineSpacing", label: "Line Spacing", min: 110, max: 220, step: 2, unit: "%" },
      { kind: "slider", key: "paragraphSpacing", label: "Paragraph Spacing", min: 0, max: 32, step: 1, unit: "px" },
      { kind: "slider", key: "uiScale", label: "UI Scale", min: 70, max: 140, step: 5, unit: "%" },
      { kind: "slider", key: "avatarScale", label: "Avatar Scale", min: 50, max: 200, step: 10, unit: "%" },
      { kind: "select", key: "messageSpacing", label: "Message Spacing", options: [["compact", "Compact"], ["cozy", "Cozy"], ["roomy", "Roomy"]] },
      { kind: "select", key: "quoteStyle", label: "Quote Style", options: [["default", "Default"], ["bold", "Bold"], ["glow", "Glow"], ["underline", "Underline"]] },
      { kind: "switch", key: "hideAvatars", label: "Hide Avatars" },
      { kind: "switch", key: "reducedMotion", label: "Reduced Motion" },
      { kind: "switch", key: "dayDividers", label: "Day Dividers" },
    ],
  },
  {
    id: "chat",
    label: "Chat Behavior",
    controls: [
      { kind: "switch", key: "sendOnEnter", label: "Send on Enter" },
      { kind: "switch", key: "upArrowEditLast", label: "Up Arrow Recalls Input History" },
      { kind: "switch", key: "spellCheck", label: "Spell check in the message box", labelKey: "composer.spellcheck", hintKey: "composer.spellcheckHint" },
      { kind: "switch", key: "autoCorrect", label: "Autocorrect in the message box", labelKey: "composer.autocorrect", hintKey: "composer.autocorrectHint" },
      { kind: "switch", key: "autoScroll", label: "Auto-scroll" },
      { kind: "switch", key: "confirmDeletions", label: "Confirm Deletions" },
      { kind: "switch", key: "askPresetOnNewChat", label: "Ask for the preset when a chat starts", labelKey: "pc.settings.ask", defaultOn: true },
      { kind: "switch", key: "showChanges", label: "Show what changed under the newest reply", labelKey: "dash.since.setting", hintKey: "dash.since.settingHint", defaultOn: true },
      { kind: "switch", key: "nicknameMacroOnly", label: "Nickname only in {{char}}", labelKey: "settings.nicknameMacroOnly", hintKey: "settings.nicknameMacroOnlyHint" },
      { kind: "switch", key: "showTimestamps", label: "Show Timestamps" },
      { kind: "switch", key: "showMessageIds", label: "Show Message IDs" },
      { kind: "switch", key: "showEdited", label: "Show Edited Markers" },
      { kind: "switch", key: "showTokens", label: "Show Token Counts" },
      { kind: "switch", key: "showCache", label: "Show Cached Tokens" },
      { kind: "switch", key: "showCost", label: "Show Chat Cost" },
      { kind: "switch", key: "italicNarration", label: "Italicize Narration" },
      { kind: "switch", key: "showModelIcons", label: "Show Model Badges" },
      { kind: "switch", key: "showGenTimer", label: "Show Generation Timer" },
      { kind: "switch", key: "expandMessageActions", label: "Expand Message Actions" },
      { kind: "switch", key: "showExpressionSprites", label: "Expression Sprites" },
      { kind: "select", key: "spriteAvatarView", label: "Sprite beside the text", labelKey: "sprites.place.settingAvatar", hintKey: "sprites.place.settingHint", fallback: "portrait", options: VIEW_OPTIONS },
      { kind: "select", key: "spriteWindowView", label: "Sprite in the windows", labelKey: "sprites.place.settingWindow", fallback: "bust", options: VIEW_OPTIONS },
      { kind: "switch", key: "showPlaceMap", label: "Places Map" },
      { kind: "slider", key: "messagesToLoad", label: "Messages to Load", min: 10, max: 200, step: 10 },
    ],
  },
  {
    id: "streaming",
    label: "Streaming",
    controls: [
      { kind: "select", key: "replyDisplay", label: "Show Replies", options: [["live", "As the model writes them"], ["whole", "When they are finished"]] },
      { kind: "slider", key: "streamingFps", label: "Streaming FPS", min: 10, max: 120, step: 5 },
      { kind: "switch", key: "reasoningAutoExpand", label: "Auto-expand Thinking" },
    ],
  },
]

export function SettingsView() {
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
  // deep-links (palette "Settings: …") open the section directly; the plain
  // Settings tab opens on the section LIST first — one tap to pick, like Chats.
  const initialSection = useRef(section)
  useEffect(() => {
    if (section !== initialSection.current) setDetailOpen(true)
  }, [section])

  const navItems = [
    ...SECTIONS.map((s) => ({ id: s.id, label: s.label })),
    { id: "themes", label: "Themes" },
    { id: "prose", label: "Prose Colors" },
    { id: "custom-css", label: "Custom CSS" },
    { id: "card-tasks", label: t("ct.app.nav", resolveLanguage(settings.language)) },
    { id: "helper-models", label: t("hm.nav", resolveLanguage(settings.language)) },
    { id: "studio-import", label: "Import" },
    { id: "data", label: "Data" },
    { id: "guide", label: t("guide.settings.title", resolveLanguage(settings.language)) },
  ]
  const activeLabel = navItems.find((n) => n.id === section)?.label ?? "Settings"

  const q = query.trim().toLowerCase()
  const matchedSections = useMemo(
    () => (q ? navItems.filter((n) => n.label.toLowerCase().includes(q)) : []),
    [q],
  )
  const filtered = useMemo(() => {
    if (!q) return null
    return SECTIONS.map((s) => ({ ...s, controls: s.controls.filter((c) => c.label.toLowerCase().includes(q)) })).filter(
      (s) => s.controls.length > 0,
    )
  }, [q])

  // Custom CSS is injected last, so a `.mes_text { font-family: … }` rule in it
  // beats the Chat Font picker — the picker then looks broken. Say so instead.
  const cssPinsProseFont = /\.mes_text[^{]*\{[^}]*font-family/i.test(settings.customCss)

  const renderControl = (c: ControlDef) => {
    // the stored value may be unset or an old string: show what is in effect
    const value = c.key === "language" ? resolveLanguage(settings.language) : settings[c.key]
    if (c.kind === "switch") {
      return (
        <label key={c.key} className="flex items-center justify-between gap-3 py-1.5 text-sm">
          <span className="flex min-w-0 flex-col">
            {c.labelKey ? t(c.labelKey, resolveLanguage(settings.language)) : c.label}
            {c.hintKey && <span className="text-caption text-muted-foreground">{t(c.hintKey, resolveLanguage(settings.language))}</span>}
          </span>
          <Switch checked={c.defaultOn ? value !== false : (value as boolean)} onCheckedChange={(v) => updateSettings({ [c.key]: v })} />
        </label>
      )
    }
    if (c.kind === "slider") {
      return (
        <div key={c.key} className="flex flex-col gap-1.5 py-1.5">
          <div className="flex items-center justify-between text-sm">
            <span>{c.label}</span>
            <span className="font-mono text-xs text-muted-foreground">{String(value)}{c.unit ?? ""}</span>
          </div>
          <Slider
            value={[value as number]}
            min={c.min}
            max={c.max}
            step={c.step}
            onValueChange={(v) => updateSettings({ [c.key]: Array.isArray(v) ? v[0] : v })}
            aria-label={c.label}
          />
        </div>
      )
    }
    const note = c.key === "proseFont" && cssPinsProseFont ? "Custom CSS is setting this font." : null
    return (
      <div key={c.key} className="flex items-center justify-between py-1.5 text-sm">
        <span className="flex flex-col">
          {c.labelKey ? t(c.labelKey, resolveLanguage(settings.language)) : c.label}
          {c.hintKey && <span className="text-caption text-muted-foreground">{t(c.hintKey, resolveLanguage(settings.language))}</span>}
          {note && <span className="text-xs text-muted-foreground">{note}</span>}
        </span>
        <Select value={(value as string | undefined) ?? c.fallback} onValueChange={(v) => v && updateSettings({ [c.key]: v, ...(c.key === 'language' ? { languageChosen: true } : {}) })}>
          <SelectTrigger className="w-40 shrink-0" aria-label={c.labelKey ? t(c.labelKey, resolveLanguage(settings.language)) : c.label}>
            {c.options.some((o) => o[2]) ? <SelectValue>{(v: string) => { const o = c.options.find(([x]) => x === v); return o?.[2] ? t(o[2], resolveLanguage(settings.language)) : o?.[1] ?? v }}</SelectValue> : <SelectValue />}
          </SelectTrigger>
          <SelectContent>
            {c.options.map(([val, label, key]) => (
              <SelectItem
                key={val}
                value={val}
                // the font picker previews itself: every option renders in its
                // own face, so the effect of a pick is visible before committing
                style={c.key === "proseFont" ? { fontFamily: PROSE_FONTS.find((f) => f.id === val)?.stack } : undefined}
              >
                {key ? t(key, resolveLanguage(settings.language)) : label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    )
  }

  // "Restore defaults" for the look fields only: the language follows the
  // browser, and the theme, colours and custom CSS have their own sections
  const APPEARANCE_RESET = (SECTIONS.find((x) => x.id === "appearance")?.controls ?? []).map((c) => c.key).filter((k) => k !== "language")
  const restoreAppearance = () =>
    void confirm({
      title: "Restore appearance defaults?",
      description: "Text, layout and motion settings go back to their defaults. Your language, theme, colours and custom CSS stay as they are.",
      actionLabel: "Restore",
      destructive: false,
    }).then((yes) => {
      if (!yes) return
      const d = defaultSettings()
      updateSettings(Object.fromEntries(APPEARANCE_RESET.map((k) => [k, d[k]])) as Partial<AppSettings>)
      toast.success("Appearance restored to defaults")
    })

  const renderSection = (s: SectionDef) => (
    <div key={s.id} className="flex flex-col gap-1">
      <div className="mb-1 flex items-center gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{s.label}</h3>
        {s.id === "appearance" && !q && (
          <Button variant="outline" size="sm" className="ml-auto h-8 text-xs max-md:h-10" onClick={restoreAppearance} data-testid="appearance-reset">
            <ArrowCounterClockwise className="size-3.5" aria-hidden="true" />Restore defaults
          </Button>
        )}
      </div>
      {s.groups ? (
        <div className="flex flex-col gap-4">
          {s.groups.map((g) => {
            const controls = s.controls.filter((c) => g.keys.includes(c.key))
            if (!controls.length) return null
            return (
              <div key={g.label} className="flex flex-col gap-1">
                <h4 className="text-xs font-medium text-foreground">{g.label}</h4>
                <div className="rounded-lg border border-border px-3 py-1.5">{controls.map(renderControl)}</div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="rounded-lg border border-border px-3 py-1.5">{s.controls.map(renderControl)}</div>
      )}
    </div>
  )

  // the search-results block, shared by the detail pane and (on a phone or in a
  // narrow window, where typing never opens the detail pane) the
  // master pane itself — otherwise the section list just sits there and
  // search reads as dead
  const searchResults = filtered ? (
    <>
      {matchedSections.length > 0 && (
        <div className="flex flex-col gap-1">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Sections</h3>
          <div className="flex flex-col rounded-lg border border-border p-1">
            {matchedSections.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => { setQuery(""); setSection(n.id); setDetailOpen(true) }}
                className="flex min-h-9 items-center rounded-md px-2.5 text-left text-sm transition-colors hover:bg-accent"
              >
                {n.label}
              </button>
            ))}
          </div>
        </div>
      )}
      {filtered.length > 0 ? (
        filtered.map(renderSection)
      ) : matchedSections.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No settings match &quot;{query}&quot;</p>
      ) : null}
    </>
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
                placeholder="Search settings"
                className="h-8 pl-7 text-sm"
                aria-label="Search settings"
              />
            </div>
          </div>
          <ScrollArea className="min-h-0 flex-1">
            {(isMobile || compact) && searchResults ? (
              <div className="flex flex-col gap-4 p-3">{searchResults}</div>
            ) : (
              <nav className="flex flex-col gap-0.5 p-1.5" aria-label="Settings sections">
                {navItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => { setQuery(""); setSection(item.id); setDetailOpen(true) }}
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
          <div className="mx-auto flex max-w-2xl flex-col gap-5 p-4">
            {searchResults ?? (section === "themes" ? (
              <ThemesSection themes={themes} activeThemeId={settings.activeThemeId} onPick={(id) => updateSettings({ activeThemeId: id })} />
            ) : section === "prose" ? (
              <ProseColorsSection />
            ) : section === "custom-css" ? (
              <CustomCssSection />
            ) : section === "card-tasks" ? (
              <CardTasksSection />
            ) : section === "helper-models" ? (
              <HelperModelsSection />
            ) : section === "studio-import" ? (
              <STImportSection />
            ) : section === "data" ? (
              <DataSection />
            ) : section === "guide" ? (
              <GuideSection />
            ) : (
              renderSection(SECTIONS.find((s) => s.id === section) ?? SECTIONS[0]!)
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
  themes: { id: string; name: string; colors: { accent: string; chatBg: string; userTint: string; charTint: string } }[]
  activeThemeId: string
  onPick: (id: string) => void
}) {
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Themes</h3>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {themes.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onPick(t.id)}
            className={cn(
              "flex items-center gap-3 rounded-lg border p-3 text-left transition-colors",
              activeThemeId === t.id ? "border-primary bg-accent" : "border-border hover:bg-accent/50",
            )}
          >
            <div className="flex gap-1" aria-hidden>
              {[t.colors.accent, t.colors.chatBg, t.colors.userTint, t.colors.charTint].map((color, i) => (
                <span key={i} className="size-4 rounded-full border border-border" style={{ backgroundColor: color }} />
              ))}
            </div>
            <span className="flex-1 text-sm">{t.name}</span>
            {activeThemeId === t.id && <Check className="size-4 text-primary" aria-label="Active theme" />}
          </button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Theme colors are applied live over the base design tokens. Override quote and narration colors in{" "}
        <SectionLink id="prose">Prose Colors</SectionLink>; <SectionLink id="custom-css">Custom CSS</SectionLink> is injected last and wins over everything.
      </p>
    </div>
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

function STImportSection() {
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
        toast.success(`Preset imported: ${r.preset.name} (${r.preset.sections.length} prompts${r.scripts ? `, ${r.scripts} regex scripts` : ""})`)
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
          if (!json) { toast.error(`${file.name}: no embedded character data found`); run.finish(false, "no embedded character data"); continue }
          cards.push(json)
        } else if (lower.endsWith(".charx")) {
          // a charx package IS a zip with card.json — the plugin unpacks it
          const r = await j<Record<string, unknown>>("/import/zip", {
            method: "POST",
            body: JSON.stringify({ zipBase64: await fileToRawBase64(file) }),
          })
          const got = (r.characters as string[] | undefined)?.length ?? 0
          if (got) toast.success(`${file.name}: card imported`)
          else toast.error(`${file.name}: no card.json in package`)
          run.finish(got > 0, got > 0 ? "" : "no card.json in package")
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
      } catch { ok = false; toast.error(`${file.name}: could not parse`) }
      run.finish(ok, ok ? "" : "could not parse")
    }
    if (cards.length && !run.cancelled()) {
      run.start("", tNow("imp.step.saving"))
      try {
        // the studio-import plugin normalizes raw card JSON into card.json files
        const r = await j<{ characters: string[]; regex: string[] }>("/import/batch", { method: "POST", body: JSON.stringify({ cards }) })
        // regex scripts a card carries arrive as that character's scripts
        const nScripts = r.regex?.length ?? 0
        toast.success(`Imported ${r.characters.length} character${r.characters.length === 1 ? "" : "s"}${nScripts ? `, ${nScripts} regex script${nScripts === 1 ? "" : "s"}` : ""}`)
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
        if (!valid.length) throw new Error("no valid regex scripts")
        run.step(tNow("imp.step.saving"), 0.5)
        const r = await j<{ regex: string[] }>("/import/batch", { method: "POST", body: JSON.stringify({ regex: valid }) })
        const ok = r.regex.length
        if (ok > 0) {
          toast.success(`${file.name}: ${ok} regex script${ok > 1 ? "s" : ""} imported`)
          await useApp.getState().hydrate()
          return true
        }
        throw new Error("no valid regex scripts")
      } catch (e) { throw new Error((e as Error).message || "invalid JSON") }
    })
  }

  const handleLorebooks = async (files: FileList | null) => {
    if (!files) return
    const ids = await importLorebookFiles(Array.from(files))
    if (!ids.length) return
    toast.success(`Imported ${ids.length} book${ids.length > 1 ? "s" : ""}`)
    await useApp.getState().hydrate()
  }

  const handleChats = async (files: FileList | null) => {
    if (!files) return
    const state = useApp.getState()
    const char = state.characters.find((c) => c.id === state.activeCharacterId) ?? state.characters.find((c) => !c.isGroup)
    if (!char) { toast.error("No character available to attach the chat to"); return }
    await forEachImport(tNow("imp.title.chats"), Array.from(files), (f) => f.name, async (file, run) => {
      try {
        const text = await file.text()
        run.step(tNow("imp.step.checking"), 0.3)
        // public chat jsonl: one message object per line — posted raw, the
        // studio-import plugin rebuilds the chat server-side and links it by name
        const lines = text.split("\n").filter((l) => l.trim()).map((l) => { try { return JSON.parse(l) } catch { return null } }).filter(Boolean)
        if (!lines.length) throw new Error("no messages found")
        run.step(tNow("imp.step.saving"), 0.5)
        const r = await j<{ chats: string[] }>("/import/batch", {
          method: "POST",
          body: JSON.stringify({ chats: [{ character: char.name, file: file.name.replace(/\.jsonl$/i, ""), lines }] }),
        })
        toast.success(`Chat imported to ${char.name} (${r.chats.length} new)`)
        return true
      } catch (e) { throw new Error((e as Error).message || "could not parse JSONL") }
    })
    await useApp.getState().hydrate()
  }

  const rows: { icon: typeof FileCode; title: string; desc: string; accept: string; ref: React.RefObject<HTMLInputElement | null>; onFiles: (f: FileList | null) => void }[] = [
    { icon: FileCode, title: "Presets", desc: "Chat-completion presets (prompts + order)", accept: ".json", ref: presetInput, onFiles: handlePresets },
    { icon: FileImage, title: "Characters", desc: "PNG / JSON / charx cards", accept: ".png,.json,.charx", ref: charInput, onFiles: handleCharacters },
    { icon: RegexIcon, title: "Regex scripts", desc: "Single script or array", accept: ".json", ref: regexInput, onFiles: handleRegex },
    { icon: BookOpen, title: "Lorebooks", desc: "World info JSON", accept: ".json", ref: loreInput, onFiles: handleLorebooks },
    { icon: FileText, title: "Chats", desc: "JSONL transcripts", accept: ".jsonl,.txt", ref: chatInput, onFiles: handleChats },
  ]

  const backupInput = useRef<HTMLInputElement>(null)
  const handleBackupZip = async (files: FileList | null) => {
    const f = files?.[0]
    if (!f) return
    const run = beginImport(tNow("imp.title.backup"), 1)
    run.start(f.name, tNow("imp.step.reading"))
    try {
      run.step(tNow("imp.step.pictures"), 0.15)
      const { summary: r, restored, failed, spriteCount } = await importBackupFile(f, (body) => j<Record<string, unknown>>("/import/zip", { method: "POST", body: JSON.stringify(body) }), (i, n) => run.step(tNow("imp.step.unpacking"), 0.3 + 0.6 * (i / n)))
      const parts = Object.entries(r)
        .filter(([, v]) => Array.isArray(v) && v.length)
        .map(([k, v]) => `${(v as unknown[]).length} ${k}`)
      if (spriteCount) parts.push(`${spriteCount} sprites`)
      if (restored) parts.push(tNow("backup.picturesRestored", undefined, { n: restored }))
      if (failed) toast.error(tNow("backup.picturesFailed", undefined, { n: failed }))
      toast.success(parts.length ? `Imported ${parts.join(", ")}` : "Nothing recognized in that zip")
      run.step(tNow("imp.step.refreshing"), 0.9)
      await useApp.getState().hydrate()
      run.finish(true)
      run.end(parts.length ? `Imported ${parts.join(", ")}` : "Nothing recognized in that zip")
    } catch (e) {
      toast.error(String((e as Error).message ?? e))
      run.finish(false, String((e as Error).message ?? e))
      run.end()
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Import</h3>
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-3 rounded-lg border border-border p-3">
          <Archive className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">Backup zip</p>
            <p className="truncate text-xs text-muted-foreground">Everything at once: characters, chats, personas, presets, worlds, regex</p>
          </div>
          <input
            ref={backupInput}
            type="file"
            accept=".zip,.charx"
            className="sr-only"
            onChange={(e) => { void handleBackupZip(e.target.files); e.target.value = "" }}
            aria-label="Restore Roleplay data from a zip"
          />
          <Button variant="outline" size="sm" onClick={() => backupInput.current?.click()}>
            <UploadSimple className="size-3.5" aria-hidden /> Choose file
          </Button>
        </div>
        {rows.map((r) => (
          <div key={r.title} className="flex items-center gap-3 rounded-lg border border-border p-3">
            <r.icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{r.title}</p>
              <p className="truncate text-xs text-muted-foreground">{r.desc}</p>
            </div>
            <input
              ref={r.ref}
              type="file"
              accept={r.accept}
              multiple
              className="sr-only"
              onChange={(e) => { r.onFiles(e.target.files); e.target.value = "" }}
              aria-label={`Import ${r.title}`}
            />
            <Button variant="outline" size="sm" onClick={() => r.ref.current?.click()}>
              <UploadSimple className="size-3.5" aria-hidden /> Choose files
            </Button>
          </div>
        ))}
      </div>
    </div>
  )
}

function DataSection() {
  const resetAll = useApp((s) => s.resetAll)
  const hydrate = useApp((s) => s.hydrate)
  const importInput = useRef<HTMLInputElement>(null)
  const [resetOpen, setResetOpen] = useState(false)
  const [busy, setBusy] = useState(false)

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
      toast.success("Backup exported", { description: [r.filename, ...notes].join(" · ") })
    } catch (e) {
      toast.error(String((e as Error).message ?? e))
    } finally { setBusy(false) }
  }

  /** Restore: the zip goes back through the studio-import plugin, which
   *  re-imports every entry it understands (PNG cards excluded — binary). */
  const handleImport = async (files: FileList | null) => {
    const file = files?.[0]
    if (!file) return
    setBusy(true)
    const run = beginImport(tNow("imp.title.backup"), 1)
    run.start(file.name, tNow("imp.step.reading"))
    try {
      run.step(tNow("imp.step.pictures"), 0.15)
      const imported = await importBackupFile(file, (body) => j<Record<string, unknown>>("/import/zip", { method: "POST", body: JSON.stringify(body) }), (i, n) => run.step(tNow("imp.step.unpacking"), 0.3 + 0.6 * (i / n)))
      const { restored, failed } = imported
      const summary = imported.summary as { characters?: string[]; lorebooks?: string[]; presets?: string[]; regex?: string[]; personas?: string[]; chats?: string[]; databank?: string[]; errors?: string[] }
      const n = (summary.characters?.length ?? 0) + (summary.lorebooks?.length ?? 0) + (summary.presets?.length ?? 0) + (summary.regex?.length ?? 0) + (summary.personas?.length ?? 0) + (summary.chats?.length ?? 0) + (summary.databank?.length ?? 0)
      if (failed) toast.error(tNow("backup.picturesFailed", undefined, { n: failed }))
      const notes = [
        restored ? tNow("backup.picturesRestored", undefined, { n: restored }) : "",
        summary.errors?.length ? `${summary.errors.length} skipped (incl. PNG cards, import those from Characters → Import)` : "",
      ].filter(Boolean)
      toast.success(`Restored ${n} items`, { description: notes.length ? notes.join(" · ") : undefined })
      run.step(tNow("imp.step.refreshing"), 0.9)
      await hydrate()
      run.finish(true)
      run.end(`Restored ${n} items`)
    } catch (e) {
      toast.error(String((e as Error).message ?? e))
      run.finish(false, String((e as Error).message ?? e))
      run.end()
    } finally { setBusy(false) }
  }

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Data</h3>
      <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
        <Button variant="outline" className="justify-start gap-2 bg-transparent" disabled={busy} onClick={() => void handleExport()}>
          <DownloadSimple className="size-4" aria-hidden /> Export Roleplay data (zip)
        </Button>
        <input
          ref={importInput}
          type="file"
          accept=".zip"
          className="sr-only"
          onChange={(e) => { void handleImport(e.target.files); e.target.value = "" }}
          aria-label="Import backup zip"
        />
        <Button variant="outline" className="justify-start gap-2 bg-transparent" disabled={busy} onClick={() => importInput.current?.click()}>
          <UploadSimple className="size-4" aria-hidden /> Restore Roleplay data (zip)
        </Button>
        <Button
          variant="outline"
          className="justify-start gap-2 bg-transparent text-destructive hover:text-destructive"
          onClick={() => setResetOpen(true)}
        >
          <Trash className="size-4" aria-hidden /> Reset look and local settings
        </Button>
        <LeftoversRow />
        <p className="text-[11px] text-muted-foreground">
          These cover Roleplay only: characters, chats, presets, lorebooks, personas, regex and the pictures they use. The whole profile (every app, Molfar, connections) is saved in Molfar Vertep's Settings › Backup.
          {canOpenSettingsTab() && (
            <>
              {' '}
              <button type="button" className="underline underline-offset-2 hover:text-foreground" onClick={() => void openSettingsTab('backup').catch((e: unknown) => toast.error(String((e as Error).message ?? e)))}>
                Open it
              </button>
            </>
          )}
        </p>
      </div>
      <AlertDialog open={resetOpen} onOpenChange={setResetOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reset look and settings?</AlertDialogTitle>
            <AlertDialogDescription>
              Theme, fonts, layout, custom CSS and chat behavior go back to their defaults. What you
              made stays: your own themes, shortcuts, tags, folders, voices, canvas boards, characters and chats.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => { resetAll(); toast.success("Look and settings are back to their defaults") }}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              Reset settings
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

