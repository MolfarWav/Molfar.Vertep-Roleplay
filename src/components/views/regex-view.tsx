
import { useEffect, useRef, useState } from "react"
import { Plus, Trash, Asterisk, Flask, X, CaretDown, CaretRight, SlidersHorizontal, Globe, UserCircle, Chats, ArrowSquareIn, Export } from '@phosphor-icons/react'
import { toast } from "sonner"
import { forEachImport } from "@/lib/import-progress"
import { t as tNow, type MsgKey } from "@/lib/i18n"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { useApp } from "@/lib/store"
import { regexImport, regexScriptsOf, regexExport, downloadJson } from "@/lib/interop"
import { uid } from "@/lib/tokens"
import type { RegexScript } from "@/lib/types"
import { cn } from "@/lib/utils"
import { MasterDetail } from "@/components/shell/master-detail"
import { useConfirm } from '@/components/ui/confirm'
import { runRegexSafe, type SafeRegexResult } from '@/lib/safe-regex'
import { useT } from "@/hooks/use-t"

const PLACEMENTS: [keyof RegexScript["placements"], MsgKey][] = [
  ["userInput", "rx.at.userInput"],
  ["aiOutput", "rx.at.aiOutput"],
  ["slash", "rx.at.slash"],
  ["wi", "rx.at.wi"],
  ["reasoning", "rx.at.reasoning"],
]

const SCOPE_LABEL: Record<RegexScript["scope"], MsgKey> = {
  global: "rx.scope.global",
  character: "rx.scope.character",
  chat: "rx.scope.chat",
  preset: "rx.scope.preset",
}


function HighlightedInput({ text, matches }: { text: string; matches: { start: number; end: number }[] }) {
  if (matches.length === 0) return <>{text}</>
  const parts: React.ReactNode[] = []
  let last = 0
  matches.forEach((mt, i) => {
    if (mt.start > last) parts.push(<span key={`t${i}`}>{text.slice(last, mt.start)}</span>)
    parts.push(
      <mark key={`m${i}`} className="rounded-sm bg-primary/25 text-foreground">
        {text.slice(mt.start, mt.end)}
      </mark>,
    )
    last = mt.end
  })
  if (last < text.length) parts.push(<span key="tail">{text.slice(last)}</span>)
  return <>{parts}</>
}

function TestSandbox({ script }: { script: RegexScript }) {
  const t = useT()
  const [input, setInput] = useState("Hello *waves* — this is a \"test\" message.\nShe said: \"Try the pattern here.\"")
  // runs in a Worker: a catastrophic-backtracking pattern must cost a
  // "timed out" badge, not the whole tab (the blank-screen bug)
  const [result, setResult] = useState<SafeRegexResult>({ ok: true, output: input, matches: [] })
  useEffect(() => {
    let alive = true
    void runRegexSafe(script.find, script.flags, script.replace, input, { trims: script.trimStrings, timeoutMs: 400 })
      .then((r) => { if (alive) setResult(r) })
    return () => { alive = false }
  }, [script.find, script.flags, script.replace, script.trimStrings, input])
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
      <div className="flex items-center gap-2">
        <Flask className="size-3.5 text-muted-foreground" aria-hidden />
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{t('u.regexView.testSandbox')}</span>
        {result.error ? (
          <Badge variant="destructive" className="ml-auto text-caption">{result.error}</Badge>
        ) : (
          <Badge variant="secondary" className="ml-auto text-caption">
            {(result.matches ?? []).length} {t('u.regexView.matchCount', { n: (result.matches ?? []).length })}
          </Badge>
        )}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label className="text-xs">{t('u.regexView.input')}</Label>
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            rows={5}
            className="font-mono text-xs"
            placeholder={t('u.regexView.pasteSample')}
          />
          <div className="min-h-10 whitespace-pre-wrap rounded-md border border-border/60 bg-muted/30 p-2 font-mono text-xs leading-relaxed">
            <HighlightedInput text={input} matches={result.matches ?? []} />
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label className="text-xs">{t('u.regexView.output')}</Label>
          <div className="min-h-full flex-1 whitespace-pre-wrap rounded-md border border-border bg-card p-2 font-mono text-xs leading-relaxed">
            {result.output || <span className="text-muted-foreground">{t('u.regexView.emptyOutput')}</span>}
          </div>
        </div>
      </div>
    </div>
  )
}

