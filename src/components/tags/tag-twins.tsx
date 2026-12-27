// The top of the tag manager: tags that differ only in letter case, one Merge button each (#712). A merge changes the
// cards (or the personas) themselves, so it asks first with how many, and the toast's Undo puts everything back.

import { useMemo, useState } from 'react'
import { ArrowRight, GitMerge } from '@phosphor-icons/react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm'
import { TONES } from '@/components/ui/tone'
import { useT } from '@/hooks/use-t'
import { t as tNow } from '@/lib/i18n'
import { tagsOf } from '@/lib/persona-list'
import { saveInTurn } from '@/lib/save-in-turn'
import { useApp } from '@/lib/store'
import { mergedRecords, mergedTags, tagTwins, unmergedRecords, unmergedTags, type TagTwins } from '@/lib/tag-twins'
import type { Tag } from '@/lib/types'
import { cn } from '@/lib/utils'

type Scope = 'persona' | undefined

/** How many groups show before "Show all": the tag list itself must stay in reach. */
const FIRST = 4
/** The toast with Undo stays long enough to look at the cards behind it. */
const UNDO_MS = 15_000

/** What a tag sits on in this section, read now and not when the dialog was drawn. */
const tagsNow = (scope: Scope): { id: string; tags: string[] }[] =>
  scope === 'persona'
    ? useApp.getState().personas.map((p) => ({ id: p.id, tags: tagsOf(p) }))
    : useApp.getState().characters.map((c) => ({ id: c.id, tags: c.tags }))

/** Only the tags are sent, so a card the list holds as a summary is safe to save. False = not saved (the store put the old tags back). */
const saveTags = (scope: Scope, id: string, tags: string[]): Promise<boolean> =>
  scope === 'persona'
    ? useApp.getState().savePersona(id, { tags })
    : new Promise((done) => useApp.getState().updateCharacter(id, { tags }, done))

const undoMerge = async (scope: Scope, keep: string, was: Map<string, string[]>, list: readonly Tag[]) => {
  const id = toast.loading(tNow('u.tagTwins.undoing'))
  const rows = tagsNow(scope).flatMap((x) => {
    const before = was.get(x.id)
    const tags = before && unmergedTags(x.tags, before, keep)
    return tags ? [{ id: x.id, tags }] : []
  })
  // the records first: a card must not carry a tag the list does not know while the rest is saving
  useApp.getState().setTags(unmergedRecords(useApp.getState().tags, list, keep, scope))
  const saved = await saveInTurn(rows, (x) => saveTags(scope, x.id, x.tags))
  if (saved.length < rows.length) toast.error(tNow('u.tagTwins.undoStopped', undefined, { n: rows.length - saved.length }), { id, duration: 8000 })
  else toast.success(tNow('u.tagTwins.undone', undefined, { name: keep }), { id, duration: 4000 })
}

