
import { useApp } from '@/lib/store'
import { Field, FieldLabel } from '@/components/ui/field'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import {
  Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { Image, CircleNotch, MagicWand, Star } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { buildImagePrompt, generateImage, modelHints, resolvePromptStyle, type GeneratedImage } from '@/lib/image-gen'
import { fetchImageModels, type ImageModelInfo } from '@/lib/engine'
import { useT } from '@/hooks/use-t'
import type { MsgKey } from '@/lib/i18n'

const STYLE_LABELS: Record<string, MsgKey> = {
  auto: 'u.imageGenTab.styleAuto',
  description: 'u.imageGenTab.styleDescription',
  tags: 'u.imageGenTab.styleTags',
}

/** Fixed subject so the test isolates the effect of the settings themselves. */
const TEST_SUBJECT = 'a lantern-lit street after rain, figure in a long coat'

export function ImageGenTab() {
  const t = useT()
  const settings = useApp((s) => s.settings)
  const updateSettings = useApp((s) => s.updateSettings)
  const ig = settings.imageGen ?? { enabled: false, model: '', promptPrefix: '', negativePrompt: '', interactive: true, saveToGallery: true }
  const patch = (p: Partial<typeof ig>) => updateSettings({ imageGen: { ...ig, ...p } })

  const [imageModels, setImageModels] = useState<ImageModelInfo[] | null>(null)
  const [testing, setTesting] = useState(false)
  const [preview, setPreview] = useState<GeneratedImage | null>(null)

  useEffect(() => {
    void fetchImageModels().then(setImageModels)
  }, [])
  const modelKnown = !!imageModels?.some((m) => `${m.provider}/${m.id}` === ig.model)
  // The model the Select shows: the picked one if listed, else the first.
  const shown = imageModels?.find((m) => `${m.provider}/${m.id}` === ig.model) ?? imageModels?.[0]
  const shownApi = shown?.api
  const hints = modelHints(shown)
  // Keep the picked model's backend, prompt style and guidance in the settings: the plugins read them.
  useEffect(() => {
    // only once image generation was set up: opening the tab alone writes nothing
    if (!settings.imageGen || !shownApi) return
    if (hints.modelApi !== ig.modelApi || hints.modelStyle !== ig.modelStyle || hints.modelInstructions !== ig.modelInstructions) updateSettings({ imageGen: { ...ig, ...hints } })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownApi, hints.modelStyle, hints.modelInstructions, ig.modelApi, ig.modelStyle, ig.modelInstructions])
  const style = resolvePromptStyle(shown ? { promptStyle: ig.promptStyle, ...hints } : ig)

  const runTest = async () => {
    setTesting(true)
    try {
      setPreview(await generateImage({
        prompt: buildImagePrompt(ig, TEST_SUBJECT),
        negativePrompt: ig.negativePrompt,
        model: modelKnown ? ig.model : undefined,
      }))
    } catch (err) {
      toast.error(t('u.imageGenTab.testRenderFailed'), { description: (err as Error).message })
    } finally {
      setTesting(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between rounded-lg border border-border bg-card p-3">
        <div className="flex items-center gap-2">
          <Image className="size-4 text-muted-foreground" aria-hidden="true" />
          <div>
            <p className="text-sm font-medium">{t('u.imageGenTab.imageGeneration')}</p>
            <p className="text-xs text-muted-foreground">
              {t('u.imageGenTab.imageGenHintBefore')} <code className="font-mono">/imagine</code>{t('u.imageGenTab.imageGenHintAfter')}
            </p>
          </div>
        </div>
        <Switch checked={ig.enabled} onCheckedChange={(v) => patch({ enabled: v })} aria-label={t('u.imageGenTab.enableImageGeneration')} />
      </div>

      <div className={ig.enabled ? 'flex flex-col gap-4' : 'pointer-events-none flex flex-col gap-4 opacity-50'}>
        {imageModels === null ? (
          <p className="text-xs text-muted-foreground">{t('u.imageGenTab.loadingImageModels')}</p>
        ) : imageModels.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border p-4 text-xs leading-relaxed text-muted-foreground">
            {t('u.imageGenTab.noImageModels')}
          </p>
        ) : (
          <Field>
            <FieldLabel>{t('u.imageGenTab.model')}</FieldLabel>
            <Select
              value={modelKnown ? ig.model : `${imageModels[0]!.provider}/${imageModels[0]!.id}`}
              onValueChange={(v) => v && patch({ model: v })}
            >
              <SelectTrigger>
                <SelectValue>{(v) => {
                  const m = imageModels.find((x) => `${x.provider}/${x.id}` === String(v))
                  return m ? m.favorite?.name || m.label : String(v).split('/').slice(1).join('/') || String(v)
                }}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {imageModels.map((m) => (
                    <SelectItem key={`${m.provider}/${m.id}`} value={`${m.provider}/${m.id}`}>
                      {m.favorite && <Star weight="fill" className="mr-1 inline size-3 text-amber-500" aria-label={t('u.imageGenTab.yourModel')} />}
                      <span className="text-xs">{m.favorite?.name || m.label}</span>
                      <span className="ml-1.5 text-caption text-muted-foreground">{m.favorite?.use ? `${m.favorite.use} · ` : ''}{m.connectionName ?? m.provider}</span>
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            {ig.model && !modelKnown && (
              <p className="text-xs text-destructive">{t('u.imageGenTab.modelNotAvailable', { model: ig.model })}</p>
            )}
          </Field>
        )}

        <Field>
          <FieldLabel>{t('u.imageGenTab.promptStyle')}</FieldLabel>
          <Select
            value={ig.promptStyle ?? 'auto'}
            onValueChange={(v) => v && patch({ promptStyle: v as 'auto' | 'description' | 'tags' })}
          >
            <SelectTrigger>
              <SelectValue>{(v) => v === 'auto' ? t('u.imageGenTab.styleAuto') : v === 'description' ? t('u.imageGenTab.styleDescription') : v === 'tags' ? t('u.imageGenTab.styleTags') : String(v)}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {Object.entries(STYLE_LABELS).map(([v, labelKey]) => (
                  <SelectItem key={v} value={v}><span className="text-xs">{t(labelKey)}</span></SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            {(ig.promptStyle ?? 'auto') === 'auto'
              ? style === 'tags'
                ? t('u.imageGenTab.nowTags', { engine: shownApi === 'a1111' ? 'Forge' : 'ComfyUI' })
                : t('u.imageGenTab.nowDescription')
              : null}
            {style === 'tags' ? ' ' + t('u.imageGenTab.qualityTagsPrefix') : null}
          </p>
        </Field>

        <Field>
          <FieldLabel htmlFor="ig-prefix">{t('u.imageGenTab.commonPromptPrefix')}</FieldLabel>
          <Textarea id="ig-prefix" value={ig.promptPrefix} onChange={(e) => patch({ promptPrefix: e.target.value })} className="min-h-16 font-mono text-xs" />
        </Field>
        <Field>
          <FieldLabel htmlFor="ig-negative">{t('u.imageGenTab.negativePrompt')}</FieldLabel>
          <Textarea id="ig-negative" value={ig.negativePrompt} onChange={(e) => patch({ negativePrompt: e.target.value })} className="min-h-16 font-mono text-xs" />
        </Field>

        <Field orientation="horizontal">
          <FieldLabel htmlFor="ig-interactive">{t('u.imageGenTab.interactiveMode')}</FieldLabel>
          <Switch id="ig-interactive" checked={ig.interactive} onCheckedChange={(v) => patch({ interactive: v })} />
        </Field>
        <p className="text-xs text-muted-foreground">
          {t('u.imageGenTab.interactiveHintBefore')} <code className="font-mono">/imagine</code> {t('u.imageGenTab.interactiveHintAfter')}
        </p>
        <Field orientation="horizontal">
          <FieldLabel htmlFor="ig-gallery">{t('u.imageGenTab.saveToGallery')}</FieldLabel>
          <Switch id="ig-gallery" checked={ig.saveToGallery !== false} onCheckedChange={(v) => patch({ saveToGallery: v })} />
        </Field>

        {/* Renders with the settings above through the ENGINE's image bridge,
            so the effect of a prefix change is visible without leaving the tab. */}
        <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-sm font-medium">{t('u.imageGenTab.testRender')}</p>
              <p className="text-xs text-muted-foreground">{t('u.imageGenTab.testRenderHint')}</p>
            </div>
            <Button variant="outline" size="sm" onClick={runTest} disabled={testing}>
              {testing ? <CircleNotch className="size-3.5 animate-spin" /> : <MagicWand className="size-3.5" />}
              {t('u.imageGenTab.testButton')}
            </Button>
          </div>
          {preview && (
            <div className="flex items-start gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={preview.url} alt={preview.prompt} className="size-28 shrink-0 rounded-md object-cover" />
              <div className="min-w-0 flex-1">
                <p className="break-words font-mono text-caption text-muted-foreground">{preview.prompt}</p>
                <p className="mt-1 font-mono text-caption text-muted-foreground">{preview.model}</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
