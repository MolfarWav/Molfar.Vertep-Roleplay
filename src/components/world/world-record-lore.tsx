// What a world record can ask of the lorebook scan (Molfar.Vertep#569, phase 4): more words with a rule, a condition on
// the scene, "stays on", a priority and a folder. The editor reuses the lorebook entry's own blocks (KeyBlocks,
// SceneConditions); the record carries them as `lore`, in the lorebook entry's field names, and the plugin writes them into
// the entry. Plus "Try it": the real scanner on the book the records make.

import { createContext, useContext, useEffect, useState } from 'react'
import { Flask } from '@phosphor-icons/react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Fold } from '@/components/ui/fold'
import { Input } from '@/components/ui/input'
import { NumControl, Segmented, SettingRow } from '@/components/ui/setting-row'
import { Switch } from '@/components/ui/switch'
import { KeyBlocks, SceneConditions } from '@/components/lore/entry-conditions'
import { KeywordTest } from '@/components/lore/keyword-test'
import { useT } from '@/hooks/use-t'
import type { MsgKey } from '@/lib/i18n'
import type { EngineLorebook } from '@/lib/engine'
import type { LoreEntry } from '@/lib/types'
import { loadWorldBook, type RecordLore } from '@/lib/world'
import { cn } from '@/lib/utils'

/** The folders the world book already has, as suggestions for a record's folder. */
export const FolderNames = createContext<string[]>([])

export type Priority = 'low' | 'normal' | 'high' | 'always'
const PRIORITIES: Priority[] = ['low', 'normal', 'high', 'always']
const ORDER_OF: Record<Priority, number | undefined> = { low: 50, normal: undefined, high: 150, always: 200 }

/** The priority a record's order and "even when room is short" amount to. */
export function priorityOf(l: RecordLore): Priority {
  if (l.ignoreBudget) return 'always'
  if (l.order !== undefined && l.order > 100) return 'high'
  if (l.order !== undefined && l.order < 100) return 'low'
  return 'normal'
}

/** True when the record asks nothing of the scan: it comes up by its name and keys alone. */
export const loreEmpty = (l: RecordLore | undefined): boolean => !l || Object.keys(l).length === 0

const hasConditions = (l: RecordLore): boolean => !!(l.secondaryKeys?.length || l.moreKeys?.some((b) => b.keys.length) || l.sceneFilter)

/** One line of what is set, for the closed fold. */
export function loreSummary(t: ReturnType<typeof useT>, l: RecordLore): string {
  const parts: string[] = []
  if (hasConditions(l)) parts.push(t('world.lore.s.conditions'))
  if (l.latch || l.sticky) parts.push(t('world.lore.s.stays'))
  const p = priorityOf(l)
  if (p !== 'normal') parts.push(t(`world.lore.prio.${p}` as MsgKey))
  if (l.folder) parts.push(t('world.lore.s.folder', { name: l.folder }))
  return parts.length ? parts.join(' · ') : t('world.lore.s.none')
}

/** The record's `lore` after one change from an entry-editor block, with empty parts dropped. */
function merged(l: RecordLore, patch: Record<string, unknown>): RecordLore {
  const next: Record<string, unknown> = { ...l }
  for (const [k, v] of Object.entries(patch)) {
    const key = k === 'logic' ? 'selectiveLogic' : k
    if (v === undefined || v === '' || (Array.isArray(v) && v.length === 0)) delete next[key]
    else next[key] = v
  }
  // the rule means nothing without words, but it is kept while the player is filling the list
  return next as RecordLore
}

