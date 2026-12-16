import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  BookOpenText, Cpu, Eye, ImageSquare, Scroll, Sparkle, Brain, Compass,
  ArrowSquareOut, CircleNotch,
} from '@phosphor-icons/react'
import { toast } from 'sonner'
import { ModelPicker } from '@/components/settings/model-picker'
import { resolveHelperModels } from '@/lib/helper-models'
import { useApp } from '@/lib/store'
import { resolveLanguage } from '@/lib/i18n'
import { j, fetchImageModels, type ImageModelInfo, embedConfig } from '@/lib/engine'
import { fetchLitConfig, putLitConfig, type LitConfig } from '@/components/library/litopys-api'
import { loadWorldConfig, saveWorldConfig, type WorldConfig } from '@/lib/world'
import { saveMeanwhileConfig, type MeanwhileConfig } from '@/lib/meanwhile'
import { saveDirectionModel } from '@/lib/direction'
import { saveLettersConfig, useLetters } from '@/lib/letters'
import { loadAgentsModel, saveAgentsModel } from '@/lib/agents'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn, shortModel } from '@/lib/utils'
import { VisionChoice } from './vision-choice'
import { LayoutGrid, LayoutToolbar, useLayoutMode } from '@/components/ui/layout-grid'

const COPY = {
  en: {
    title: 'Models', subtitle: 'App defaults · Individual chats, cards and agent roles can override these choices.',
    default: 'Chat replies', defaultDesc: 'The default model for new chats and any task that falls back to the app default.',
    card: 'Character writing', cardDesc: 'Structure cards, fill empty fields, and rate a character’s Soul. A card can still override this.',
    dashboard: 'Dashboard', dashboardDesc: 'Reads the current chat and updates its state. Empty follows the chat model.',
    world: 'World DM', worldDesc: 'Updates the world after replies.', build: 'World builder', buildDesc: 'Creates or expands a world before play.',
    chronicle: 'Litopys · Chronicle', chronicleDesc: 'Writes and organizes remembered story events. Empty follows the chat model.',
    meantime: 'Meanwhile', meantimeDesc: 'Moves events forward between scenes. Empty follows World, Dashboard, Chronicle, chat, then default.',
    direction: 'Story director', directionDesc: 'Plans story beats. No model means the director stays idle.',
    letters: 'Letters', lettersDesc: 'Writes occasional notes from characters who have been away. Empty follows Chronicle, then default.',
    agents: 'Agents', agentsDesc: 'Runs installed character agents. An agent or role can choose its own model.',
    image: 'Image generation', imageDesc: 'Draws portraits and scene pictures. World backgrounds can choose a separate override.',
    embeddings: 'Memory search', embeddingsDesc: 'Embeddings find related memories and facts; this does not write story text.',
    useDefault: 'Automatic', useApp: 'Automatic', noModel: 'No model selected', loading: 'Loading saved choices…',
    current: 'In force', source: 'Fallback', settings: 'Manage in engine settings', visionAuto: 'Automatic selection',
    empty: 'No connected models are available yet.', changed: 'Model assignment saved.', error: 'Could not save this model assignment.',
  },
  uk: {
    title: 'Моделі', subtitle: 'Для всього застосунку · Чат, картка або роль агента можуть мати власну модель.',
    default: 'Відповіді в чаті', defaultDesc: 'Модель за замовчуванням для нових чатів і завдань, що переходять до налаштування застосунку.',
    card: 'Робота з персонажами', cardDesc: 'Структурування карток, заповнення порожніх полів і оцінка душі персонажа. Картка може мати власну модель.',
    dashboard: 'Дашборд', dashboardDesc: 'Читає поточний чат і оновлює його стан. Порожнє значення використовує модель чату.',
    world: 'Ведучий гри', worldDesc: 'Оновлює світ після відповідей.', build: 'Створення світу', buildDesc: 'Створює або розширює світ перед грою.',
    chronicle: 'Літопис', chronicleDesc: 'Записує та впорядковує події історії. Порожнє значення використовує модель чату.',
    meantime: 'Тим часом', meantimeDesc: 'Розвиває події між сценами. Далі використовуються Світ, Дашборд, Хроніки, чат і модель за замовчуванням.',
    direction: 'Режисер історії', directionDesc: 'Планує сюжетні події. Без моделі режисер не працює.',
    letters: 'Листи', lettersDesc: 'Створює короткі нотатки від персонажів, яких давно не було. Далі використовуються Хроніки та модель за замовчуванням.',
    agents: 'Агенти', agentsDesc: 'Запускає встановлених агентів персонажів. Агент або його роль може мати власну модель.',
    image: 'Генерація зображень', imageDesc: 'Створює портрети й зображення сцен. Фони світу можуть мати окрему модель.',
    embeddings: 'Пошук у пам’яті', embeddingsDesc: 'Векторні представлення знаходять пов’язані спогади й факти; текст історії не пишуть.',
    useDefault: 'Автоматично', useApp: 'Автоматично', noModel: 'Модель не вибрано', loading: 'Завантаження збережених налаштувань…',
    current: 'Зараз діє', source: 'Резерв', settings: 'Керувати в налаштуваннях рушія', visionAuto: 'Автоматичний вибір',
    empty: 'Підключених моделей ще немає.', changed: 'Вибір моделі збережено.', error: 'Не вдалося зберегти вибір моделі.',
  },
} as const