export function TagTwinsBlock({ tags, scope, onMerged }: {
  /** this section's tags */
  tags: Tag[]
  scope?: 'persona'
  /** the spellings that are gone and the one that stays: a filter that stood on one of them follows */
  onMerged?: (gone: string[], keep: string) => void
}) {
  const t = useT()
  const characters = useApp((s) => s.characters)
  const personas = useApp((s) => s.personas)
  // cards still coming in would keep the old spelling
  const pending = useApp((s) => (scope === 'persona' ? 0 : s.rosterPending))
  const [confirm, confirmDialog] = useConfirm()
  const [all, setAll] = useState(false)
  // while a merge runs the groups stay as they were: counted again after each card, the kept spelling could change under it
  const [run, setRun] = useState<{ keep: string; done: number; total: number; groups: TagTwins[] } | null>(null)
  const live = useMemo(
    () => tagTwins(scope === 'persona' ? personas.map((p) => ({ tags: tagsOf(p) })) : characters, [...tags].sort((a, b) => a.order - b.order).map((x) => x.name)),
    [scope, personas, characters, tags],
  )
  const groups = run?.groups ?? live
  const persona = scope === 'persona'

  const merge = async (g: TagTwins) => {
    const gone = g.names.slice(1).map((x) => x.name)
    const list = gone.map((x) => t('u.tagTwins.quoted', { name: x })).join(', ')
    const vars = { n: g.cards, list, name: g.keep }
    const ok = await confirm({
      title: t('u.tagTwins.askTitle', { name: g.keep }),
      description: `${t(g.cards === 0 ? 'u.tagTwins.askList' : persona ? 'u.tagTwins.askPersonas' : 'u.tagTwins.askCards', vars)} ${t('u.tagTwins.askUndo')}`,
      actionLabel: t('u.tagTwins.merge'),
      destructive: false,
    })
    if (!ok) return
    const before = tagsNow(scope)
    const rows = before.flatMap((x) => { const next = mergedTags(x.tags, g.keep); return next ? [{ id: x.id, tags: next }] : [] })
    const listBefore = useApp.getState().tags
    setRun({ keep: g.keep, done: 0, total: rows.length, groups: live })
    const saved = await saveInTurn(rows, (x) => saveTags(scope, x.id, x.tags), (done) => setRun((r) => (r ? { ...r, done } : r)))
    // a spelling that is still on a card keeps its place in the list
    const still = new Set(tagsNow(scope).flatMap((x) => x.tags))
    useApp.getState().setTags(mergedRecords(useApp.getState().tags, g.keep, scope, still))
    setRun(null)
    onMerged?.(gone.filter((x) => !still.has(x)), g.keep)
    const was = new Map(before.filter((x) => saved.some((r) => r.id === x.id)).map((x) => [x.id, x.tags]))
    const action = { label: t('u.tagTwins.undo'), onClick: () => void undoMerge(scope, g.keep, was, listBefore) }
    const left = rows.length - saved.length
    if (left > 0) toast.warning(t('u.tagTwins.stopped', { n: left }), saved.length ? { action, duration: UNDO_MS } : { duration: 8000 })
    else toast.success(t(persona ? 'u.tagTwins.donePersonas' : 'u.tagTwins.doneCards', { name: g.keep, n: saved.length }), { action, duration: UNDO_MS })
  }

  if (!groups.length) return confirmDialog
  const shown = all ? groups : groups.slice(0, FIRST)
  return (
    <section className={cn('flex flex-col gap-2 rounded-xl border p-3', TONES.amber.fill)} aria-label={t('u.tagTwins.title')} data-testid="tag-twins">
      <h3 className={cn('flex items-center gap-2 text-sm font-semibold', TONES.amber.ink)}>
        <GitMerge className="size-4 shrink-0" weight="bold" aria-hidden="true" />{t('u.tagTwins.title')}
      </h3>
      <p className="text-xs text-muted-foreground">{t(persona ? 'u.tagTwins.hintPersonas' : 'u.tagTwins.hintCards')}</p>
      <ul className="flex flex-col divide-y divide-border/60">
        {shown.map((g) => (
          <li key={g.keep} className="flex items-center gap-2 py-1.5">
            <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-1 text-sm">
              {g.names.slice(1).map((x) => (
                <span key={x.name} className="max-w-full break-words">{x.name} <span className="text-caption tabular-nums text-muted-foreground">{x.n}</span></span>
              ))}
              <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" aria-label={t('u.tagTwins.into')} />
              <span className="max-w-full break-words font-semibold">{g.keep} <span className="text-caption font-normal tabular-nums text-muted-foreground">{g.names[0].n}</span></span>
            </span>
            <Button variant="outline" size="sm" className="max-md:h-10" disabled={!!run || pending > 0} onClick={() => void merge(g)} aria-label={t('u.tagTwins.mergeInto', { name: g.keep })} data-testid="tag-twins-merge">
              {run?.keep === g.keep ? <span className="tabular-nums" role="status">{t('u.tagTwins.running', { done: run.done, total: run.total })}</span> : t('u.tagTwins.merge')}
            </Button>
          </li>
        ))}
      </ul>
      {groups.length > FIRST && (
        <Button variant="ghost" size="sm" className="self-start max-md:h-10" onClick={() => setAll(!all)}>{all ? t('u.tagTwins.fewer') : t('u.tagTwins.all', { n: groups.length })}</Button>
      )}
      {pending > 0 && <p className="text-xs text-muted-foreground" role="status">{t('u.tagTwins.loading')}</p>}
      {confirmDialog}
    </section>
  )
}
