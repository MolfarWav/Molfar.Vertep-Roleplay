
import { useEffect, useState } from "react"
import { ArrowCounterClockwise } from '@phosphor-icons/react'
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Markdown } from "@/components/markdown"
import { useApp } from "@/lib/store"
import { useT } from "@/hooks/use-t"

/**
 * Quote and narration colors: the theme supplies defaults and these
 * two pickers override them globally. Live preview uses the real renderer so
 * what you see is exactly what messages will look like.
 */
export function ProseColorsSection() {
  const t = useT()
  const settings = useApp((s) => s.settings)
  const updateSettings = useApp((s) => s.updateSettings)
  const themes = useApp((s) => s.themes)
  const theme = themes.find((x) => x.id === settings.activeThemeId)

  const quoteFallback = theme?.colors.quotes ?? "#8fb8e0"
  const italicsFallback = theme?.colors.italics ?? "#9d9d9d"

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{t("stg.sec.prose")}</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          {t("stg.prose.intro")}
        </p>
      </div>

      <ColorRow
        id="quote-color"
        label={t("stg.prose.quotes")}
        hint={t("stg.prose.themeDefault", { color: quoteFallback })}
        value={settings.quoteColor}
        fallback={quoteFallback}
        onChange={(v) => updateSettings({ quoteColor: v })}
      />
      <ColorRow
        id="italics-color"
        label={t("stg.prose.italics")}
        hint={t("stg.prose.themeDefault", { color: italicsFallback })}
        value={settings.italicsColor}
        fallback={italicsFallback}
        onChange={(v) => updateSettings({ italicsColor: v })}
      />

      <div className="flex flex-col gap-1.5">
        <Label className="text-xs">{t("stg.prose.preview")}</Label>
        <div className="rounded-lg border border-border bg-card p-3">
          <Markdown content={t("stg.prose.sample")} />
        </div>
      </div>
    </div>
  )
}

const HEX_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i

function ColorRow({
  id, label, hint, value, fallback, onChange,
}: {
  id: string
  label: string
  hint: string
  value: string
  fallback: string
  onChange: (v: string) => void
}) {
  const t = useT()
  // The text field holds a local draft and only commits valid hex (or empty,
  // which means "follow the theme") — otherwise a half-typed "#e" would be
  // stored and coerce the live quote color to black while you type.
  const [draft, setDraft] = useState(value)
  useEffect(() => setDraft(value), [value])

  const commitDraft = (raw: string) => {
    const v = raw.trim()
    setDraft(v)
    if (v === "" || HEX_RE.test(v)) onChange(v)
  }

  return (
    <div data-set={id} className="flex flex-col gap-1.5 rounded-lg border border-border p-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <Label htmlFor={id} className="text-sm">{label}</Label>
          <p className="text-[11px] text-muted-foreground">{value ? t("stg.prose.custom") : hint}</p>
        </div>
        <input
          id={id}
          type="color"
          value={value || fallback}
          onChange={(e) => onChange(e.target.value)}
          className="size-8 shrink-0 cursor-pointer max-md:size-10 rounded border border-border bg-transparent"
          aria-label={t("stg.prose.colorOf", { name: label })}
        />
        <Input
          value={draft}
          onChange={(e) => commitDraft(e.target.value)}
          placeholder={fallback}
          className="h-8 w-28 font-mono text-xs max-md:h-10"
          aria-label={t("stg.prose.hexOf", { name: label })}
        />
        <Button
          variant="ghost"
          size="icon-sm"
          className="max-md:size-10"
          onClick={() => onChange("")}
          disabled={!value}
          aria-label={`${t("stg.prose.reset")}: ${label}`}
          title={t("stg.prose.reset")}
        >
          <ArrowCounterClockwise aria-hidden="true" />
        </Button>
      </div>
    </div>
  )
}
