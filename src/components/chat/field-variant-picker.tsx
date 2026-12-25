
import { Stack } from '@phosphor-icons/react'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useT } from '@/hooks/use-t'
import { estimateTokens, formatTokens } from '@/lib/tokens'
import { useApp } from '@/lib/store'
import type { AltVariant, Character, Chat } from '@/lib/types'

/** The three fields that support alternates. Greetings use swipes instead. */
const VARIANT_FIELDS = [
  { key: 'desc', labelKey: 'an.alt.description' as const, base: 'description', list: 'descVariants' },
  { key: 'personality', labelKey: 'an.alt.personality' as const, base: 'personality', list: 'personalityVariants' },
  { key: 'scenario', labelKey: 'an.alt.scenario' as const, base: 'scenario', list: 'scenarioVariants' },
] as const

/**
 * Per-chat choice of which alternate description / personality / scenario this
 * conversation sends. Mirrors how alternate greetings let one card cover
 * several framings, but for the always-resident fields. "Primary" means the
 * card's own base value.
 */
export function FieldVariantPicker({ chat, character }: { chat: Chat; character: Character }) {
  const updateChat = useApp((s) => s.updateChat)
  const t = useT()

  const available = VARIANT_FIELDS.filter(
    (f) => (character[f.list] as AltVariant[]).length > 0,
  )

  if (available.length === 0) {
    return (
      <p className="flex items-start gap-1.5 text-caption leading-relaxed text-muted-foreground">
        <Stack className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
        {t('an.alt.none', { name: character.name })}
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-2">
      {available.map((f) => {
        const variants = character[f.list] as AltVariant[]
        const selected = chat.fieldVariantSelection[f.key] ?? ''
        const activeText =
          variants.find((v) => v.id === selected)?.content ?? (character[f.base] as string)
        return (
          <div key={f.key} className="flex flex-col gap-1">
            <Label className="flex items-center gap-2 text-xs">
              {t(f.labelKey)}
              <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-caption font-normal text-muted-foreground">
                {formatTokens(estimateTokens(activeText))} {t('lit.unit.tokens')}
              </span>
            </Label>
            <Select
              value={selected || '__base__'}
              onValueChange={(v) =>
                v &&
                updateChat(chat.id, {
                  fieldVariantSelection: {
                    ...chat.fieldVariantSelection,
                    [f.key]: v === '__base__' ? undefined : v,
                  },
                })
              }
            >
              <SelectTrigger className="h-8 text-xs" aria-label={t(f.labelKey)}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__base__">{t('an.alt.primary')}</SelectItem>
                {variants.map((v) => (
                  <SelectItem key={v.id} value={v.id}>{v.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )
      })}
    </div>
  )
}
