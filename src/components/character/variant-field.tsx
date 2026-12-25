
import { useState } from 'react'
import { Plus, Trash, Copy, Check, PencilSimple } from '@phosphor-icons/react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { estimateTokens, formatTokens, uid } from '@/lib/tokens'
import { cn } from '@/lib/utils'
import type { AltVariant } from '@/lib/types'
import { FieldTranslateButton } from '@/components/character/field-translate-button'
import { useT } from '@/hooks/use-t'

/** Which variant tab each field last had open. The tab only picks WHICH text
 *  you are editing (the chat's picker is what equips a variant), but losing it
 *  on every remount made it look like the choice had reset. Session-scoped,
 *  keyed by field label. */
const lastTab = new Map<string, number>()

/**
 * A character text field that can carry alternates, the way alternate greetings
 * already do. The base value is variant "Original"; extra variants live
 * alongside it and a chat picks which one it wants (see the per-chat picker in
 * the chat view). Greetings are deliberately excluded — they have their own
 * swipe-based mechanism.
 */
export function VariantField({
  label,
  hint,
  value,
  onChange,
  variants,
  onVariantsChange,
  rows = 3,
  translate = false,
}: {
  label: string
  hint?: string
  value: string
  onChange: (v: string) => void
  variants: AltVariant[]
  onVariantsChange: (next: AltVariant[]) => void
  rows?: number
  /** a Translate button for the text being edited */
  translate?: boolean
}) {
  const t = useT()
  // -1 addresses the base field; >= 0 indexes into `variants`.
  const [active, setActiveState] = useState(() => {
    const saved = lastTab.get(label)
    return saved != null && saved < variants.length ? saved : -1
  })
  const setActive = (next: number | ((a: number) => number)) => {
    setActiveState((prev) => {
      const v = typeof next === 'function' ? next(prev) : next
      lastTab.set(label, v)
      return v
    })
  }
  const [renaming, setRenaming] = useState<string | null>(null)

  const current = active < 0 ? value : (variants[active]?.content ?? '')
  const setCurrent = (next: string) => {
    if (active < 0) return onChange(next)
    onVariantsChange(variants.map((v, i) => (i === active ? { ...v, content: next } : v)))
  }

  const addVariant = () => {
    const label = `Variant ${variants.length + 1}`
    onVariantsChange([...variants, { id: uid('var'), label, content: current }])
    setActive(variants.length)
    toast.success(t('u.variantField.added', { name: label }))
  }

  const removeVariant = (i: number) => {
    onVariantsChange(variants.filter((_, j) => j !== i))
    setActive((a) => (a === i ? -1 : a > i ? a - 1 : a))
  }

  /** Swap a variant into the base slot, so it becomes what unaware code reads. */
  const promote = (i: number) => {
    const v = variants[i]
    if (!v) return
    onChange(v.content)
    onVariantsChange(variants.map((x, j) => (j === i ? { ...x, content: value } : x)))
    toast.success(t('u.variantField.promoted', { name: v.label, field: label.toLowerCase() }))
  }

  return (
    <div className="flex flex-col gap-1.5">
      {/* the Translate button stays outside the label: a label passes its clicks to the first button in it */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <Label className="text-xs">{label}</Label>
        <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-caption font-normal text-muted-foreground">
          {formatTokens(estimateTokens(current))} {t('u.variantField.tok')}
        </span>
        {variants.length > 0 && (
          <span className="font-normal text-muted-foreground">
            {t('u.variantField.variantsCount', { n: variants.length + 1 })}
          </span>
        )}
        {hint && <span className="font-normal text-muted-foreground">{hint}</span>}
        {translate && <FieldTranslateButton label={label} value={current} onChange={setCurrent} />}
      </div>

      {/* Variant chips — the base value is always the first, unremovable one. */}
      <div className="flex flex-wrap items-center gap-1">
        <VariantChip
          label={t('u.variantField.original')}
          active={active < 0}
          onSelect={() => setActive(-1)}
        />
        {variants.map((v, i) => (
          <VariantChip
            key={v.id}
            label={v.label}
            active={active === i}
            onSelect={() => setActive(i)}
            onRename={() => setRenaming(v.id)}
            onPromote={() => promote(i)}
            onRemove={() => removeVariant(i)}
          />
        ))}
        <Button
          variant="ghost"
          size="sm"
          className="h-6 gap-1 px-1.5 text-caption"
          onClick={addVariant}
          aria-label={t('u.variantField.addVariantAria', { field: label.toLowerCase() })}
        >
          <Plus className="size-3" aria-hidden="true" />
          {t('u.variantField.variant')}
        </Button>
      </div>

      {renaming && (
        <div className="flex items-center gap-1.5">
          <Input
            autoFocus
            defaultValue={variants.find((v) => v.id === renaming)?.label ?? ''}
            className="h-7 max-w-56 text-xs"
            aria-label={t('u.variantField.variantName')}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setRenaming(null)
              if (e.key === 'Enter') {
                const next = (e.target as HTMLInputElement).value.trim()
                if (next) {
                  onVariantsChange(variants.map((v) => (v.id === renaming ? { ...v, label: next } : v)))
                }
                setRenaming(null)
              }
            }}
            onBlur={(e) => {
              const next = e.target.value.trim()
              if (next) {
                onVariantsChange(variants.map((v) => (v.id === renaming ? { ...v, label: next } : v)))
              }
              setRenaming(null)
            }}
          />
          <span className="text-caption text-muted-foreground">{t('u.variantField.enterToSave')}</span>
        </div>
      )}

      <Textarea
        value={current}
        rows={rows}
        onChange={(e) => setCurrent(e.target.value)}
        aria-label={active < 0 ? label : `${label}: ${variants[active]?.label}`}
        className="text-sm"
      />
      {active >= 0 && (
        <p className="text-caption text-muted-foreground">
          {t('u.variantField.editingAlternateHint')}
        </p>
      )}
    </div>
  )
}

function VariantChip({
  label, active, onSelect, onRename, onPromote, onRemove,
}: {
  label: string
  active: boolean
  onSelect: () => void
  onRename?: () => void
  onPromote?: () => void
  onRemove?: () => void
}) {
  const t = useT()
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-caption transition-colors',
        active
          ? 'border-primary/50 bg-primary/15 text-foreground'
          : 'border-border text-muted-foreground hover:text-foreground',
      )}
    >
      <button type="button" onClick={onSelect} className="px-0.5" aria-pressed={active}>
        {active && <Check className="mr-0.5 inline size-3" aria-hidden="true" />}
        {label}
      </button>
      {onRename && (
        <button type="button" onClick={onRename} aria-label={t('u.variantField.renameAria', { name: label })} className="opacity-60 hover:opacity-100">
          <PencilSimple className="size-2.5" aria-hidden="true" />
        </button>
      )}
      {onPromote && (
        <button type="button" onClick={onPromote} aria-label={t('u.variantField.makePrimaryAria', { name: label })} className="opacity-60 hover:opacity-100">
          <Copy className="size-2.5" aria-hidden="true" />
        </button>
      )}
      {onRemove && (
        <button type="button" onClick={onRemove} aria-label={t('u.variantField.deleteAria', { name: label })} className="opacity-60 hover:opacity-100 hover:text-destructive">
          <Trash className="size-2.5" aria-hidden="true" />
        </button>
      )}
    </span>
  )
}