export function RegexView() {
  const t = useT()
  const scripts = useApp((s) => s.regexScripts)
  const characters = useApp((s) => s.characters)
  const chats = useApp((s) => s.chats)
  const presets = useApp((s) => s.presets)
  const updateRegex = useApp((s) => s.updateRegex)
  const addRegex = useApp((s) => s.addRegex)
  const deleteRegex = useApp((s) => s.deleteRegex)
  const [selectedId, setSelectedId] = useState<string | null>(scripts[0]?.id ?? null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [confirm, confirmDialog] = useConfirm()
  const [trimDraft, setTrimDraft] = useState("")
  const importRef = useRef<HTMLInputElement>(null)

  const selected = scripts.find((r) => r.id === selectedId) ?? null

  const select = (id: string | null) => {
    setSelectedId(id)
    setDetailOpen(id !== null)
  }
  const set = (patch: Partial<RegexScript>) => selected && updateRegex(selected.id, patch)

  const handleImport = async (files: FileList | null) => {
    if (!files) return
    let firstId: string | null = null
    // one unit per file on the shared progress card; a file that fails is listed there with its reason
    await forEachImport(tNow("imp.title.regex"), Array.from(files), (f) => f.name, async (file) => {
      let json: unknown
      try { json = JSON.parse(await file.text()) } catch { throw new Error("invalid JSON") }
      let ok = 0
      for (const item of regexScriptsOf(json)) {
        const rx = regexImport(item)
        if (rx) {
          const id = uid("rx")
          useApp.setState((s) => ({ regexScripts: [...s.regexScripts, { ...rx, id, order: s.regexScripts.length }] }))
          firstId ??= id
          ok++
        }
      }
      if (ok === 0) throw new Error("no valid regex scripts")
      toast.success(t('u.regexView.importedScripts', { name: file.name, n: ok }))
    })
    if (firstId) setSelectedId(firstId)
  }

  // ── Grouped master list: preset groups first (each under its preset
  // header), then global / character / chat, each in run order. Preset groups start collapsed
  // unless they hold the selection, so big preset packs don't flood the list.
  type RegexGroup = {
    key: string
    title: string
    kind: 'preset' | 'global' | 'character' | 'chat'
    targetId: string | null
    scripts: RegexScript[]
  }
  const presetById = new Map(presets.map((p) => [p.id, p]))
  const charById = new Map(characters.map((c) => [c.id, c]))
  const chatById = new Map(chats.map((c) => [c.id, c]))
  const groups: RegexGroup[] = (() => {
    const out: RegexGroup[] = []
    const presetBuckets = new Map<string | null, RegexScript[]>()
    const charBuckets = new Map<string | null, RegexScript[]>()
    const chatBuckets = new Map<string | null, RegexScript[]>()
    const global: RegexScript[] = []
    for (const s of scripts) {
      if (s.scope === 'preset') {
        const k = s.scopeTargetId ?? null
        presetBuckets.set(k, [...(presetBuckets.get(k) ?? []), s])
      } else if (s.scope === 'character') {
        const k = s.scopeTargetId ?? null
        charBuckets.set(k, [...(charBuckets.get(k) ?? []), s])
      } else if (s.scope === 'chat') {
        const k = s.scopeTargetId ?? null
        chatBuckets.set(k, [...(chatBuckets.get(k) ?? []), s])
      } else global.push(s)
    }
    // scripts run in list order: show them in it
    const byOrder = (a: RegexScript, b: RegexScript) => a.order - b.order
    for (const [pid, list] of [...presetBuckets.entries()].sort(([a], [b]) =>
      (presetById.get(a ?? '')?.name ?? '~~').localeCompare(presetById.get(b ?? '')?.name ?? '~~'))) {
      const p = pid ? presetById.get(pid) : undefined
      out.push({
        key: `preset:${pid ?? 'unbound'}`,
        title: p ? p.name : t('u.regexView.presetUnbound'),
        kind: 'preset', targetId: pid,
        scripts: [...list].sort(byOrder),
      })
    }
    if (global.length) out.push({ key: 'global', title: t('u.regexView.global'), kind: 'global', targetId: null, scripts: [...global].sort(byOrder) })
    for (const [cid, list] of charBuckets) {
      const c = cid ? charById.get(cid) : undefined
      out.push({ key: `char:${cid ?? 'unbound'}`, title: c ? c.name : t('u.regexView.characterUnbound'), kind: 'character', targetId: cid, scripts: [...list].sort(byOrder) })
    }
    for (const [cid, list] of chatBuckets) {
      const c = cid ? chatById.get(cid) : undefined
      out.push({ key: `chat:${cid ?? 'unbound'}`, title: c ? c.title : t('u.regexView.chatUnbound'), kind: 'chat', targetId: cid, scripts: [...list].sort(byOrder) })
    }
    return out
  })()
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const isCollapsed = (g: RegexGroup) => {
    if (collapsed[g.key] !== undefined) return collapsed[g.key]
    if (g.kind === 'preset') return !g.scripts.some((s) => s.id === selectedId)
    return false
  }
  const toggleGroup = (g: RegexGroup) => {
    const shut = isCollapsed(g)
    setCollapsed((c) => ({ ...c, [g.key]: !shut }))
  }
  const addToGroup = (g: RegexGroup) => {
    const id = addRegex(g.kind === 'global' ? 'global' : g.kind)
    if (g.targetId) updateRegex(id, { scopeTargetId: g.targetId })
    setCollapsed((c) => ({ ...c, [g.key]: false }))
    select(id)
  }
  const deleteGroup = (g: RegexGroup) => {
    void confirm({
      title: t('u.regexView.deleteGroupTitle', { n: g.scripts.length, title: g.title }),
      description: t('u.regexView.deleteGroupDescription'),
    }).then((yes) => {
      if (!yes) return
      const ids = new Set(g.scripts.map((s) => s.id))
      for (const s of g.scripts) deleteRegex(s.id)
      if (selectedId && ids.has(selectedId)) {
        const next = scripts.find((r) => !ids.has(r.id))?.id ?? null
        setSelectedId(next)
        setDetailOpen(false)
      }
      toast.success(t('u.regexView.deletedScripts', { n: ids.size }))
    })
  }
  const GROUP_ICON = { preset: SlidersHorizontal, global: Globe, character: UserCircle, chat: Chats } as const
  const renderRow = (script: RegexScript) => (
    <button
      key={script.id}
      type="button"
      onClick={() => select(script.id)}
      className={cn(
        "flex min-h-11 items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors",
        selectedId === script.id ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-accent/50",
      )}
    >
      <Asterisk className="size-3.5 shrink-0" />
      <span className="min-w-0 flex-1 truncate">{script.name}</span>
      {script.scope !== "global" && (
        <span className="shrink-0 rounded bg-muted px-1 text-caption uppercase text-muted-foreground">
          {t(SCOPE_LABEL[script.scope])}
        </span>
      )}
      <span
        className={cn("size-1.5 shrink-0 rounded-full", script.enabled ? "bg-cta" : "bg-muted-foreground/30")}
        aria-hidden
      />
    </button>
  )

  return (
    <>
    <MasterDetail layoutId="regex"
      detailOpen={detailOpen && !!selected}
      onBack={() => setDetailOpen(false)}
      detailTitle={selected?.name}
      master={
        <div className="flex h-full min-h-0 flex-col">
        <div className="flex items-center justify-between border-b border-border px-3 py-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{t('u.regexView.regexScripts')}</span>
          <div className="flex items-center gap-0.5">
            <input
              ref={importRef}
              type="file"
              accept=".json"
              multiple
              className="hidden"
              onChange={(e) => { handleImport(e.target.files); e.target.value = "" }}
            />
            <Button
              variant="ghost"
              size="icon"
              className="size-6"
              onClick={() => importRef.current?.click()}
              aria-label={t('u.regexView.importRegexScripts')}
              title={t('u.regexView.importRegexScripts')}
            >
              <ArrowSquareIn className="size-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="size-6"
              onClick={() => select(addRegex("global"))}
              aria-label={t('u.regexView.addRegexScript')}
            >
              <Plus className="size-3.5" />
            </Button>
          </div>
        </div>
        <ScrollArea className="flex-1">
          <div className="flex flex-col gap-1.5 p-1.5">
            {groups.map((g) => {
              const GIcon = GROUP_ICON[g.kind]
              const shut = isCollapsed(g)
              return (
                <div key={g.key} className="overflow-hidden rounded-lg border border-border/50">
                  <div className="flex items-center gap-0.5 bg-muted/50 py-0.5 pl-1 pr-0.5">
                    <button
                      type="button"
                      onClick={() => toggleGroup(g)}
                      aria-expanded={!shut}
                      title={shut ? t('u.regexView.expandTitle', { title: g.title }) : t('u.regexView.collapseTitle', { title: g.title })}
                      className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md px-1 py-1.5 text-left hover:bg-accent/50"
                    >
                      {shut ? <CaretRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" /> : <CaretDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />}
                      <GIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate text-xs font-semibold">{g.title}</span>
                      <span className="shrink-0 rounded-full bg-muted px-1.5 py-0.5 text-caption tabular-nums text-muted-foreground">
                        {g.scripts.length}
                      </span>
                    </button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-6 shrink-0"
                      onClick={() => addToGroup(g)}
                      aria-label={t('u.regexView.addScriptTo', { title: g.title })}
                      title={t('u.regexView.addScriptTo', { title: g.title })}
                    >
                      <Plus className="size-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-6 shrink-0 text-muted-foreground hover:text-destructive"
                      onClick={() => deleteGroup(g)}
                      aria-label={t('u.regexView.deleteAllTitle', { n: g.scripts.length, title: g.title })}
                      title={t('u.regexView.deleteAllScriptsOf', { title: g.title })}
                    >
                      <Trash className="size-3.5" />
                    </Button>
                  </div>
                  {!shut && (
                    <div className="flex flex-col gap-0.5 p-1">
                      {g.scripts.map(renderRow)}
                    </div>
                  )}
                </div>
              )
            })}
            {scripts.length === 0 && <p className="px-2 py-4 text-center text-xs text-muted-foreground">{t('u.regexView.noScriptsYet')}</p>}
          </div>
        </ScrollArea>
        </div>
      }
      detail={
        selected ? (
        <ScrollArea className="min-h-0 flex-1">
          <div className="mx-auto flex max-w-2xl flex-col gap-4 p-4">
            <div className="flex items-center gap-2">
              <Input
                value={selected.name}
                onChange={(e) => set({ name: e.target.value })}
                className="text-sm font-medium"
                aria-label={t('u.regexView.scriptName')}
              />
              <Switch checked={selected.enabled} onCheckedChange={(v) => set({ enabled: v })} aria-label={t('u.regexView.enabled')} />
              <Button
                variant="ghost"
                size="icon"
                className="size-8 text-muted-foreground"
                onClick={() => { downloadJson(regexExport(selected), `${selected.name.replace(/[^\w-]+/g, "_")}.json`); toast.success(t('u.regexView.exportedRegexScript')) }}
                aria-label={t('u.regexView.exportScript')}
                title={t('u.regexView.exportRegexScript')}
              >
                <Export className="size-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="size-8 text-muted-foreground hover:text-destructive"
                onClick={() => void confirm({
                  title: t('rx.deleteQ', { name: selected.name }),
                  description: t('u.regexView.deleteScriptDescription'),
                }).then((yes) => {
                  if (!yes) return
                  const next = scripts.find((r) => r.id !== selected.id)?.id ?? null
                  deleteRegex(selected.id)
                  setSelectedId(next)
                  setDetailOpen(false)
                })}
                aria-label={t('u.regexView.deleteScript')}
              >
                <Trash className="size-4" />
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label className="text-xs">{t('u.regexView.scope')}</Label>
                <Select
                  value={selected.scope}
                  onValueChange={(v) => set({ scope: v as RegexScript["scope"], scopeTargetId: null })}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="global">{t('rx.scope.global')}</SelectItem>
                    <SelectItem value="character">{t('u.regexView.character')}</SelectItem>
                    <SelectItem value="chat">{t('u.regexView.chat')}</SelectItem>
                    <SelectItem value="preset">{t('u.regexView.preset')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {selected.scope === "character" && (
                <div className="flex flex-col gap-1.5">
                  <Label className="text-xs">{t('u.regexView.character')}</Label>
                  <Select value={selected.scopeTargetId ?? ""} onValueChange={(v) => set({ scopeTargetId: v })}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder={t('u.regexView.pickCharacter')} />
                    </SelectTrigger>
                    <SelectContent>
                      {characters.filter((c) => !c.isGroup).map((c) => (
                        <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              {selected.scope === "chat" && (
                <div className="flex flex-col gap-1.5">
                  <Label className="text-xs">{t('u.regexView.chat')}</Label>
                  <Select value={selected.scopeTargetId ?? ""} onValueChange={(v) => set({ scopeTargetId: v })}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder={t('u.regexView.pickChat')} />
                    </SelectTrigger>
                    <SelectContent>
                      {chats.map((c) => (
                        <SelectItem key={c.id} value={c.id}>{c.title}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              {selected.scope === "preset" && (
                <div className="flex flex-col gap-1.5">
                  <Label className="text-xs">{t('u.regexView.preset')}</Label>
                  <Select value={selected.scopeTargetId ?? ""} onValueChange={(v) => set({ scopeTargetId: v })}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder={t('u.regexView.pickPreset')} />
                    </SelectTrigger>
                    <SelectContent>
                      {presets.map((p) => (
                        <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            <div className="grid grid-cols-[1fr_auto] gap-3">
              <div className="flex flex-col gap-1.5">
                <Label className="text-xs">{t('u.regexView.findRegex')}</Label>
                <Input
                  value={selected.find}
                  onChange={(e) => set({ find: e.target.value })}
                  placeholder={t('u.regexView.pattern')}
                  className="font-mono text-xs"
                />
              </div>
              <div className="flex w-20 flex-col gap-1.5">
                <Label className="text-xs">{t('u.regexView.flags')}</Label>
                <Input
                  value={selected.flags}
                  onChange={(e) => set({ flags: e.target.value })}
                  placeholder={t('u.regexView.flagsPlaceholder')}
                  className="font-mono text-xs"
                />
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label className="text-xs">{t('u.regexView.replaceWith')}</Label>
              <Input
                value={selected.replace}
                onChange={(e) => set({ replace: e.target.value })}
                placeholder={t('rx.replacePh', { match: '{{match}}' })}
                className="font-mono text-xs"
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label className="text-xs">{t('u.regexView.trimOut')}</Label>
              <div className="flex flex-wrap items-center gap-1.5">
                {selected.trimStrings.map((cut, i) => (
                  <Badge key={`${cut}-${i}`} variant="secondary" className="gap-1 font-mono text-caption">
                    {JSON.stringify(cut)}
                    <button
                      type="button"
                      onClick={() => set({ trimStrings: selected.trimStrings.filter((_, j) => j !== i) })}
                      aria-label={t('u.regexView.removeTrimString', { t: cut })}
                      className="text-muted-foreground hover:text-foreground"
                    >
                      <X className="size-2.5" />
                    </button>
                  </Badge>
                ))}
                <Input
                  value={trimDraft}
                  onChange={(e) => setTrimDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.nativeEvent.isComposing && e.keyCode !== 229 && trimDraft) {
                      e.preventDefault()
                      set({ trimStrings: [...selected.trimStrings, trimDraft] })
                      setTrimDraft("")
                    }
                  }}
                  placeholder={t('u.regexView.addTrimPlaceholder')}
                  className="h-7 w-64 font-mono text-xs"
                  aria-label={t('u.regexView.addTrimString')}
                />
              </div>
            </div>

            <TestSandbox script={selected} />

            <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{t('u.regexView.appliesTo')}</span>
              {PLACEMENTS.map(([key, label]) => (
                <label key={key} className="flex items-center justify-between text-sm">
                  <span>{t(label)}</span>
                  <Switch
                    checked={selected.placements[key]}
                    onCheckedChange={(v) => set({ placements: { ...selected.placements, [key]: v } })}
                  />
                </label>
              ))}
            </div>

            <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{t('u.regexView.changes')}</span>
              <label className="flex items-center justify-between text-sm">
                <span>{t('u.regexView.onlyShown')}</span>
                <Switch checked={selected.markdownOnly} onCheckedChange={(v) => set({ markdownOnly: v })} />
              </label>
              <label className="flex items-center justify-between text-sm">
                <span>{t('u.regexView.onlyModel')}</span>
                <Switch checked={selected.promptOnly} onCheckedChange={(v) => set({ promptOnly: v })} />
              </label>
              <p className="text-xs text-muted-foreground">
                {selected.markdownOnly && selected.promptOnly ? t('u.regexView.descBoth')
                  : selected.markdownOnly ? t('u.regexView.descDisplay')
                  : selected.promptOnly ? t('u.regexView.descPrompt')
                  : t('u.regexView.descRewrite')}
              </p>
            </div>

            <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
              <label className="flex items-center justify-between text-sm">
                <span>{t('u.regexView.runOnEdit')}</span>
                <Switch
                  checked={selected.runOnEdit}
                  disabled={selected.markdownOnly || selected.promptOnly}
                  onCheckedChange={(v) => set({ runOnEdit: v })}
                />
              </label>
              <div className="flex flex-col gap-1.5">
                <Label className="text-xs">{t('u.regexView.macroSubstitution')}</Label>
                <Select value={selected.macroMode} onValueChange={(v) => set({ macroMode: v as RegexScript["macroMode"] })}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">{t('u.regexView.macroNone')}</SelectItem>
                    <SelectItem value="raw">{t('u.regexView.macroRaw')}</SelectItem>
                    <SelectItem value="escaped">{t('u.regexView.macroEscaped')}</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-caption leading-relaxed text-muted-foreground">
                  {t('rx.macrosHint', { macros: '{{macros}}' })}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <Label className="text-xs">{t('u.regexView.minDepth')}</Label>
                  <Input
                    type="number"
                    value={selected.minDepth ?? ""}
                    onChange={(e) => set({ minDepth: e.target.value === "" ? null : Number(e.target.value) })}
                    placeholder={t('u.regexView.unlimited')}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label className="text-xs">{t('u.regexView.maxDepth')}</Label>
                  <Input
                    type="number"
                    value={selected.maxDepth ?? ""}
                    onChange={(e) => set({ maxDepth: e.target.value === "" ? null : Number(e.target.value) })}
                    placeholder={t('u.regexView.unlimited')}
                  />
                </div>
              </div>
            </div>
          </div>
        </ScrollArea>
        ) : (
          <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
            {t('u.regexView.selectOrCreate')}
          </div>
        )
      }
    />
    {confirmDialog}
    </>
  )
}