type CopyKey = keyof typeof COPY.en

function ModelRow({
  id, title, description, icon: Icon, tone, value, onChange, fallback, allowDefault = true, busy = false,
}: {
  id: string; title: string; description: string; icon: typeof Cpu; tone: string; value: string; onChange: (value: string) => void
  fallback: string; allowDefault?: boolean; busy?: boolean
}) {
  const t = useApp((s) => resolveLanguage(s.settings.language) === 'uk' ? COPY.uk : COPY.en)
  return (
    <section className="flex min-w-0 flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4" data-testid={`models-hub-${id}`}>
      <div className="flex min-w-0 items-start gap-3">
        <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl bg-muted', tone)}><Icon className="size-5" weight="duotone" aria-hidden="true" /></span>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold">{title}</h3>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{description}</p>
          {!value && <p className="mt-1.5 break-all text-caption text-muted-foreground">{t.current} · {fallback}</p>}
        </div>
      </div>
      <div className="flex min-w-0 items-center gap-2 [&>div]:w-full [&>div]:min-w-0">
        {busy && <CircleNotch className="size-4 animate-spin text-muted-foreground" aria-label={t.loading} />}
        <ModelPicker value={value} onChange={onChange} allowChatDefault={allowDefault} chatDefaultLabel={id === 'direction' ? (t === COPY.uk ? 'Вимкнено' : 'Off') : t.useDefault} ariaLabel={title} />
      </div>
    </section>
  )
}

/** Central view over the app's existing model fields. It only reads catalog/config routes and writes the same
 * persisted settings the focused screens already use; it never tests or invokes a generation provider. */
