import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  BookOpenText, Cpu, Eye, ImageSquare, Scroll, Sparkle, Brain, Compass,
  ArrowSquareOut, CircleNotch,
} from '@phosphor-icons/react'
import { toast } from 'sonner'
import { ModelPicker } from '@/components/settings/model-picker'
import { resolveHelperModels, type HelperId, type ModelSrc } from '@/lib/helper-models'
import { useT } from '@/hooks/use-t'
import { writeCanvasBoard } from '@/lib/canvas-board'
import { useApp } from '@/lib/store'
import { j, fetchImageModels, type ImageModelInfo, embedConfig } from '@/lib/engine'
import { fetchLitConfig, putLitConfig, type LitConfig } from '@/components/library/litopys-api'
import { loadWorldConfig, saveWorldConfig, type WorldConfig } from '@/lib/world'
import { saveMeanwhileConfig, type MeanwhileConfig } from '@/lib/meanwhile'
import { saveDirectionModel } from '@/lib/direction'
import { saveLettersConfig, useLetters } from '@/lib/letters'
import { loadAgentsModel, saveAgentsModel } from '@/lib/agents'
import { replyRef } from '@/lib/reply-model'
import { SearchSelect } from '@/components/ui/search-select'
import { cn, shortModel } from '@/lib/utils'
import { VisionChoice } from './vision-choice'
import { LayoutGrid, LayoutToolbar, useLayoutMode } from '@/components/ui/layout-grid'

/** What answers while a card's own field is empty. `bad` = nothing would answer. */
type Now = { text: string; from?: { card: string; label: string }; bad?: boolean }

const goToCard = (card: string) => {
  const el = document.querySelector<HTMLElement>(`[data-testid="models-hub-${card}"]`)
  el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  el?.querySelector<HTMLElement>('button[aria-label]')?.focus({ preventScroll: true })
}

const LINK = 'inline-flex min-h-8 items-center gap-1 text-left text-xs text-cta underline underline-offset-2 max-md:min-h-10'

function NowLine({ now }: { now: Now }) {
  const t = useT()
  return (
    <p className={cn('mt-1 flex flex-wrap items-center gap-x-2 break-words text-xs', now.bad ? 'text-destructive' : 'text-muted-foreground')}>
      <span className="min-w-0 [overflow-wrap:anywhere]">{t('mh.now', { model: now.text })}</span>
      {now.from && <button type="button" className={LINK} onClick={() => goToCard(now.from!.card)}>{t('hm.from', { source: now.from.label })}</button>}
    </p>
  )
}

function ModelRow({
  id, title, description, icon: Icon, tone, value, onChange, now, extra, allowDefault = true, required = false, busy = false,
}: {
  id: string; title: string; description: string; icon: typeof Cpu; tone: string; value: string; onChange: (value: string) => void
  now?: Now; extra?: ReactNode; allowDefault?: boolean; required?: boolean; busy?: boolean
}) {
  const t = useT()
  return (
    <section className="flex min-w-0 flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4" data-testid={`models-hub-${id}`}>
      <div className="flex min-w-0 items-start gap-3">
        <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl bg-muted', tone)}><Icon className="size-5" weight="duotone" aria-hidden="true" /></span>
        <div className="min-w-0">
          <h3 className="flex flex-wrap items-center gap-2 text-sm font-semibold">{title}
            {required && <span className="rounded-full border border-cta px-2 text-xs font-medium">{t('mh.needed')}</span>}
          </h3>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{description}</p>
          {!value && now && <NowLine now={now} />}
          {extra}
        </div>
      </div>
      <div className="flex min-w-0 items-center gap-2 [&>div]:w-full [&>div]:min-w-0">
        {busy && <CircleNotch className="size-4 animate-spin text-muted-foreground" aria-label={t('mh.loading')} />}
        <ModelPicker value={value} onChange={onChange} allowChatDefault={allowDefault} required={required} placeholderText={t('mh.choose')} chatDefaultLabel={id === 'direction' ? t('mh.off') : t('mh.auto')} ariaLabel={title} />
      </div>
    </section>
  )
}

/** Central view over the app's existing model fields. It only reads catalog/config routes and writes the same
 * persisted settings the focused screens already use; it never tests or invokes a generation provider. */
