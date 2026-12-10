// "Suggest" in the card editor's Relations tab (#615, step 2): one model call per part of the card reads its text and the lorebook entries about its people
// and proposes the starting pairs; the owner ticks the ones to keep. Same shape as Structure it (plugins/profile files the draft, nothing changes until
// Accept), and the same card-task model and limits. What is kept goes into `extensions.molfar_relations` through the tab's own save, like a hand edit.
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { CircleNotch, MagicWand } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import type { CardTasksState } from '@/components/character/use-card-tasks'
import { PairTag, RelationSummary } from '@/components/dashboard/dash-relations'
import { useT } from '@/hooks/use-t'
import { j } from '@/lib/engine'
import {
  effectivePairs, loreForPeople, rowsToEdges, samePerson, statedDirections, type ProposedRow, type RelationsDraft,
} from '@/lib/card-relations'
import type { Character, Lorebook } from '@/lib/types'

const same = samePerson
const keyOf = (r: Pick<ProposedRow, 'from' | 'to'>) => `${r.from}\u0000${r.to}`
const modelName = (ref?: string) => (ref ? ref.replace(/^c_[^/]*\//, '') : '')

/** Suggest: the call (a long card is read in parts, one request each), the draft the plugin filed, and discarding it. */
export function useRelationsSuggest(c: Character, tasks: Pick<CardTasksState, 'requestFor'>, people: readonly string[], books: readonly Lorebook[]) {
  const t = useT()
  const [draft, setDraft] = useState<RelationsDraft | null>(null)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<{ part: number; parts: number } | null>(null)
  const query = `/profile/relations-draft?characterId=${encodeURIComponent(c.id)}`

  useEffect(() => {
    let alive = true
    setDraft(null)
    j<{ draft: RelationsDraft | null }>(query).then((r) => { if (alive) setDraft(r.draft) }).catch(() => { /* no plugin: no draft */ })
    return () => { alive = false }
  }, [query])

  const run = async (): Promise<void> => {
    setBusy(true)
    try {
      const text = `${c.description}\n${c.personality}`
      for (let part = 0; ; ) {
        const r = await j<{ ok?: boolean; draft?: RelationsDraft | null; error?: string; part?: number; parts?: number; done?: boolean; note?: string }>('/profile/relations', {
          method: 'POST',
          body: JSON.stringify({
            characterId: c.id,
            people,
            skip: statedDirections(c),
            lore: loreForPeople(books, people),
            card: { name: c.name, description: c.description, personality: c.personality, scenario: c.scenario, mes_example: c.exampleDialogue },
            ...tasks.requestFor('relations', text),
            part,
          }),
        })
        if (!r.ok) { toast.error(t('ct.rel.suggestFail', { error: r.error ?? '?' })); return }
        if (r.done === false && typeof r.parts === 'number') {
          part = (r.part ?? part) + 1
          setProgress({ part: part + 1, parts: r.parts })
          continue
        }
        setDraft(r.draft ?? null)
        if (!r.draft) toast.info(r.note ? `${t('ct.rel.suggestNone')} ${r.note}` : t('ct.rel.suggestNone'))
        return
      }
    } catch (e) {
      toast.error(t('ct.rel.suggestFail', { error: String((e as Error).message ?? e) }))
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }
  const drop = () => { setDraft(null); void j(query, { method: 'DELETE' }).catch(() => {}) }
  return { draft, busy, progress, run: () => { void run() }, drop }
}
export type RelationsSuggest = ReturnType<typeof useRelationsSuggest>

export function SuggestButton({ s, disabled }: { s: Pick<RelationsSuggest, 'busy' | 'progress' | 'run'>; disabled?: boolean }) {
  const t = useT()
  return (
    <Button variant="outline" className="max-md:min-h-10" disabled={s.busy || disabled} onClick={s.run} title={t('ct.rel.suggestTip')} data-testid="relations-suggest">
      {s.busy ? <CircleNotch className="animate-spin" aria-hidden="true" /> : <MagicWand aria-hidden="true" />}
      {s.busy ? (s.progress ? t('ct.rel.suggestBusyPart', s.progress) : t('ct.rel.suggestBusy')) : t('ct.rel.suggest')}
    </Button>
  )
}

/** How a proposed direction stands against the card now: free, set in this tab already, or a row of the Profile that the tab would replace. */
export function proposalStatus(c: Character, row: ProposedRow): 'new' | 'taken' | 'replaces' {
  const at = effectivePairs(c).find((p) => same(p.row.from, row.from) && same(p.row.to, row.to))
  return !at ? 'new' : at.source === 'tab' ? 'taken' : 'replaces'
}

/** The proposal: one line per direction with a box to keep it. A direction set in this tab is never touched; one that replaces a Profile row starts unticked. */
export function SuggestPanel({ c, draft, people, onAccept, onDiscard }: { c: Character; draft: RelationsDraft; people: readonly string[]; onAccept: (rows: ProposedRow[]) => void; onDiscard: () => void }) {
  const t = useT()
  const ref = useRef<HTMLElement>(null)
  const status = (r: ProposedRow) => proposalStatus(c, r)
  const [picked, setPicked] = useState<Set<string>>(() => new Set(draft.pairs.filter((r) => status(r) === 'new').map(keyOf)))
  useEffect(() => {
    setPicked(new Set(draft.pairs.filter((r) => proposalStatus(c, r) === 'new').map(keyOf)))
    // a new proposal starts from its own defaults; editing the card meanwhile does not reset the ticks
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.at])
  useEffect(() => {
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ref.current?.scrollIntoView?.({ block: 'start', behavior: reduce ? 'auto' : 'smooth' })
  }, [draft.at])
  const keep = draft.pairs.filter((r) => picked.has(keyOf(r)) && status(r) !== 'taken')
  const toggle = (r: ProposedRow, on: boolean) => setPicked((cur) => {
    const next = new Set(cur)
    if (on) next.add(keyOf(r)); else next.delete(keyOf(r))
    return next
  })
  const model = modelName(draft.model)
  return (
    <section ref={ref} className="flex min-w-0 flex-col gap-3 rounded-lg border border-sky-500/40 bg-sky-500/10 p-3 scroll-mt-4" data-testid="relations-suggestion" aria-label={t('ct.rel.suggestTitle')}>
      <div className="flex flex-col gap-1">
        <h3 className="font-heading text-base font-semibold">{t('ct.rel.suggestTitle')}</h3>
        <p className="text-xs text-muted-foreground">{t('ct.rel.suggestSummary', { count: draft.pairs.length })}{model ? ` ${t('ct.rel.suggestModel', { model })}` : ''}</p>
        {draft.note && <p className="text-xs italic text-muted-foreground">{draft.note}</p>}
      </div>
      <ul className="flex min-w-0 flex-col gap-1.5">
        {draft.pairs.map((r) => {
          const st = status(r)
          const added = [r.from, r.to].filter((n) => !people.some((p) => same(p, n)))
          const id = `sugg-${draft.at}-${keyOf(r).replace(/\W+/g, '-')}`
          return (
            <li key={keyOf(r)} className="flex min-w-0 items-start gap-2 border border-border bg-card p-2" data-testid="relations-suggestion-row">
              <Checkbox id={id} checked={picked.has(keyOf(r)) && st !== 'taken'} disabled={st === 'taken'} onCheckedChange={(v) => toggle(r, v === true)} aria-label={t('dash.pair.direction', { from: r.from, to: r.to })} className="mt-1" />
              <label htmlFor={id} className="flex min-w-0 flex-1 cursor-pointer flex-col gap-1">
                <RelationSummary edge={rowsToEdges([r])[0]} name={`${r.from} → ${r.to}`} />
                {r.why && <span className="break-words text-xs text-muted-foreground">{t('ct.rel.suggestWhy', { why: r.why })}</span>}
                {(r.clamp || st !== 'new' || added.length > 0) && (
                  <span className="flex min-w-0 flex-wrap items-center gap-1">
                    {added.length > 0 && <PairTag dashed>{t('ct.rel.suggestAdds', { names: added.join(', ') })}</PairTag>}
                    {st === 'taken' && <PairTag dashed>{t('ct.rel.suggestTaken')}</PairTag>}
                    {st === 'replaces' && <PairTag dashed>{t('ct.rel.suggestReplaces')}</PairTag>}
                    {r.clamp && <span className="text-xs text-muted-foreground">{t(r.clamp === 'cold' ? 'ct.rel.suggestClampCold' : 'ct.rel.suggestClampFloor')}</span>}
                  </span>
                )}
              </label>
            </li>
          )
        })}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button className="max-md:min-h-10" disabled={!keep.length} onClick={() => onAccept(keep)}>{t('ct.rel.suggestKeep', { count: keep.length })}</Button>
        <Button variant="outline" className="max-md:min-h-10" onClick={onDiscard}>{t('ct.rel.suggestDiscard')}</Button>
      </div>
    </section>
  )
}