export function ModelsHub() {
  const layout = useLayoutMode('models.hub')
  const settings = useApp((s) => s.settings)
  const language = resolveLanguage(settings.language)
  const t = COPY[language === 'uk' ? 'uk' : 'en']
  const model = useApp((s) => s.model)
  const setModel = useApp((s) => s.setModel)
  const updateSettings = useApp((s) => s.updateSettings)
  const [world, setWorld] = useState<WorldConfig | null>(null)
  const [lit, setLit] = useState<LitConfig | null>(null)
  const [dash, setDash] = useState<{ sensorModel: string } | null>(null)
  const [meanwhile, setMeanwhile] = useState<MeanwhileConfig | null>(null)
  const [direction, setDirection] = useState('')
  const [letters, setLetters] = useState('')
  const [agents, setAgents] = useState('')
  const [imageModels, setImageModels] = useState<ImageModelInfo[]>([])
  const [embedModel, setEmbedModel] = useState('')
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
    try { await action(); toast.success(t.changed) }
    catch (e) { toast.error(t.error, { description: e instanceof Error ? e.message : String(e) }) }
    finally { setSaving(null) }
  }, [t.changed, t.error])

  const effective = useMemo(() => resolveHelperModels({
    appDefault: model ?? '', chat: '', sensor: dash?.sensorModel ?? '', cardTasks: settings.cardTasks?.model ?? '',
    worldPlay: world?.model ?? '', worldBuild: world?.buildModel ?? '', meanwhile: meanwhile?.model ?? '',
    direction, library: lit?.model ?? '', letters, agents,
  }), [model, dash, settings.cardTasks, world, meanwhile, direction, lit, letters, agents])
  const short = (ref: string) => ref ? shortModel(ref) : t.noModel
  const liveLabel = (id: typeof effective[number]['id']) => {
    const row = effective.find(r => r.id === id)
    if (loading) return t.loading
    if (!row) return t.noModel
    if (row.source === 'chat') return language === 'uk' ? 'Модель чату' : 'Chat model'
    return short(row.model)
  }
  const imagePick = (v: string) => updateSettings({ imageGen: { ...(settings.imageGen ?? { enabled: false, model: '', promptPrefix: '', negativePrompt: '', interactive: true }), model: v } })
  const imageRef = settings.imageGen?.model ?? ''

  const backgroundTitle = language === 'uk' ? 'Фони світу' : 'World backgrounds'
  const inheritImage = language === 'uk' ? 'Використовувати модель малювання' : 'Use image generation model'
  const imageOptions = imageModels.map(m => {
    const ref = m.provider + '/' + m.id
    return <SelectItem key={ref} value={ref}>{m.favorite?.name || m.label} · {m.connectionName ?? m.provider}</SelectItem>
  })
  const imageName = (ref: string) => {
    const entry = imageModels.find(m => m.provider + '/' + m.id === ref)
    return entry?.favorite?.name || entry?.label || ref
  }

  return (
    <main className="mx-auto flex w-full max-w-[1300px] @container flex-col gap-4 p-3 sm:gap-5 sm:p-5" data-testid="models-hub">
      <header className="flex items-center justify-between gap-2 text-sm text-muted-foreground"><span className="flex min-w-0 items-center gap-2"><Cpu className="size-5 shrink-0 text-cta" />{t.subtitle}</span><LayoutToolbar mode={layout} /></header>
      {loading && <p className="text-xs text-muted-foreground" role="status">{t.loading}</p>}
      {failed && <button className="text-left text-sm text-destructive underline" onClick={() => void refresh()}>{language === 'uk' ? 'Не всі налаштування завантажено. Повторити' : 'Some settings could not load. Retry'}</button>}
      <fieldset disabled={loading || !!saving} className="min-w-0">
        <LayoutGrid mode={layout} columns={3} items={[
          { id: 'default', span: 1, label: t.default, content: <ModelRow id="default" title={t.default} description={t.defaultDesc} icon={Cpu} tone="text-sky-600 dark:text-sky-400" value={model ?? ''} onChange={(v) => void save('default', () => setModel(v || null))} fallback={short(model ?? '')} allowDefault={false} busy={saving === 'default'} /> },
          { id: 'card-tasks', span: 1, label: t.card, content: <ModelRow id="card-tasks" title={t.card} description={t.cardDesc} icon={Brain} tone="text-violet-600 dark:text-violet-400" value={settings.cardTasks?.model ?? ''} onChange={(v) => void save('card-tasks', async () => { updateSettings({ cardTasks: { model: v } }) })} fallback={liveLabel('cardTasks')} busy={saving === 'card-tasks'} /> },
        { id: 'dashboard', span: 1, label: t.dashboard, content: <ModelRow id="dashboard" title={t.dashboard} description={t.dashboardDesc} icon={Eye} tone="text-emerald-600 dark:text-emerald-400" value={dash?.sensorModel ?? ''} onChange={(v) => void save('dashboard', async () => { const r = await j<{ sensorModel: string }>('/dashboard/config', { method: 'PUT', body: JSON.stringify({ sensorModel: v }) }); setDash({ sensorModel: r.sensorModel ?? v }) })} fallback={liveLabel('sensor')} busy={saving === 'dashboard'} /> },
        { id: 'world-play', span: 1, label: t.world, content: <ModelRow id="world-play" title={t.world} description={t.worldDesc} icon={Compass} tone="text-amber-600 dark:text-amber-400" value={world?.model ?? ''} onChange={(v) => void save('world-play', async () => { setWorld(await saveWorldConfig({ model: v })) })} fallback={liveLabel('worldPlay')} busy={saving === 'world-play'} /> },
        { id: 'world-build', span: 1, label: t.build, content: <ModelRow id="world-build" title={t.build} description={t.buildDesc} icon={Scroll} tone="text-orange-600 dark:text-orange-400" value={world?.buildModel ?? ''} onChange={(v) => void save('world-build', async () => { setWorld(await saveWorldConfig({ buildModel: v })) })} fallback={liveLabel('worldBuild')} busy={saving === 'world-build'} /> },
        { id: 'chronicle', span: 1, label: t.chronicle, content: <ModelRow id="chronicle" title={t.chronicle} description={t.chronicleDesc} icon={BookOpenText} tone="text-cyan-600 dark:text-cyan-400" value={lit?.model ?? ''} onChange={(v) => void save('chronicle', async () => { const r = await putLitConfig({ model: v }); setLit(r) })} fallback={liveLabel('library')} busy={saving === 'chronicle'} /> },
        { id: 'meanwhile', span: 1, label: t.meantime, content: <ModelRow id="meanwhile" title={t.meantime} description={t.meantimeDesc} icon={Sparkle} tone="text-pink-600 dark:text-pink-400" value={meanwhile?.model ?? ''} onChange={(v) => void save('meanwhile', async () => { const r = await saveMeanwhileConfig({ model: v }); setMeanwhile(r) })} fallback={liveLabel('meanwhile')} busy={saving === 'meanwhile'} /> },
        { id: 'direction', span: 1, label: t.direction, content: <ModelRow id="direction" title={t.direction} description={t.directionDesc} icon={Compass} tone="text-indigo-600 dark:text-indigo-400" value={direction} onChange={(v) => void save('direction', async () => { setDirection(await saveDirectionModel(v)) })} fallback={liveLabel('direction')} busy={saving === 'direction'} /> },
        { id: 'letters', span: 1, label: t.letters, content: <ModelRow id="letters" title={t.letters} description={t.lettersDesc} icon={BookOpenText} tone="text-lime-600 dark:text-lime-400" value={letters} onChange={(v) => void save('letters', async () => { await saveLettersConfig({ model: v }); if ((useLetters.getState().config.model ?? '') !== v) throw new Error(t.error); setLetters(v) })} fallback={liveLabel('letters')} busy={saving === 'letters'} /> },
        { id: 'agents', span: 1, label: t.agents, content: <ModelRow id="agents" title={t.agents} description={t.agentsDesc} icon={Brain} tone="text-purple-600 dark:text-purple-400" value={agents} onChange={(v) => void save('agents', async () => { await saveAgentsModel(v); setAgents(v) })} fallback={liveLabel('agents')} busy={saving === 'agents'} /> },
        { id: 'image', span: 1, label: t.image, content: <section className="flex min-w-0 flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4" data-testid="models-hub-image">
          <div className="flex min-w-0 items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-rose-600 dark:text-rose-400"><ImageSquare className="size-5" weight="duotone" aria-hidden="true" /></span><div><h3 className="text-sm font-semibold">{t.image}</h3><p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{t.imageDesc}</p><p className="mt-1.5 break-all font-mono text-caption text-muted-foreground">{t.current}: {imageRef ? imageModels.find((x) => `${x.provider}/${x.id}` === imageRef)?.label ?? imageRef : t.useApp}</p></div></div>
          <Select value={imageRef || '__engine_default'} onValueChange={(v) => { if (v) { imagePick(v === '__engine_default' ? '' : v); toast.success(t.changed) } }}>
            <SelectTrigger className="w-full" aria-label={t.image}><SelectValue>{imageRef ? imageName(imageRef) : t.useApp}</SelectValue></SelectTrigger><SelectContent><SelectItem value="__engine_default">{t.useApp}</SelectItem>{imageOptions}</SelectContent>
          </Select>
        </section> },
        { id: 'vision', span: 1, label: language === 'uk' ? 'Розпізнавання зображень' : 'Image recognition', content: <VisionChoice /> },
        { id: 'backgrounds', span: 1, label: backgroundTitle, content: <section className="flex min-w-0 flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4" data-testid="models-hub-backgrounds">
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-amber-500"><ImageSquare className="size-5" weight="duotone" aria-hidden /></span>
            <div><h3 className="text-sm font-semibold">{backgroundTitle}</h3>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{language === 'uk' ? 'Малює локації. Можна вибрати окрему модель для пейзажів.' : 'Draws locations. Choose a separate model for scenery if needed.'}</p>
            </div>
          </div>
          <Select disabled={!world} value={world?.imageModel || '__inherit'} onValueChange={v => {
            if (v) void save('backgrounds', async () => setWorld(await saveWorldConfig({ imageModel: v === '__inherit' ? '' : v })))
          }}>
            <SelectTrigger className="w-full" aria-label={backgroundTitle}><SelectValue>{world?.imageModel ? imageName(world.imageModel) : inheritImage}</SelectValue></SelectTrigger>
            <SelectContent><SelectItem value="__inherit">{inheritImage}</SelectItem>{imageOptions}</SelectContent>
          </Select>
        </section> },
        { id: 'embeddings', span: 1, label: t.embeddings, content: <section className="flex min-w-0 flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4" data-testid="models-hub-embeddings">
          <div className="flex min-w-0 items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-teal-600 dark:text-teal-400"><BookOpenText className="size-5" weight="duotone" aria-hidden="true" /></span><div><h3 className="text-sm font-semibold">{t.embeddings}</h3><p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{t.embeddingsDesc}</p><p className="mt-1.5 break-all font-mono text-caption text-muted-foreground">{embedModel || t.noModel}</p></div></div>
          <button type="button" className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-border px-3 text-sm hover:bg-accent" onClick={() => void import('@/lib/shell-bridge').then(({ openSettingsTab }) => openSettingsTab('memory')).catch((e) => toast.error(String(e)))}><ArrowSquareOut className="size-4" aria-hidden="true" />{t.settings}</button>
        </section> },
        ]} />
      </fieldset>

    </main>
  )
}
