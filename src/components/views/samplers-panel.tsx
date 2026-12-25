
import { useState } from 'react'
import { ArrowCounterClockwise } from '@phosphor-icons/react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Slider } from '@/components/ui/slider'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useApp } from '@/lib/store'
import { useT } from '@/hooks/use-t'
import { canOpenModelSettings, openModelSettings } from '@/lib/shell-bridge'
import { modelLimits, UNKNOWN_WINDOW } from '@/lib/model-params'
import { defaultSamplers } from '@/lib/seed'
import { ScrollStrip } from '@/components/ui/scroll-strip'
import { cn } from '@/lib/utils'
import type { Preset, SamplerSettings } from '@/lib/types'

type NumKey = {
  [K in keyof SamplerSettings]: SamplerSettings[K] extends { value: number; enabled: boolean } ? K : never
}[keyof SamplerSettings]

const numParams: { key: NumKey; labelKey: 'u.samplersPanel.temperature' | 'u.samplersPanel.topP' | 'u.samplersPanel.topK' | 'u.samplersPanel.minP' | 'u.samplersPanel.repetitionPenalty' | 'u.samplersPanel.frequencyPenalty' | 'u.samplersPanel.presencePenalty'; min: number; max: number; step: number }[] = [
  { key: 'temperature', labelKey: 'u.samplersPanel.temperature', min: 0, max: 3, step: 0.01 },
  { key: 'top_p', labelKey: 'u.samplersPanel.topP', min: 0, max: 1, step: 0.01 },
  { key: 'top_k', labelKey: 'u.samplersPanel.topK', min: 0, max: 200, step: 1 },
  { key: 'min_p', labelKey: 'u.samplersPanel.minP', min: 0, max: 1, step: 0.01 },
  { key: 'rep_pen', labelKey: 'u.samplersPanel.repetitionPenalty', min: 1, max: 2, step: 0.01 },
  { key: 'freq_pen', labelKey: 'u.samplersPanel.frequencyPenalty', min: 0, max: 2, step: 0.01 },
  { key: 'pres_pen', labelKey: 'u.samplersPanel.presencePenalty', min: 0, max: 2, step: 0.01 },
]

