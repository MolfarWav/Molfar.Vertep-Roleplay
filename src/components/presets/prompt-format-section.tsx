import { useEffect, useState } from 'react'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Input } from '@/components/ui/input'
import {
  Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { useApp } from '@/lib/store'
import { fetchPromptFormatFor, fetchPromptFormats, type EnginePromptFormat, type ResolvedPromptFormat } from '@/lib/engine'
import type { Preset, PromptFormatSequences } from '@/lib/types'
import { useT } from '@/hooks/use-t'
import type { MsgKey } from '@/lib/i18n'

const FIELDS: [keyof Omit<PromptFormatSequences, 'systemAsUser'>, MsgKey][] = [
  ['systemPrefix', 'pfmt.f.systemPrefix'], ['systemSuffix', 'pfmt.f.systemSuffix'],
  ['userPrefix', 'pfmt.f.userPrefix'], ['userSuffix', 'pfmt.f.userSuffix'],
  ['assistantPrefix', 'pfmt.f.assistantPrefix'], ['assistantSuffix', 'pfmt.f.assistantSuffix'],
]

const SOURCE_LABELS: Record<ResolvedPromptFormat['source'], MsgKey> = {
  request: 'pfmt.src.  request',
  connection: 'pfmt.src.  connection',
  template: 'pfmt.src.  template',
  'model name': 'pfmt.src.modelName',
  fallback: 'pfmt.src.  fallback',
}

/** Markers are edited on one line each: a typed \n is a newline. */
const escapeSeq = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n')
const unescapeSeq = (s: string) => s.replace(/\\(\\|n)/g, (_, ch: string) => (ch === 'n' ? '\n' : '\\'))

/**
 * How a text completion model gets the chat: one prompt written in the
 * model's instruct markers. Chat completion connections never read this.
 */
export function PromptFormatSection({ preset }: { preset: Preset }) {
  const t = useT()
  const updatePreset = useApp((s) => s.updatePreset)
  const model = useApp((s) => s.model)
  const models = useApp((s) => s.models)
  const ro = preset.readOnly
  const pf = preset.promptFormat
  const up = (patch: Partial<Preset['promptFormat']>) => updatePreset(preset.id, { promptFormat: { ...pf, ...patch } })

  const [formats, setFormats] = useState<EnginePromptFormat[]>([])
  const [loadError, setLoadError] = useState('')
  useEffect(() => {
    fetchPromptFormats().then(setFormats, (e: unknown) => setLoadError(e instanceof Error ? e.message : String(e)))
  }, [])

  // what the connection would pick for the default model, shown so "match
  // the model" is never a guess about a guess
  const current = models.find((m) => m.ref === model)
  const textModel = current?.api === 'openai-text' ? current : null
  const matchModel = pf.use === 'auto'
  const [resolved, setResolved] = useState<ResolvedPromptFormat | null>(null)
  const [resolveError, setResolveError] = useState('')
  useEffect(() => {
    setResolved(null)
    setResolveError('')
    if (!textModel) return
    let live = true
    fetchPromptFormatFor(textModel.ref, matchModel).then(
      (r) => { if (live) setResolved(r) },
      (e: unknown) => { if (live) setResolveError(e instanceof Error ? e.message : String(e)) },
    )
    return () => { live = false }
  }, [textModel?.ref, matchModel])

  const byId = new Map(formats.map((f) => [f.id, f]))
  const label = (id: string) =>
    id === 'connection' ? t('pfmt.use.connection') : id === 'auto' ? t('pfmt.use.auto') : id === 'custom' ? t('pfmt.use.custom') : byId.get(id)?.name ?? id
  const pick = (use: string) => {
    // a custom format starts from the one on screen, not from blank fields
    const base = byId.get(pf.use) ?? (pf.use !== 'custom' && resolved ? byId.get(resolved.id) : undefined)
    if (use === 'custom' && base) {
      const { id: _id, name: _name, ...custom } = base
      up({ use, custom })
    } else up({ use })
  }

  return (
    <section className="flex flex-col gap-2 border-t border-border pt-4">
      <Label className="text-xs">{t('u.promptFormatSection.textCompletionFormat')}</Label>
      <Select value={pf.use} onValueChange={(v) => v && pick(v)} disabled={ro}>
        <SelectTrigger className="h-8 text-xs" aria-label={t('u.promptFormatSection.textCompletionFormat')}>
          <SelectValue>{(v) => label(String(v))}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {['connection', 'auto', ...formats.map((f) => f.id), 'custom'].map((id) => (
              <SelectItem key={id} value={id}>{label(id)}</SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
      <p className="text-caption leading-relaxed text-muted-foreground">
        {t('u.promptFormatSection.onlyForTextCompletion')}
      </p>
      {(loadError || resolveError) && <p className="text-caption text-destructive">{loadError || resolveError}</p>}
      {textModel && resolved && (pf.use === 'connection' || matchModel) && (
        <p className="text-caption text-muted-foreground">
          {textModel.id}: {resolved.name}, {t(SOURCE_LABELS[resolved.source])}
        </p>
      )}

      {pf.use === 'custom' && (
        <div className="grid grid-cols-1 gap-2 rounded-md border border-border p-3 sm:grid-cols-2">
          {FIELDS.map(([key, text]) => (
            <div key={key} className="flex flex-col gap-1">
              <Label className="text-xs">{t(text)}</Label>
              <Input
                value={escapeSeq(pf.custom[key])}
                onChange={(e) => up({ custom: { ...pf.custom, [key]: unescapeSeq(e.target.value) } })}
                disabled={ro}
                className="h-8 font-mono text-xs"
                aria-label={t(text)}
              />
            </div>
          ))}
          <label className="flex items-center justify-between gap-3 sm:col-span-2">
            <span className="text-sm">{t('u.promptFormatSection.noSystemRole')}</span>
            <Switch
              checked={pf.custom.systemAsUser}
              onCheckedChange={(systemAsUser) => up({ custom: { ...pf.custom, systemAsUser } })}
              disabled={ro}
              aria-label={t('u.promptFormatSection.noSystemRole')}
            />
          </label>
          <p className="text-caption leading-relaxed text-muted-foreground sm:col-span-2">
            {t('u.promptFormatSection.newlineNote')}
          </p>
        </div>
      )}
    </section>
  )
}
