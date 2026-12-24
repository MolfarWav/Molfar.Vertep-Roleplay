import { useEffect, useId, useRef, useState } from 'react'
import { toast } from 'sonner'
import { ArrowsClockwise, CircleNotch, MagicWand } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Textarea } from '@/components/ui/textarea'
import { useT } from '@/hooks/use-t'
import { j } from '@/lib/engine'
import { profileOwners } from '@/lib/card-relations'
import { CR_SCENES, crJoinScenes, type CrScene, type CrSceneKind } from '@/lib/creator/packs/character.js'
import { estimateTokens, formatTokens } from '@/lib/tokens'
import { shortModel } from '@/lib/utils'
import type { Character } from '@/lib/types'
import type { CardTasksState } from '@/components/character/use-card-tasks'

/** A filed proposal (`profile-drafts/examples-<id>.json`, plugins/profile `examplesRoute`). */
export interface ExamplesDraft { at: number; model?: string; scenes: CrScene[]; read?: { used: number; total: number } }

/** The field with the new scenes under what it already holds. */
export const addExamples = (have: string, scenes: string): string => (have.trim() ? `${have.trimEnd()}\n\n${scenes}` : scenes)

const size = (text: string) => formatTokens(estimateTokens(text))

/**
 * "Fill it" under the Example dialogue field (Molfar.Vertep#679): one model call reads the whole card and proposes four scenes in
 * the character's voice. The proposal is filed by the plugin; the field changes only by Add below, Replace or Use these.
 */
export function ExamplesFill({ c, up, latest, tasks }: {
  c: Character
  up: (patch: Partial<Character>) => void
  /** the field as it is at this moment, for Undo (the toast outlives a render) */
  latest: () => string
  tasks: Pick<CardTasksState, 'requestFor' | 'resolved'>
}) {
  const t = useT()
  const uid = useId()
  const [draft, setDraft] = useState<ExamplesDraft | null>(null)
  const [busy, setBusy] = useState<'all' | CrSceneKind | null>(null)
  const alive = useRef(true)
  const query = `/profile/examples-draft?characterId=${encodeURIComponent(c.id)}`

  useEffect(() => {
    alive.current = true
    j<{ draft: ExamplesDraft | null }>(query).then((r) => { if (alive.current) setDraft((cur) => cur ?? r.draft) }).catch(() => { /* no plugin: no draft */ })
    return () => { alive.current = false }
  }, [query])

  const have = c.exampleDialogue
  const source = `${c.description}\n${c.personality}\n${c.scenario}\n${c.firstMessage}`
  const empty = !c.description.trim() && !c.personality.trim() && !c.firstMessage.trim()
  const model = tasks.resolved.model ? shortModel(tasks.resolved.model) : ''

  /** The whole set, or one scene of the proposal again (`others` = the texts on screen that it must not repeat). */
  const run = async (scene?: CrSceneKind, others = ''): Promise<CrScene | null> => {
    setBusy(scene ?? 'all')
    try {
      const cast = profileOwners(c)
      const r = await j<{ ok?: boolean; draft?: ExamplesDraft; error?: string }>('/profile/examples', {
        method: 'POST',
        body: JSON.stringify({
          characterId: c.id,
          card: { name: c.name, nickname: c.nickname ?? '', description: c.description, personality: c.personality, scenario: c.scenario, first_mes: c.firstMessage, mes_example: have },
          ...(cast.length > 1 ? { cast } : {}),
          ...(scene ? { scene, at: draft?.at, others } : {}),
          ...tasks.requestFor('examples', source),
        }),
      })
      if (!r.ok || !r.draft) { toast.error(t('ed.fail', { error: r.error ?? '—' })); return null }
      if (alive.current) setDraft(r.draft)
      return r.draft.scenes.find((s) => s.kind === scene) ?? null
    } catch (e) {
      toast.error(t('ed.fail', { error: String((e as Error).message ?? e) }))
      return null
    } finally {
      if (alive.current) setBusy(null)
    }
  }
  const drop = () => { setDraft(null); void j(query, { method: 'DELETE' }).catch(() => { /* stays filed: offered again */ }) }
  const take = (next: string) => {
    const before = latest()
    up({ exampleDialogue: next })
    drop()
    toast.success(t('ed.done'), { action: { label: t('ed.undo'), onClick: () => { if (latest() === next) up({ exampleDialogue: before }) } } })
  }

  return (
    <section aria-label={t('ce.exampleDialogue')} className="flex min-w-0 flex-col gap-3" data-testid="examples-fill">
      <div className="flex min-w-0 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Button size="sm" variant={draft || have.trim() ? 'outline' : 'default'} className="max-md:h-11" disabled={!!busy || empty} onClick={() => void run()} aria-describedby={`${uid}-from`}>
            {busy === 'all' ? <CircleNotch className="size-4 animate-spin" aria-hidden="true" /> : <MagicWand className="size-4" aria-hidden="true" />}
            {busy === 'all' ? t('ed.writing') : have.trim() ? t('ed.more') : t('ed.fill')}
          </Button>
          {model && <span className="min-w-0 truncate text-xs text-muted-foreground">{t('ed.with', { model })}</span>}
        </div>
        <p id={`${uid}-from`} className="text-xs text-muted-foreground">{empty ? t('ed.nothing') : t('ed.from')}</p>
      </div>
      {draft && <Proposal key={draft.at} draft={draft} have={have} busy={busy} run={run} take={take} drop={drop} />}
    </section>
  )
}