export function SamplersPanel({ preset }: { preset: Preset }) {
  const updatePreset = useApp((s) => s.updatePreset)
  const ro = preset.readOnly
  const sp = preset.samplers
  const up = (patch: Partial<SamplerSettings>) => updatePreset(preset.id, { samplers: { ...sp, ...patch } })
  const t = useT()
  const model = useApp((s) => s.model)
  const models = useApp((s) => s.models)
  const modelParams = useApp((s) => s.modelParams)
  // 0.9.5: what the reply request budgets with instead of this preset (modelLimits): the window always,
  // the Chat block's max output unless this preset overrides the model
  const limits = modelLimits(model, models, modelParams)
  const ctxFromModel = limits.contextWindow
  const maxFromModel = preset.samplersOverrideModel ? undefined : limits.maxOutput

  return (
    // @container: this panel lives anywhere from a phone page to a narrow
    // drawer to a full page; the grids below must follow the PANEL's width,
    // not the viewport, or a flex-1 slider collapses to zero and its thumb
    // never mounts (a zero-width control has no position to show)
    <div className="mx-auto flex max-w-3xl flex-col gap-4 @container">
      {/* 0.9.2: the engine sends the model's parameters; this preset fills only what the model leaves unset */}
      <div className="flex flex-col gap-2 rounded-md border border-border bg-muted/30 p-3 text-xs" data-testid="model-first">
        <p className="text-muted-foreground">{t(preset.samplersOverrideModel ? 'model.presetWins' : 'model.modelWins')}</p>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2">
            <Switch
              checked={preset.samplersOverrideModel === true}
              disabled={ro}
              onCheckedChange={(v) => updatePreset(preset.id, { samplersOverrideModel: v })}
              aria-label={t('model.overrideSwitch')}
            />
            {t('model.overrideSwitch')}
          </label>
          {canOpenModelSettings() && model && (
            <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => void openModelSettings(model).catch((e: unknown) => toast.error(String((e as Error).message ?? e)))}>
              {t('model.setUp')}
            </Button>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="ml-auto flex items-center gap-2 text-xs">
          <Switch checked={sp.streaming} disabled={ro} onCheckedChange={(v) => up({ streaming: v })} aria-label={t('u.samplersPanel.streaming')} />
          {t('u.samplersPanel.streaming')}
        </label>
        <Button variant="outline" size="sm" className="text-xs" disabled={ro} onClick={() => { up(defaultSamplers()); toast.success(t('u.samplersPanel.neutralizedSamplers')) }}>
          <ArrowCounterClockwise className="size-3.5" aria-hidden="true" />{t('u.samplersPanel.neutralize')}
        </Button>
      </div>

      <Tabs defaultValue="core">
        {/* same scrollable strip as Tools/Presets: flex-none triggers
            overflow, touch on mobile, wheel→horizontal on desktop. It stays
            clickable on a read-only preset (its page turns pointer events off)
            so the other sampler pages can still be read */}
        <div className="pointer-events-auto -mx-1">
        <ScrollStrip className="px-1">
          <TabsList className="h-8 w-max flex-nowrap @min-[28rem]:h-auto @min-[28rem]:w-full @min-[28rem]:flex-wrap @min-[28rem]:gap-y-1">
            <TabsTrigger value="core" className="flex-none px-2.5 text-xs">{t('u.samplersPanel.core')}</TabsTrigger>
            <TabsTrigger value="tokensctx" className="flex-none px-2.5 text-xs">{t('u.samplersPanel.tokensBias')}</TabsTrigger>
            <TabsTrigger value="extra" className="flex-none px-2.5 text-xs">{t('u.samplersPanel.extraParams')}</TabsTrigger>
            <TabsTrigger value="reasoning" className="flex-none px-2.5 text-xs">{t('u.samplersPanel.reasoning')}</TabsTrigger>
          </TabsList>
        </ScrollStrip>
        </div>

        <TabsContent value="core" className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2 @min-[32rem]:grid-cols-2">
          {numParams.map(({ key, labelKey, min, max, step }) => {
            const p = sp[key]
            return (
              <div key={key} className={cn('flex items-center gap-2', !p.enabled && 'opacity-50')}>
                <Switch checked={p.enabled} disabled={ro} onCheckedChange={(v) => up({ [key]: { ...p, enabled: v } } as never)} aria-label={t('u.samplersPanel.sendLabel', { label: t(labelKey) })} />
                <Label className="w-36 shrink-0 text-xs">{t(labelKey)}</Label>
                <Slider value={[p.value]} min={min} max={max} step={step} disabled={ro || !p.enabled} onValueChange={(vs) => up({ [key]: { ...p, value: Array.isArray(vs) ? vs[0] : vs } } as never)} aria-label={t(labelKey)} className="flex-1" />
                <Input
                  type="number" value={p.value} min={min} max={max} step={step} disabled={ro || !p.enabled}
                  onChange={(e) => up({ [key]: { ...p, value: Number(e.target.value) } } as never)}
                  className="h-6 w-18 text-caption" aria-label={t('u.samplersPanel.valueLabel', { label: t(labelKey) })}
                />
              </div>
            )
          })}
        </TabsContent>

        <TabsContent value="tokensctx" className="mt-3 flex flex-col gap-3">
          <div className="grid grid-cols-1 gap-3 @min-[26rem]:grid-cols-2 @min-[44rem]:grid-cols-3">
            {maxFromModel ? (
              <FromModel label={t('u.samplersPanel.maxResponseTokens')} value={maxFromModel} note={t('model.maxIsModel')} model={model} />
            ) : (
              <Num label={t('u.samplersPanel.maxResponseTokens')} value={sp.maxTokens} onChange={(v) => up({ maxTokens: v })} disabled={ro} wide />
            )}
            {ctxFromModel ? (
              <FromModel label={t('u.samplersPanel.contextSize')} value={ctxFromModel} note={t('model.ctxIsModel')} model={model} />
            ) : (
              <FromModel label={t('u.samplersPanel.contextSize')} value={null} note={t('model.ctxUnknown', { n: UNKNOWN_WINDOW.toLocaleString() })} model={model} />
            )}
            <Num label={t('u.samplersPanel.seedRandom')} value={sp.seed} onChange={(v) => up({ seed: v })} disabled={ro} wide />
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-xs">{t('u.samplersPanel.customStopStrings')}</Label>
            <Textarea value={sp.stopStrings.join('\n')} rows={3} disabled={ro} onChange={(e) => up({ stopStrings: e.target.value.split('\n').filter(Boolean) })} aria-label={t('u.samplersPanel.stopStrings')} className="font-mono text-xs" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label className="text-xs">{t('u.samplersPanel.logitBias')}</Label>
            {sp.logitBias.map((b, i) => (
              <div key={i} className="flex items-center gap-2">
                <Input value={b.token} disabled={ro} onChange={(e) => up({ logitBias: sp.logitBias.map((x, j) => j === i ? { ...x, token: e.target.value } : x) })} className="h-7 w-40 font-mono text-xs" aria-label={t('u.samplersPanel.token')} />
                <Slider value={[b.bias]} min={-100} max={100} step={1} disabled={ro} onValueChange={(vs) => { const v = Array.isArray(vs) ? vs[0] : vs; up({ logitBias: sp.logitBias.map((x, j) => j === i ? { ...x, bias: v } : x) }) }} aria-label={t('u.samplersPanel.bias')} className="flex-1" />
                <span className="w-10 text-right text-xs">{b.bias}</span>
                <Button variant="ghost" size="sm" className="h-6 px-1.5 text-xs" disabled={ro} onClick={() => up({ logitBias: sp.logitBias.filter((_, j) => j !== i) })}>{t('u.samplersPanel.remove')}</Button>
              </div>
            ))}
            <Button variant="outline" size="sm" className="w-fit text-xs" disabled={ro} onClick={() => up({ logitBias: [...sp.logitBias, { token: '', bias: 0 }] })}>{t('u.samplersPanel.addBias')}</Button>
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-xs">{t('u.samplersPanel.assistantPrefillLabel')}</Label>
            <Input value={sp.assistantPrefill} disabled={ro} onChange={(e) => up({ assistantPrefill: e.target.value })} aria-label={t('u.samplersPanel.assistantPrefill')} className="h-7 text-xs" />
          </div>
        </TabsContent>

        <TabsContent value="extra" className="mt-3 flex max-w-lg flex-col gap-2">
          <p className="text-xs text-muted-foreground">{t('u.samplersPanel.extendedHint')}</p>
          {Object.entries(preset.extendedSamplers ?? {}).map(([k, v]) => (
            <div key={k} className="flex items-center gap-2">
              <span className="w-44 shrink-0 truncate font-mono text-xs" title={k}>{k}</span>
              {typeof v === 'boolean' ? (
                <Switch checked={v} disabled={ro} onCheckedChange={(nv) => updatePreset(preset.id, { extendedSamplers: { ...preset.extendedSamplers, [k]: nv } })} aria-label={k} />
              ) : (
                <Input
                  value={String(v)} disabled={ro}
                  onChange={(e) => updatePreset(preset.id, { extendedSamplers: { ...preset.extendedSamplers, [k]: typeof v === 'number' && e.target.value !== '' && !isNaN(Number(e.target.value)) ? Number(e.target.value) : e.target.value } })}
                  onBlur={(e) => { if (typeof v === 'number' && e.target.value !== '' && !isNaN(Number(e.target.value))) updatePreset(preset.id, { extendedSamplers: { ...preset.extendedSamplers, [k]: Number(e.target.value) } }) }}
                  className="h-7 flex-1 font-mono text-xs" aria-label={`${k} value`}
                />
              )}
              <Button variant="ghost" size="sm" className="h-6 px-1.5 text-xs" disabled={ro} onClick={() => { const next = { ...preset.extendedSamplers }; delete next[k]; updatePreset(preset.id, { extendedSamplers: next }) }}>{t('u.samplersPanel.remove')}</Button>
            </div>
          ))}
          <ExtraParamAdder preset={preset} disabled={ro} onAdd={(k, v) => updatePreset(preset.id, { extendedSamplers: { ...preset.extendedSamplers, [k]: v } })} />
        </TabsContent>

        <TabsContent value="reasoning" className="mt-3 flex max-w-md flex-col gap-3">
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={sp.reasoning.enabled} disabled={ro} onCheckedChange={(v) => up({ reasoning: { ...sp.reasoning, enabled: v } })} aria-label={t('u.samplersPanel.enableReasoning')} />
            {t('u.samplersPanel.enableReasoning')}
          </label>
          <div className="flex items-center gap-3">
            <Label className="w-28 text-xs">{t('u.samplersPanel.effort')}</Label>
            <Select value={sp.reasoning.effort} onValueChange={(v) => up({ reasoning: { ...sp.reasoning, effort: v as never } })}>
              <SelectTrigger className="w-32" aria-label={t('u.samplersPanel.reasoningEffort')} disabled={ro}><SelectValue /></SelectTrigger>
              <SelectContent>
                {['off', 'min', 'low', 'med', 'high', 'max'].map((e) => <SelectItem key={e} value={e}>{e}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <Num label={t('u.samplersPanel.tokenBudget')} value={sp.reasoning.budget} onChange={(v) => up({ reasoning: { ...sp.reasoning, budget: v } })} disabled={ro} wide />
          <label className="flex items-center gap-2 text-xs">
            <Switch checked={sp.reasoning.autoParse} disabled={ro} onCheckedChange={(v) => up({ reasoning: { ...sp.reasoning, autoParse: v } })} aria-label={t('u.samplersPanel.autoParse')} />
            {t('u.samplersPanel.autoParseThinkTags')}
          </label>
          <div className="flex items-center gap-3">
            <Label className="w-28 text-xs">{t('u.samplersPanel.display')}</Label>
            <Select value={sp.reasoning.display} onValueChange={(v) => up({ reasoning: { ...sp.reasoning, display: v as never } })}>
              <SelectTrigger className="w-32" aria-label={t('u.samplersPanel.reasoningDisplay')} disabled={ro}><SelectValue /></SelectTrigger>
              <SelectContent>
                {['collapsed', 'expanded', 'hidden'].map((e) => <SelectItem key={e} value={e}>{e}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <Label className="text-xs">{t('u.samplersPanel.openTag')}</Label>
              <Input value={sp.reasoning.thinkTagOpen} disabled={ro} onChange={(e) => up({ reasoning: { ...sp.reasoning, thinkTagOpen: e.target.value } })} className="h-7 font-mono text-xs" aria-label={t('u.samplersPanel.thinkTagOpen')} />
            </div>
            <div className="flex flex-col gap-1">
              <Label className="text-xs">{t('u.samplersPanel.closeTag')}</Label>
              <Input value={sp.reasoning.thinkTagClose} disabled={ro} onChange={(e) => up({ reasoning: { ...sp.reasoning, thinkTagClose: e.target.value } })} className="h-7 font-mono text-xs" aria-label={t('u.samplersPanel.thinkTagClose')} />
            </div>
          </div>
        </TabsContent>

      </Tabs>
    </div>
  )
}


function Num({ label, value, onChange, disabled, wide = false }: {
  label: string; value: number; onChange: (v: number) => void; disabled: boolean; wide?: boolean
}) {
  return (
    <div className={cn('flex flex-col gap-1', wide && 'w-full')}>
      <Label className="text-xs">{label}</Label>
      <Input type="number" value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} className="h-7 text-xs" aria-label={label} />
    </div>
  )
}

/** key + value row that appends an extended sampler parameter */
function ExtraParamAdder({ preset, disabled, onAdd }: {
  preset: Preset
  disabled: boolean
  onAdd: (key: string, value: number | string | boolean) => void
}) {
  const t = useT()
  const [key, setKey] = useState('')
  const [value, setValue] = useState('')
  const add = () => {
    const k = key.trim()
    if (!k) { toast.error(t('u.samplersPanel.nameParameter')); return }
    if (preset.extendedSamplers && k in preset.extendedSamplers) { toast.error(t('u.samplersPanel.parameterExists')); return }
    const num = value !== '' && !isNaN(Number(value)) ? Number(value) : value === 'true' ? true : value === 'false' ? false : value
    onAdd(k, num)
    setKey('')
    setValue('')
  }
  return (
    <div className="flex items-center gap-2">
      <Input value={key} onChange={(e) => setKey(e.target.value)} placeholder={t('u.samplersPanel.namePlaceholder')} disabled={disabled} className="h-7 w-44 font-mono text-xs" aria-label={t('u.samplersPanel.newParameterName')} />
      <Input value={value} onChange={(e) => setValue(e.target.value)} placeholder={t('u.samplersPanel.valuePlaceholder')} disabled={disabled} className="h-7 flex-1 font-mono text-xs" aria-label={t('u.samplersPanel.newParameterValue')} onKeyDown={(e) => { if (e.key === 'Enter') add() }} />
      <Button variant="outline" size="sm" className="h-7 text-xs" disabled={disabled} onClick={add}>{t('u.samplersPanel.add')}</Button>
    </div>
  )
}

/** A number the model decides, not this preset: shown, not edited here (Set up opens it in the shell). */
function FromModel({ label, value, note, model }: { label: string; value: number | null; note: string; model: string | null }) {
  const t = useT()
  return (
    <div className="flex flex-col gap-1" data-testid="from-model">
      <Label className="text-xs">{label}</Label>
      <div className="flex min-h-7 items-center gap-2">
        {value === null ? (
          <span className="rounded bg-amber-500/15 px-1.5 text-caption text-amber-700 dark:text-amber-400">{t('model.ctxUnknownTag')}</span>
        ) : (
          <>
            <span className="font-mono text-xs tabular-nums">{value.toLocaleString()}</span>
            <span className="rounded bg-emerald-500/15 px-1.5 text-caption text-emerald-600 dark:text-emerald-400">{t('u.samplersPanel.modelBadge')}</span>
          </>
        )}
        {canOpenModelSettings() && model && (
          <button type="button" className="ml-auto text-caption text-muted-foreground underline-offset-2 hover:text-foreground hover:underline max-md:min-h-10 max-md:px-2" onClick={() => void openModelSettings(model).catch((e: unknown) => toast.error(String((e as Error).message ?? e)))}>
            {t('model.setUp')}
          </button>
        )}
      </div>
      <p className="text-caption text-muted-foreground">{note}</p>
    </div>
  )
}
