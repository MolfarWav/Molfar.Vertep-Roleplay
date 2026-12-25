// The scenario of a card in the editor's Core tab: where it goes in the prompt, and "Fill it".
import { useEffect, useId, useRef, useState } from 'react'
import { toast } from 'sonner'
import { CircleNotch, MagicWand } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useT } from '@/hooks/use-t'
import { j } from '@/lib/engine'
import { profileOwners } from '@/lib/card-relations'
import { SCENARIO_DEPTH, SCENARIO_POSITIONS, type ScenarioPlace } from '@/lib/scenario-place'
import { estimateTokens, formatTokens, uid } from '@/lib/tokens'
import { shortModel } from '@/lib/utils'
import type { Character } from '@/lib/types'
import type { CardTasksState } from '@/components/character/use-card-tasks'

const PLACE_LABEL = { 'before-system': 'an.position.before', 'after-system': 'an.position.after', 'in-chat': 'an.position.chat' } as const
const PLACE_HINT = { preset: 'sc.place.preset.hint', 'before-system': 'sc.place.before.hint', 'after-system': 'sc.place.after.hint', 'in-chat': 'sc.place.chat.hint' } as const
const ROLES = ['system', 'user', 'assistant'] as const

/** Where the card sends its scenario. "The preset" is the absence of a choice, so it is stored as nothing. */
export function ScenarioPlaceField({ value, onChange }: { value?: ScenarioPlace; onChange: (next: ScenarioPlace | undefined) => void }) {
  const t = useT()
  const id = useId()
  const at = value?.position ?? 'preset'
  const pick = (v: string | null) => {
    const position = SCENARIO_POSITIONS.find((p) => p === v)
    // the role is offered only inside the chat: elsewhere a hidden "You" would still be sent
    if (position) onChange({ position, depth: value?.depth ?? SCENARIO_DEPTH, role: position === 'in-chat' ? value?.role ?? 'system' : 'system' })
    else if (v === 'preset') onChange(undefined)
  }
  return (
    <div className="flex min-w-0 flex-col gap-1.5" data-testid="scenario-place">
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-col gap-1">
          <Label className="text-xs">{t('sc.place')}</Label>
          <Select value={at} onValueChange={pick}>
            <SelectTrigger className="max-w-full max-md:min-h-11" aria-label={t('sc.place')} aria-describedby={`${id}-hint`}><SelectValue /></SelectTrigger>
            <SelectContent alignItemWithTrigger={false} className="w-auto min-w-(--anchor-width) max-w-[calc(100vw-2rem)]">
              <SelectItem value="preset">{t('sc.place.preset')}</SelectItem>
              {SCENARIO_POSITIONS.map((p) => <SelectItem key={p} value={p}>{t(PLACE_LABEL[p])}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {value?.position === 'in-chat' && (
          <>
            <div className="flex flex-col gap-1">
              <Label className="text-xs" htmlFor={`${id}-depth`}>{t('sc.depth')}</Label>
              <Input id={`${id}-depth`} type="number" min={0} max={100} value={value.depth} className="h-8 w-24 max-md:h-11"
                onChange={(e) => onChange({ ...value, depth: Math.min(100, Math.max(0, Math.floor(Number(e.target.value)) || 0)) })} />
            </div>
            <div className="flex flex-col gap-1">
              <Label className="text-xs">{t('an.role')}</Label>
              <Select value={value.role} onValueChange={(v) => { const role = ROLES.find((r) => r === v); if (role) onChange({ ...value, role }) }}>
                <SelectTrigger className="max-md:min-h-11" aria-label={t('sc.roleAria')}><SelectValue /></SelectTrigger>
                <SelectContent alignItemWithTrigger={false}>
                  {ROLES.map((r) => <SelectItem key={r} value={r}>{t(`an.role.${r}`)}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </>
        )}
      </div>
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">{t(PLACE_HINT[at])}{value ? ` ${t('sc.place.group')}` : ''}</p>
    </div>
  )
}

/** A filed proposal (`profile-drafts/scenario-<id>.json`, plugins/profile `scenarioRoute`). */
interface ScenarioDraft { at: number; text: string; model?: string; cut?: boolean; read?: { used: number; total: number } }

/** "Fill it": one model call proposes the scenario; the card changes only by the buttons of the proposal. */
export function ScenarioFill({ c, up, latest, tasks }: {
  c: Character
  up: (patch: Partial<Character>) => void
  /** the card as it is at this moment, for Undo (the toast outlives a render) */
  latest: () => Character
  tasks: Pick<CardTasksState, 'requestFor' | 'resolved'>
}) {
  const t = useT()
  const id = useId()
  const [draft, setDraft] = useState<ScenarioDraft | null>(null)
  const [text, setText] = useState('')
  const [wish, setWish] = useState('')
  const [busy, setBusy] = useState(false)
  const alive = useRef(true)
  const query = `/profile/scenario-draft?characterId=${encodeURIComponent(c.id)}`
  const show = (d: ScenarioDraft | null) => { setDraft(d); setText(d?.text ?? '') }

  useEffect(() => {
    alive.current = true
    let fresh = true
    j<{ draft: ScenarioDraft | null }>(query).then((r) => { if (fresh && r.draft) { setDraft((cur) => cur ?? r.draft); setText((cur) => cur || r.draft!.text) } }).catch(() => { /* no plugin: no draft */ })
    return () => { alive.current = false; fresh = false }
  }, [query])

  const empty = !c.description.trim() && !c.personality.trim() && !c.firstMessage.trim()
  const filled = !!c.scenario.trim()
  const model = tasks.resolved.model ? shortModel(tasks.resolved.model) : ''

  const run = async () => {
    if (busy || empty) return
    setBusy(true)
    try {
      const cast = profileOwners(c)
      const r = await j<{ ok?: boolean; draft?: ScenarioDraft; error?: string }>('/profile/scenario', {
        method: 'POST',
        body: JSON.stringify({
          characterId: c.id,
          card: { name: c.name, nickname: c.nickname ?? '', description: c.description, personality: c.personality, scenario: c.scenario, first_mes: c.firstMessage },
          ...(cast.length > 1 ? { cast } : {}),
          ...(wish.trim() ? { wish: wish.trim() } : {}),
          ...tasks.requestFor('scenario', `${c.description}\n${c.personality}\n${c.scenario}\n${c.firstMessage}`),
        }),
      })
      if (!r.ok || !r.draft) toast.error(t('sc.fail', { error: r.error ?? '—' }))
      else if (alive.current) show(r.draft)
    } catch (e) {
      toast.error(t('sc.fail', { error: String((e as Error).message ?? e) }))
    } finally {
      if (alive.current) setBusy(false)
    }
  }
  const drop = () => { show(null); void j(query, { method: 'DELETE' }).catch(() => { /* stays filed: offered again */ }) }
  const take = () => {
    const [before, next] = [latest().scenario, text.trim()]
    up({ scenario: next })
    drop()
    toast.success(t('sc.done'), { action: { label: t('ed.undo'), onClick: () => { if (latest().scenario === next) up({ scenario: before }) } } })
  }
  const addVariant = () => {
    const have = latest().scenarioVariants
    up({ scenarioVariants: [...have, { id: uid('var'), label: t('sc.variantName', { n: have.length + 1 }), content: text.trim() }] })
    drop()
    toast.success(t('sc.variantDone'))
  }

  return (
    <section aria-label={t('ce.scenario')} className="flex min-w-0 flex-col gap-3" data-testid="scenario-fill">
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label className="text-xs" htmlFor={`${id}-wish`}>{t('sc.wish')}</Label>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Input id={`${id}-wish`} value={wish} maxLength={600} placeholder={t('sc.wishPlaceholder')} className="min-w-0 flex-1 basis-56 max-md:h-11"
            onChange={(e) => setWish(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); void run() } }} />
          <Button size="sm" variant={draft || filled ? 'outline' : 'default'} className="max-md:h-11" disabled={busy || empty} onClick={() => void run()} aria-describedby={`${id}-from`}>
            {busy ? <CircleNotch className="size-4 animate-spin" aria-hidden="true" /> : <MagicWand className="size-4" aria-hidden="true" />}
            {busy ? t('ed.writing') : draft || filled ? t('sc.another') : t('sc.fill')}
          </Button>
          {model && <span className="min-w-0 truncate text-xs text-muted-foreground">{t('ed.with', { model })}</span>}
        </div>
        <p id={`${id}-from`} className="text-xs text-muted-foreground">{empty ? t('sc.nothing') : t('sc.from')}</p>
      </div>
      {draft && (
        <div className="flex min-w-0 flex-col gap-2 rounded-lg border border-sky-500/40 bg-sky-500/10 p-3" data-testid="scenario-draft">
          <h4 className="text-sm font-semibold">{t('sc.proposal')} <span className="text-xs font-normal tabular-nums text-muted-foreground">{t('ed.size', { n: formatTokens(estimateTokens(text)) })}</span></h4>
          <p className="text-xs text-muted-foreground">{t('sc.note')}</p>
          {draft.read && <p className="text-xs text-muted-foreground">{t('sc.read', { used: draft.read.used.toLocaleString(), total: draft.read.total.toLocaleString() })}</p>}
          <Textarea aria-label={t('sc.proposal')} rows={6} value={text} disabled={busy} onChange={(e) => setText(e.target.value)} className="max-h-[50vh] text-sm" />
          {draft.cut && text === draft.text && <p className="text-xs text-amber-700 dark:text-amber-300">{t('sc.cut')}</p>}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" className="max-md:h-11" disabled={!text.trim() || busy} onClick={take}>{filled ? t('sc.replace') : t('sc.use')}</Button>
            {filled && <Button size="sm" variant="outline" className="max-md:h-11" disabled={!text.trim() || busy} onClick={addVariant}>{t('sc.variant')}</Button>}
            <Button size="sm" variant="outline" className="max-md:h-11" disabled={busy} onClick={drop}>{t('ed.dismiss')}</Button>
          </div>
        </div>
      )}
    </section>
  )
}