/** The scenes, each with a tick, its price and Another; then what to do with them. Edits stay while one scene is written again. */
function Proposal({ draft, have, busy, run, take, drop }: {
  draft: ExamplesDraft
  have: string
  busy: 'all' | CrSceneKind | null
  run: (scene: CrSceneKind, others: string) => Promise<CrScene | null>
  take: (next: string) => void
  drop: () => void
}) {
  const t = useT()
  const [texts, setTexts] = useState<Partial<Record<CrSceneKind, string>>>(() => Object.fromEntries(draft.scenes.map((s) => [s.kind, s.text])))
  const [off, setOff] = useState<Partial<Record<CrSceneKind, boolean>>>({})
  const textOf = (k: CrSceneKind) => (texts[k] ?? '').trim()
  const kept = CR_SCENES.filter((k) => !off[k] && textOf(k)).map((k) => ({ text: textOf(k) }))
  const scenes = crJoinScenes(kept)
  const filled = !!have.trim()

  const again = async (k: CrSceneKind) => {
    const s = await run(k, crJoinScenes(CR_SCENES.filter((x) => textOf(x)).map((x) => ({ text: textOf(x) }))))
    if (!s) return
    setTexts((cur) => ({ ...cur, [k]: s.text }))
    setOff((cur) => ({ ...cur, [k]: false }))
  }

  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-lg border border-sky-500/40 bg-sky-500/10 p-3" data-testid="examples-draft">
      <div className="flex flex-col gap-1">
        <h4 className="text-sm font-semibold">{t('ed.proposal')}</h4>
        <p className="text-xs text-muted-foreground">{t('ed.note')}</p>
        {draft.read && <p className="text-xs text-muted-foreground">{t('ed.read', { used: draft.read.used.toLocaleString(), total: draft.read.total.toLocaleString() })}</p>}
      </div>
      {CR_SCENES.map((k) => {
        const s = draft.scenes.find((x) => x.kind === k)
        const label = k === 'other' && s?.who ? t('ed.otherWho', { who: s.who }) : t(`ed.${k}`)
        // a warning about the model's text goes once the user has changed it
        const own = !!s && textOf(k) === s.text.trim()
        return (
          <div key={k} className="flex min-w-0 flex-col gap-1.5" data-testid={`example-${k}`}>
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
              <label className="flex min-h-10 min-w-0 flex-1 items-center gap-2 text-sm font-medium md:min-h-0">
                <Checkbox checked={!!s && !off[k]} disabled={!s} onCheckedChange={(v) => setOff((cur) => ({ ...cur, [k]: v !== true }))} aria-label={t('ed.keep', { scene: label })} />
                <span className="min-w-0 break-words">{label}</span>
                {s && <span className="shrink-0 text-xs font-normal tabular-nums text-muted-foreground">{t('ed.size', { n: size(textOf(k)) })}</span>}
              </label>
              <Button size="sm" variant="ghost" className="max-md:h-11" disabled={!!busy} onClick={() => void again(k)} aria-label={s ? t('ed.anotherOf', { scene: label }) : `${t('ed.writeIt')}: ${label}`}>
                {busy === k ? <CircleNotch className="size-4 animate-spin" aria-hidden="true" /> : <ArrowsClockwise className="size-4" aria-hidden="true" />}
                {busy === k ? t('ed.writing') : s ? t('ed.another') : t('ed.writeIt')}
              </Button>
            </div>
            {!s ? <p className="text-xs text-muted-foreground">{t('ed.missing')}</p> : !off[k] && (
              <Textarea aria-label={label} rows={5} value={texts[k] ?? ''} disabled={busy === k} onChange={(e) => setTexts((cur) => ({ ...cur, [k]: e.target.value }))} className="max-h-[50vh] text-sm" />
            )}
            {!off[k] && own && s.cut && <p className="text-xs text-amber-700 dark:text-amber-300">{t('ed.cut')}</p>}
            {!off[k] && own && s.unknown && s.who && <p className="text-xs text-amber-700 dark:text-amber-300">{t('ed.unknown', { who: s.who })}</p>}
          </div>
        )
      })}
      <div className="flex flex-col gap-1.5 border-t border-sky-500/30 pt-3">
        <div className="flex flex-wrap gap-2">
          {filled ? (
            <>
              <Button size="sm" className="max-md:h-11" disabled={!kept.length || !!busy} onClick={() => take(addExamples(have, scenes))}>{t('ed.add', { n: size(addExamples(have, scenes)) })}</Button>
              <Button size="sm" variant="outline" className="max-md:h-11" disabled={!kept.length || !!busy} onClick={() => take(scenes)}>{t('ed.replace', { n: size(scenes) })}</Button>
            </>
          ) : (
            <Button size="sm" className="max-md:h-11" disabled={!kept.length || !!busy} onClick={() => take(scenes)}>{t('ed.use', { n: size(scenes) })}</Button>
          )}
          <Button size="sm" variant="outline" className="max-md:h-11" disabled={!!busy} onClick={drop}>{t('ed.dismiss')}</Button>
        </div>
        <p className="text-xs text-muted-foreground">{filled ? t('ed.cost', { n: size(have) }) : t('ed.costEmpty')}</p>
      </div>
    </div>
  )
}