export function ModelsHub() {
  const layout = useLayoutMode('models.hub')
  const settings = useApp((s) => s.settings)
  const t = useT()
  const setView = useApp((s) => s.setView)
  const model = useApp((s) => s.model)
  const setModel = useApp((s) => s.setModel)
  // without a choice the engine takes the first model it offers; the helpers do not
  const auto = replyRef(model, useApp((s) => s.models))
  const updateSettings = useApp((s) => s.updateSettings)
  const [world, setWorld] = useState<WorldConfig | null>(null)
  const [lit, setLit] = useState<LitConfig | null>(null)
  const [dash, setDash] = useState<{ sensorModel: string } | null>(null)
  const [meanwhile, setMeanwhile] = useState<MeanwhileConfig | null>(null)
  const [direction, setDirection] = useState('')
  const [letters, setLetters] = useState('')
  const [agents, setAgents] = useState('')
  const [imageModels, setImageModels] = useState<ImageModelInfo[]>([])
  const [embedModel, setEmbedModel] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  const refresh = useCallback(async () => {
    setLoading(true)
    setFailed(false)
    const settled = await Promise.allSettled([
      loadWorldConfig(), fetchLitConfig(), j<{ sensorModel?: string }>('/dashboard/config'),
      j<{ config: MeanwhileConfig }>('/meanwhile/config'), j<{ config: { model?: string } }>('/direction/config'),
      j<{ config?: { model?: string } }>('/letters'), loadAgentsModel(), fetchImageModels(), embedConfig(),
    ])
    const [w, l, d, m, dir, letCfg, agentCfg, imgs, emb] = settled
    if (w.status === 'fulfilled') setWorld(w.value)
    if (l.status === 'fulfilled') setLit(l.value)
    if (d.status === 'fulfilled') setDash({ sensorModel: d.value.sensorModel ?? '' })
    if (m.status === 'fulfilled') setMeanwhile(m.value.config)
    if (dir.status === 'fulfilled') setDirection(dir.value.config.model ?? '')
    if (letCfg.status === 'fulfilled') setLetters(letCfg.value.config?.model ?? '')
    if (agentCfg.status === 'fulfilled') setAgents(agentCfg.value)
    if (imgs.status === 'fulfilled') setImageModels(imgs.value)
    if (emb.status === 'fulfilled') setEmbedModel(emb.value.model)
    if (settled.some((x) => x.status === 'rejected')) setFailed(true)
    setLoading(false)
  }, [])
  useEffect(() => { void refresh() }, [refresh])

  const save = useCallback(async (id: string, action: () => Promise<unknown>) => {
    setSaving(id)
    try { await action(); toast.success(t('mh.changed')) }
    catch (e) { toast.error(t('mh.saveError'), { description: e instanceof Error ? e.message : String(e) }) }
    finally { setSaving(null) }
  }, [t])

  const effective = useMemo(() => resolveHelperModels({
    appDefault: model ?? '', helper: settings.helperModel ?? '', chat: '', sensor: dash?.sensorModel ?? '', cardTasks: settings.cardTasks?.model ?? '',
    worldPlay: world?.model ?? '', worldBuild: world?.buildModel ?? '', meanwhile: meanwhile?.model ?? '',
    direction, library: lit?.model ?? '', letters, agents,
  }), [model, settings.helperModel, dash, settings.cardTasks, world, meanwhile, direction, lit, letters, agents])
  // where a borrowed model comes from: the card of this page that holds it
  const sources: Partial<Record<ModelSrc, { card: string; label: string }>> = {
    helper: { card: 'helper', label: t('mh.helper') },
    sensor: { card: 'dashboard', label: t('mh.dashboard') },
    world: { card: 'world-play', label: t('mh.world') },
    litopys: { card: 'chronicle', label: t('mh.chronicle') },
    default: { card: 'default', label: t('mh.default') },
  }
  const nowOf = (id: HelperId): Now => {
    const row = effective.find(r => r.id === id)
    if (loading) return { text: t('mh.loading') }
    if (row?.source === 'chat' && !row.model) return { text: t('hm.chatModel') }
    // without a model of its own Direction is simply off: a choice, not a fault
    if (!row?.model && id === 'direction') return { text: t('mh.nothingDirection') }
    if (!row || !row.model) return { text: t('mh.nothing'), bad: true }
    return { text: shortModel(row.model), from: sources[row.source] }
  }
  // the Soul rating also tries the chat's model, so it can differ from the card's other tasks
  const soul = effective.find(r => r.id === 'soul')
  const tasks = effective.find(r => r.id === 'cardTasks')
  const soulDiffers = !loading && !!soul && !!tasks && (soul.model !== tasks.model || soul.source !== tasks.source)
  const imagePick = (v: string) => updateSettings({ imageGen: { ...(settings.imageGen ?? { enabled: false, model: '', promptPrefix: '', negativePrompt: '', interactive: true }), model: v } })
  const imageRef = settings.imageGen?.model ?? ''

  const backgroundTitle = t('mh.backgrounds')
  const inheritImage = t('mh.inheritImage')
  const imageOptions = imageModels.map(m => ({ value: m.provider + '/' + m.id, label: m.favorite?.name || m.label, group: m.connectionName ?? m.provider }))
  const imageName = (ref: string) => {
    const entry = imageModels.find(m => m.provider + '/' + m.id === ref)
    return entry?.favorite?.name || entry?.label || ref
  }

  const imageNow: Now = loading ? { text: t('mh.loading') }
    : imageRef ? { text: imageName(imageRef) }
    : imageModels.length ? { text: t('mh.auto') }
    : { text: t('mh.nothingImage'), bad: !!settings.imageGen?.enabled }
  const link = (label: string, onClick: () => void) => <button type="button" className={LINK} onClick={onClick}>{label}<ArrowSquareOut className="size-3.5 shrink-0" aria-hidden="true" /></button>

  return (
    <main className="mx-auto flex w-full max-w-[1300px] @container flex-col gap-4 p-3 sm:gap-5 sm:p-5" data-testid="models-hub">
      <header className="flex items-center justify-between gap-2 text-sm text-muted-foreground"><span className="flex min-w-0 items-center gap-2"><Cpu className="size-5 shrink-0 text-cta" />{t('mh.subtitle')}</span><LayoutToolbar mode={layout} /></header>
      {loading && <p className="text-xs text-muted-foreground" role="status">{t('mh.loading')}</p>}
      {failed && <button className="text-left text-sm text-destructive underline" onClick={() => void refresh()}>{t('mh.retry')}</button>}
      <fieldset disabled={loading || !!saving} className="min-w-0">
        <LayoutGrid mode={layout} columns={3} items={[
          { id: 'default', span: 1, label: t('mh.default'), content: <ModelRow id="default" title={t('mh.default')} description={t('mh.defaultDesc')} icon={Cpu} tone="text-sky-600 dark:text-sky-400" value={model ?? ''} onChange={(v) => void save('default', () => setModel(v || null))} allowDefault={false} required={!auto} now={auto ? { text: t('mh.nowFirst', { model: shortModel(auto) }) } : { text: t('mh.nothing'), bad: true }} busy={saving === 'default'} /> },
          { id: 'helper', span: 1, label: t('mh.helper'), content: <ModelRow id="helper" title={t('mh.helper')} description={t('mh.helperDesc')} icon={Sparkle} tone="text-teal-600 dark:text-teal-400" value={settings.helperModel ?? ''} onChange={(v) => void save('helper', async () => { updateSettings({ helperModel: v }) })} busy={saving === 'helper'} /> },
          { id: 'card-tasks', span: 1, label: t('mh.card'), content: <ModelRow id="card-tasks" title={t('mh.card')} description={t('mh.cardDesc')} icon={Brain} tone="text-violet-600 dark:text-violet-400" value={settings.cardTasks?.model ?? ''} onChange={(v) => void save('card-tasks', async () => { updateSettings({ cardTasks: { model: v } }) })} now={nowOf('cardTasks')} extra={<>
            {soulDiffers && <p className="mt-1 text-xs text-muted-foreground">{t('mh.soulNow', { model: nowOf('soul').text })}</p>}
            {link(t('mh.openCharacters'), () => setView('characters'))}
          </>} busy={saving === 'card-tasks'} /> },
        { id: 'dashboard', span: 1, label: t('mh.dashboard'), content: <ModelRow id="dashboard" title={t('mh.dashboard')} description={t('mh.dashboardDesc')} icon={Eye} tone="text-emerald-600 dark:text-emerald-400" value={dash?.sensorModel ?? ''} onChange={(v) => void save('dashboard', async () => { const r = await j<{ sensorModel: string }>('/dashboard/config', { method: 'PUT', body: JSON.stringify({ sensorModel: v }) }); setDash({ sensorModel: r.sensorModel ?? v }) })} now={nowOf('sensor')} busy={saving === 'dashboard'} /> },
        { id: 'world-play', span: 1, label: t('mh.world'), content: <ModelRow id="world-play" title={t('mh.world')} description={t('mh.worldDesc')} icon={Compass} tone="text-amber-600 dark:text-amber-400" value={world?.model ?? ''} onChange={(v) => void save('world-play', async () => { setWorld(await saveWorldConfig({ model: v })) })} now={nowOf('worldPlay')} busy={saving === 'world-play'} /> },
        { id: 'world-build', span: 1, label: t('mh.build'), content: <ModelRow id="world-build" title={t('mh.build')} description={t('mh.buildDesc')} icon={Scroll} tone="text-orange-600 dark:text-orange-400" value={world?.buildModel ?? ''} onChange={(v) => void save('world-build', async () => { setWorld(await saveWorldConfig({ buildModel: v })) })} now={nowOf('worldBuild')} busy={saving === 'world-build'} /> },
        { id: 'chronicle', span: 1, label: t('mh.chronicle'), content: <ModelRow id="chronicle" title={t('mh.chronicle')} description={t('mh.chronicleDesc')} icon={BookOpenText} tone="text-cyan-600 dark:text-cyan-400" value={lit?.model ?? ''} onChange={(v) => void save('chronicle', async () => { const r = await putLitConfig({ model: v }); setLit(r) })} now={nowOf('library')} busy={saving === 'chronicle'} /> },
        { id: 'meanwhile', span: 1, label: t('mh.meantime'), content: <ModelRow id="meanwhile" title={t('mh.meantime')} description={t('mh.meantimeDesc')} icon={Sparkle} tone="text-pink-600 dark:text-pink-400" value={meanwhile?.model ?? ''} onChange={(v) => void save('meanwhile', async () => { const r = await saveMeanwhileConfig({ model: v }); setMeanwhile(r) })} now={nowOf('meanwhile')} busy={saving === 'meanwhile'} /> },
        { id: 'direction', span: 1, label: t('mh.direction'), content: <ModelRow id="direction" title={t('mh.direction')} description={t('mh.directionDesc')} icon={Compass} tone="text-indigo-600 dark:text-indigo-400" value={direction} onChange={(v) => void save('direction', async () => { setDirection(await saveDirectionModel(v)) })} now={nowOf('direction')} busy={saving === 'direction'} /> },
        { id: 'letters', span: 1, label: t('mh.letters'), content: <ModelRow id="letters" title={t('mh.letters')} description={t('mh.lettersDesc')} icon={BookOpenText} tone="text-lime-600 dark:text-lime-400" value={letters} onChange={(v) => void save('letters', async () => { await saveLettersConfig({ model: v }); if ((useLetters.getState().config.model ?? '') !== v) throw new Error(t('mh.saveError')); setLetters(v) })} now={nowOf('letters')} busy={saving === 'letters'} /> },
        { id: 'agents', span: 1, label: t('mh.agents'), content: <ModelRow id="agents" title={t('mh.agents')} description={t('mh.agentsDesc')} icon={Brain} tone="text-purple-600 dark:text-purple-400" value={agents} onChange={(v) => void save('agents', async () => { await saveAgentsModel(v); setAgents(v) })} now={nowOf('agents')} extra={link(t('mh.openAgents'), () => { writeCanvasBoard('agents'); setView('canvas') })} busy={saving === 'agents'} /> },
        { id: 'image', span: 1, label: t('mh.image'), content: <section className="flex min-w-0 flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4" data-testid="models-hub-image">
          <div className="flex min-w-0 items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-rose-600 dark:text-rose-400"><ImageSquare className="size-5" weight="duotone" aria-hidden="true" /></span><div><h3 className="text-sm font-semibold">{t('mh.image')}</h3><p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{t('mh.imageDesc')}</p>{!imageRef && <NowLine now={imageNow} />}</div></div>
          <SearchSelect value={imageRef} ariaLabel={t('mh.image')} display={imageName(imageRef)} options={[{ value: '', label: t('mh.auto') }, ...imageOptions]}
            onChange={(v) => { imagePick(v); toast.success(t('mh.changed')) }} />
        </section> },
        { id: 'vision', span: 1, label: t('mh.vision'), content: <VisionChoice /> },
        { id: 'backgrounds', span: 1, label: backgroundTitle, content: <section className="flex min-w-0 flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4" data-testid="models-hub-backgrounds">
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-amber-500"><ImageSquare className="size-5" weight="duotone" aria-hidden /></span>
            <div><h3 className="text-sm font-semibold">{backgroundTitle}</h3>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{t('mh.backgroundsDesc')}</p>
              {world && !world.imageModel && <NowLine now={imageNow} />}
            </div>
          </div>
          <SearchSelect disabled={!world} value={world?.imageModel ?? ''} ariaLabel={backgroundTitle} display={imageName(world?.imageModel ?? '')}
            options={[{ value: '', label: inheritImage }, ...imageOptions]}
            onChange={v => void save('backgrounds', async () => setWorld(await saveWorldConfig({ imageModel: v })))} />
        </section> },
        { id: 'embeddings', span: 1, label: t('mh.embeddings'), content: <section className="flex min-w-0 flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4" data-testid="models-hub-embeddings">
          <div className="flex min-w-0 items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-teal-600 dark:text-teal-400"><BookOpenText className="size-5" weight="duotone" aria-hidden="true" /></span><div><h3 className="text-sm font-semibold">{t('mh.embeddings')}</h3><p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{t('mh.embeddingsDesc')}</p>{embedModel !== null && <NowLine now={embedModel ? { text: embedModel } : { text: t('mh.nothing'), bad: true }} />}</div></div>
          <button type="button" className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-border px-3 text-sm hover:bg-accent" onClick={() => void import('@/lib/shell-bridge').then(({ openSettingsTab }) => openSettingsTab('memory')).catch((e) => toast.error(String(e)))}><ArrowSquareOut className="size-4" aria-hidden="true" />{t('mh.engineSettings')}</button>
        </section> },
        ]} />
      </fieldset>

    </main>
  )
}