/** The fold in the record form: all of it is optional, and the closed fold says what is set. */
export function LoreFold({ lore, onChange }: { lore: RecordLore; onChange: (l: RecordLore) => void }) {
  const t = useT()
  const folderNames = useContext(FolderNames)
  // the editor's blocks read a lorebook entry: this is the part of one they use
  const entry = { id: 'record', logic: lore.selectiveLogic ?? 'AND_ANY', secondaryKeys: lore.secondaryKeys ?? [], moreKeys: lore.moreKeys, sceneFilter: lore.sceneFilter } as unknown as LoreEntry
  const set = (patch: Record<string, unknown>) => onChange(merged(lore, patch))
  const prio = priorityOf(lore)
  const setPrio = (p: Priority) => {
    const next = { ...lore } as Record<string, unknown>
    delete next.order
    delete next.ignoreBudget
    if (ORDER_OF[p] !== undefined) next.order = ORDER_OF[p]
    if (p === 'always') next.ignoreBudget = true
    onChange(next as RecordLore)
  }
  return (
    <Fold id="record-lore" title={t('world.lore.title')} summary={loreSummary(t, lore)}>
      <div data-testid="record-lore">
        <p className="px-4 py-3 text-caption text-muted-foreground">{t('world.lore.lead')}</p>
        <KeyBlocks entry={entry} onChange={(p) => set(p as Record<string, unknown>)} />
        <SceneConditions entry={entry} onChange={(p) => set(p as Record<string, unknown>)} />
        <SettingRow label={t('lore.ed.latch')} status={t('lore.ed.latchHint')}>
          <Switch tone="cta" checked={!!lore.latch} onCheckedChange={(v) => set({ latch: v || undefined })} aria-label={t('lore.ed.latch')} />
        </SettingRow>
        <SettingRow label={t('lore.ed.sticky')} status={t('lore.ed.stickyHint')}>
          <NumControl label={t('lore.ed.sticky')} value={lore.sticky ?? 0} min={0} max={10000} onCommit={(n) => set({ sticky: n || undefined })} />
        </SettingRow>
        <div className="flex flex-col gap-1.5 px-4 py-3">
          <span className="text-body font-medium">{t('world.lore.prio')}</span>
          <Segmented<Priority>
            label={t('world.lore.prio')}
            value={prio}
            options={PRIORITIES.map((p) => ({ id: p, label: t(`world.lore.prio.${p}` as MsgKey) }))}
            onChange={setPrio}
            className="self-start max-w-full flex-wrap"
          />
          <p className="text-caption text-muted-foreground">{t(`world.lore.prio.${prio}.hint` as MsgKey)}</p>
        </div>
        <label className="flex flex-col gap-1.5 px-4 py-3">
          <span className="text-body font-medium">{t('world.lore.folder')}</span>
          <Input
            value={lore.folder ?? ''}
            maxLength={190}
            list="world-folder-names"
            placeholder={t('world.lore.folderPh')}
            onChange={(e) => set({ folder: e.target.value })}
            className="h-10 md:h-9"
            data-testid="lore-folder"
          />
          <datalist id="world-folder-names">{folderNames.map((n) => <option key={n} value={n} />)}</datalist>
          <span className="text-caption text-muted-foreground">{t('world.lore.folderHint')}</span>
        </label>
      </div>
    </Fold>
  )
}

/** Small tags on a record's card: what it asks of the scan, so a held-back record is not a surprise. */
export function LoreTags({ lore }: { lore: RecordLore | undefined }) {
  const t = useT()
  if (loreEmpty(lore) || !lore) return null
  const p = priorityOf(lore)
  const tag = 'rounded-full border border-border bg-muted px-1.5 py-0.5 text-caption leading-none text-muted-foreground'
  return (
    <ul className="mt-1 flex flex-wrap items-center gap-1" aria-label={t('world.lore.title')} data-testid="record-lore-tags">
      {hasConditions(lore) && <li className={cn(tag, 'border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300')}>{t('world.lore.s.conditions')}</li>}
      {(lore.latch || lore.sticky) && <li className={tag}>{t('world.lore.s.stays')}</li>}
      {p !== 'normal' && <li className={tag}>{t(`world.lore.prio.${p}` as MsgKey)}</li>}
      {lore.folder && <li className={tag}>{t('world.lore.s.folder', { name: lore.folder })}</li>}
    </ul>
  )
}

/** "Try it": paste a line, see which records come up (the engine's real scanner on the book the records make). */
export function TryButton({ wkey }: { wkey: string }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [book, setBook] = useState<EngineLorebook | null>(null)
  // the records may have changed since the last time: read them again each time the box opens
  useEffect(() => {
    if (!open) return
    let live = true
    setBook(null)
    loadWorldBook(wkey).then((b) => { if (live) setBook(b) }).catch((e: unknown) => { if (live) toast.error(e instanceof Error ? e.message : String(e)) })
    return () => { live = false }
  }, [open, wkey])
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)} className="max-md:h-10" data-testid="records-try">
        <Flask className="size-4" aria-hidden="true" />{t('world.lore.try')}
      </Button>
      <KeywordTest open={open} onOpenChange={setOpen} book={null} engineBook={book} title={t('world.lore.tryTitle')} />
    </>
  )
}
