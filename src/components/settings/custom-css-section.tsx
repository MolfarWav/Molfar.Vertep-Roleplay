
import { useEffect, useRef, useState } from "react"
import { Check, ArrowCounterClockwise, Warning } from '@phosphor-icons/react'
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { useApp } from "@/lib/store"
import { useT } from "@/hooks/use-t"
import { t as tNow, type MsgKey } from "@/lib/i18n"

/** Copy-in starting points mirroring the CSS hooks themes lean on. */
export const SNIPPETS: { name: MsgKey; css: string }[] = [
  {
    name: "stg.css.snip.serif",
    css: `.mes_text {\n  font-family: Georgia, "Times New Roman", serif;\n  font-size: 1.05em;\n}`,
  },
  {
    name: "stg.css.snip.boxed",
    css: `.mes_text q {\n  background: color-mix(in srgb, var(--tap-quotes) 12%, transparent);\n  border-radius: 3px;\n  padding: 0 3px;\n}`,
  },
  {
    name: "stg.css.snip.wide",
    css: `.chat-column {\n  --chat-max: 64rem;\n}`,
  },
  {
    name: "stg.css.snip.flat",
    css: `.group\\/msg > div {\n  border-color: transparent;\n  background: transparent;\n}`,
  },
  {
    name: "stg.css.snip.neonCyan",
    css: `html {\n  --tap-h1: #22d3ee !important;\n  --tap-h2: #ff2e88 !important;\n  --tap-h3: #a78bfa !important;\n}`,
  },
  {
    name: "stg.css.snip.neonViolet",
    css: `html {\n  --tap-h1: #a78bfa !important;\n  --tap-h2: #22d3ee !important;\n  --tap-h3: #ff2e88 !important;\n}`,
  },
]

/** Cheap balance check — catches the mistake that silently kills a stylesheet. */
export function lintCss(css: string): string | null {
  let depth = 0
  for (const ch of css) {
    if (ch === "{") depth++
    if (ch === "}") depth--
    if (depth < 0) return tNow("stg.css.errBrace")
  }
  if (depth > 0) return tNow("stg.css.errOpen", undefined, { n: depth })
  if (/<\/?style/i.test(css)) return tNow("stg.css.errTags")
  return null
}

/** Typed but not applied: kept while the app is open, so going to another section does not lose it. `base` is
 *  what was applied when it was typed; once that changes (reset, import) the draft is stale. */
let kept: { base: string; text: string } | null = null

/**
 * Custom CSS: a plain editor whose contents are injected into
 * a <style> tag on every change. Applied last, so it wins over theme variables.
 */
export function CustomCssSection() {
  const saved = useApp((s) => s.settings.customCss)
  const updateSettings = useApp((s) => s.updateSettings)
  const t = useT()
  const [draft, setDraft] = useState(() => (kept && kept.base === saved ? kept.text : saved))
  const ref = useRef<HTMLTextAreaElement>(null)
  const seen = useRef(saved)

  // Pull in external changes (theme import, reset) without clobbering typing.
  useEffect(() => {
    if (seen.current === saved) return
    seen.current = saved
    setDraft(saved)
  }, [saved])
  useEffect(() => { kept = draft === saved ? null : { base: saved, text: draft } }, [draft, saved])

  const error = lintCss(draft)
  const dirty = draft !== saved

  const apply = () => {
    if (error) {
      toast.error(error)
      return
    }
    updateSettings({ customCss: draft })
    toast.success(t("stg.css.applied"))
  }

  const insert = (css: string) => {
    const next = draft.trim() ? `${draft.replace(/\s+$/, "")}\n\n${css}` : css
    setDraft(next)
    requestAnimationFrame(() => {
      ref.current?.focus()
      ref.current?.setSelectionRange(next.length, next.length)
    })
  }

  return (
    <div className="flex flex-col gap-3" data-set="css-editor">
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{t("stg.sec.css")}</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          {t("stg.css.intro")}{" "}
          <code className="rounded bg-muted px-1 py-0.5 text-[11px]">.mes_text</code>,{" "}
          <code className="rounded bg-muted px-1 py-0.5 text-[11px]">.mes_text q</code>,{" "}
          <code className="rounded bg-muted px-1 py-0.5 text-[11px]">.mes_text em</code>,{" "}
          <code className="rounded bg-muted px-1 py-0.5 text-[11px]">.chat-column</code>.
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {SNIPPETS.map((s) => (
          <Button key={s.name} variant="outline" size="sm" className="h-7 text-xs max-md:h-10" onClick={() => insert(s.css)}>
            + {t(s.name)}
          </Button>
        ))}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="custom-css" className="sr-only">{t("stg.sec.css")}</Label>
        <textarea
          id="custom-css"
          ref={ref}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || e.keyCode === 229) return
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); apply() }
            // Tab indents instead of escaping the field.
            if (e.key === "Tab" && !e.shiftKey) {
              e.preventDefault()
              const el = e.currentTarget
              const { selectionStart: s, selectionEnd: en } = el
              const next = draft.slice(0, s) + "  " + draft.slice(en)
              setDraft(next)
              requestAnimationFrame(() => el.setSelectionRange(s + 2, s + 2))
            }
          }}
          rows={14}
          spellCheck={false}
          placeholder={`/* ${t("stg.css.placeholder")} */\n.mes_text q {\n  color: #e0b96f;\n}`}
          className="w-full resize-y rounded-md border border-border bg-background px-3 py-2 font-mono text-xs leading-relaxed outline-none focus:ring-1 focus:ring-ring"
        />
        {error ? (
          <p className="flex items-center gap-1.5 text-[11px] text-destructive" role="alert">
            <Warning className="size-3 shrink-0" aria-hidden="true" />
            {error}
          </p>
        ) : (
          <p className="text-caption text-muted-foreground">{t("stg.css.count", { n: draft.length })}</p>
        )}
      </div>

      {dirty && <p className="text-caption text-amber-700 dark:text-amber-300" role="status">{t("stg.css.notApplied")}</p>}

      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={apply} disabled={!dirty || !!error} className="gap-1.5 max-md:h-10">
          <Check className="size-3.5" aria-hidden="true" />
          {t("stg.css.apply")}
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setDraft(saved)}
          disabled={!dirty}
          className="max-md:h-10"
        >
          {t("stg.css.revert")}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto gap-1.5 text-muted-foreground max-md:h-10"
          onClick={() => { setDraft(""); updateSettings({ customCss: "" }); toast.success(t("stg.css.cleared")) }}
          disabled={!draft && !saved}
        >
          <ArrowCounterClockwise className="size-3.5" aria-hidden="true" />
          {t("stg.css.clear")}
        </Button>
      </div>
    </div>
  )
}
