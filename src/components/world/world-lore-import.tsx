// A world from a lorebook (user, 2026-12-05): pick a book of the library or upload a JSON file (the usual lorebook importer stores it
// first), then say what each entry becomes: a person, a place, a faction, a thing, or general lore that stays in the book. The build model
// may suggest the kinds ("Sort with the DM"), never decides them. Used by "New world" (a new saved world) and by a saved world's Start tab
// (records added to it). The plugin side: importRoute and copyWorldLore in plugins/world/plugin.js.

import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { CircleNotch, MagicWand, UploadSimple } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useT } from '@/hooks/use-t'
import { bookEntryCount, importLorebookFiles } from '@/lib/engine'
import { useImportProgress } from '@/lib/import-progress'
import type { MsgKey } from '@/lib/i18n'
import { useApp } from '@/lib/store'
import { cn } from '@/lib/utils'
import { LORE_IMPORT_KINDS, loreImportKinds, loreImportPreview, type LoreImportEntry, type LoreImportKind } from '@/lib/world'

const SORT_CHUNK = 60

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** The kind's label in the picker: the records' own kind names, and "Stays in the book" for general lore. */
const KIND_LABEL: Record<LoreImportKind, MsgKey> = {
  person: 'world.import.kind.person',
  place: 'world.import.kind.place',
  group: 'world.import.kind.group',
  thing: 'world.import.kind.thing',
  lore: 'world.import.kind.lore',
}

export function WorldLoreImport({ worldId, blocked, submitLabel, onSubmit }: {
  /** a saved world being added to: entries it already has are shown as such */
  worldId?: string
  /** the form above is not filled in yet (a new world's name) */
  blocked?: boolean
  submitLabel: string
  /** throws on failure; the panel shows the message */
  onSubmit: (book: string, items: { uid: number; kind: LoreImportKind }[]) => Promise<void>
}) {
  const t = useT()
  const books = useApp((s) => s.lorebooks)
  const refreshLorebooks = useApp((s) => s.refreshLorebooks)
  const shelf = useMemo(() => [...books].sort((a, b) => a.name.localeCompare(b.name)), [books])
  const [bookId, setBookId] = useState('')
  const [entries, setEntries] = useState<LoreImportEntry[] | null>(null)
  const [textMax, setTextMax] = useState(3000)
  const [kinds, setKinds] = useState<Record<number, LoreImportKind>>({})
  // rows the player set by hand: a suggestion never overwrites them
  const touched = useRef(new Set<number>())
  const [find, setFind] = useState('')
  const [loading, setLoading] = useState(false)
  const [sorting, setSorting] = useState<{ done: number; total: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!bookId) { setEntries(null); return }
    let live = true
    setLoading(true)
    setErr('')
    touched.current = new Set()
    loreImportPreview(bookId, worldId)
      .then((r) => {
        if (!live) return
        setEntries(r.entries)
        setTextMax(r.textMax)
        // everything starts as lore: nothing becomes a record until the player (or the sorting) says so
        setKinds(Object.fromEntries(r.entries.map((e) => [e.uid, 'lore' as LoreImportKind])))
      })
      .catch((e) => { if (live) { setEntries(null); setErr(errText(e)) } })
      .finally(() => { if (live) setLoading(false) })
    return () => { live = false }
  }, [bookId, worldId])

  const upload = async (files: FileList | null) => {
    const file = files?.[0]
    if (fileRef.current) fileRef.current.value = ''
    if (!file) return
    setErr('')
    const before = new Set(useImportProgress.getState().jobs.map((j) => j.id))
    const ids = await importLorebookFiles([file], (m) => setErr(m))
    // the entry list below is the result: the progress card would only cover the Create button (a failed one stays)
    for (const job of useImportProgress.getState().jobs) if (!before.has(job.id) && !job.failed.length) useImportProgress.getState().dismiss(job.id)
    if (!ids.length) return
    await refreshLorebooks()
    setBookId(ids.at(-1)!)
  }

  const open = (e: LoreImportEntry) => !e.made && !e.taken && !e.secret
  const usable = entries?.filter(open) ?? []

  const sort = async () => {
    if (!bookId || !usable.length || sorting) return
    const uids = usable.map((e) => e.uid)
    setSorting({ done: 0, total: uids.length })
    setErr('')
    try {
      for (let i = 0; i < uids.length; i += SORT_CHUNK) {
        const part = uids.slice(i, i + SORT_CHUNK)
        const r = await loreImportKinds(bookId, part)
        if (!r.ok) {
          setErr(t('world.import.sortFail', { message: r.error ?? '' }))
          break
        }
        const got = r.kinds ?? {}
        setKinds((cur) => {
          const next = { ...cur }
          for (const uid of part) if (!touched.current.has(uid) && got[uid]) next[uid] = got[uid]!
          return next
        })
        setSorting({ done: Math.min(i + SORT_CHUNK, uids.length), total: uids.length })
      }
    } catch (e) {
      setErr(t('world.import.sortFail', { message: errText(e) }))
    } finally {
      setSorting(null)
    }
  }

  const records = usable.filter((e) => kinds[e.uid] !== 'lore').length
  const lore = (entries?.length ?? 0) - (entries?.filter((e) => e.made).length ?? 0) - records
  const q = find.trim().toLowerCase()
  const shown = entries ? (q ? entries.filter((e) => e.title.toLowerCase().includes(q) || e.keys.some((k) => k.toLowerCase().includes(q))) : entries) : []

  const submit = async () => {
    if (!bookId || busy || blocked) return
    setBusy(true)
    setErr('')
    try {
      await onSubmit(bookId, usable.map((e) => ({ uid: e.uid, kind: kinds[e.uid] ?? 'lore' })))
    } catch (e) {
      setErr(errText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-3" data-testid="world-lore-import">
      <div className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium" id="lore-import-book">{t('world.import.book')}</span>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={bookId} onValueChange={(v) => setBookId(v ?? '')}>
            <SelectTrigger className="min-w-0 flex-1 data-[size=default]:h-9 max-md:data-[size=default]:h-10" aria-labelledby="lore-import-book" data-testid="lore-import-pick"><SelectValue /></SelectTrigger>
            <SelectContent wide>
              <SelectItem value="">{t('world.import.pick')}</SelectItem>
              {shelf.map((b) => <SelectItem key={b.id} value={b.id}>{`${b.name} · ${t('world.import.entries', { n: bookEntryCount(b) })}`}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button variant="outline" className="max-md:h-10" onClick={() => fileRef.current?.click()} data-testid="lore-import-upload">
            <UploadSimple aria-hidden="true" />
            {t('world.import.upload')}
          </Button>
          <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={(e) => void upload(e.target.files)} />
        </div>
        <span className="text-xs text-muted-foreground">{t('world.import.bookHint')}</span>
      </div>

      {loading && <p className="flex items-center gap-2 text-sm text-muted-foreground"><CircleNotch className="size-4 animate-spin" aria-hidden="true" />{t('chats.panel.loading')}</p>}

      {entries && !loading && (
        entries.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('world.import.none')}</p>
        ) : (
          <>
            <div className="flex flex-col gap-2 rounded-md border border-border bg-card p-3">
              <p className="text-sm">{t('world.import.lead')}</p>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" className="max-md:h-10" onClick={() => void sort()} disabled={!!sorting || !usable.length} data-testid="lore-import-sort">
                  {sorting ? <CircleNotch className="animate-spin" aria-hidden="true" /> : <MagicWand aria-hidden="true" />}
                  {sorting ? t('world.import.sorting', { done: sorting.done, total: sorting.total }) : t('world.import.sort')}
                </Button>
                <span className="text-xs text-muted-foreground">{t('world.import.sortHint')}</span>
              </div>
            </div>
            {entries.length > 8 && (
              <Input value={find} onChange={(e) => setFind(e.target.value)} placeholder={t('world.import.find')} aria-label={t('world.import.find')} className="h-10 md:h-9" />
            )}
            <ul className="flex flex-col gap-1.5" data-testid="lore-import-list">
              {shown.map((e) => {
                const kind = kinds[e.uid] ?? 'lore'
                const long = e.size > textMax && kind !== 'lore'
                const fixed = e.made ? t('world.import.made') : e.taken ? t('world.import.taken') : e.secret ? t('world.import.secret') : ''
                return (
                  <li key={e.uid} className={cn('flex flex-col gap-2 rounded-md border border-border p-3 text-sm sm:flex-row sm:items-start', fixed ? 'bg-muted/40' : 'bg-card')} data-testid="lore-import-row">
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium" id={`lore-import-${e.uid}`}>{e.title}</span>
                        {e.constant && <span className="rounded-full bg-amber-500/15 px-2 text-caption font-medium text-amber-700 dark:text-amber-300">{t('world.import.constant')}</span>}
                      </span>
                      {e.keys.length > 0 && <span className="truncate text-xs text-muted-foreground">{e.keys.join(', ')}</span>}
                      <span className="line-clamp-2 text-xs text-foreground/80">{e.text}</span>
                      {long && <span className="text-xs text-amber-700 dark:text-amber-300">{t('world.import.long', { size: e.size, max: textMax })}</span>}
                    </div>
                    {fixed ? (
                      <span className="shrink-0 text-xs text-muted-foreground sm:w-44 sm:text-right">{fixed}</span>
                    ) : (
                      <Select
                        value={kind}
                        onValueChange={(v) => {
                          touched.current.add(e.uid)
                          setKinds((cur) => ({ ...cur, [e.uid]: v as LoreImportKind }))
                        }}
                      >
                        <SelectTrigger className={cn('shrink-0 max-sm:w-full sm:w-44 data-[size=default]:h-9 max-md:data-[size=default]:h-10', kind === 'lore' && 'text-muted-foreground')} aria-labelledby={`lore-import-${e.uid}`} data-testid="lore-import-kind"><SelectValue /></SelectTrigger>
                        <SelectContent wide>
                          {LORE_IMPORT_KINDS.map((k) => <SelectItem key={k} value={k}>{t(KIND_LABEL[k])}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    )}
                  </li>
                )
              })}
            </ul>
          </>
        )
      )}

      {err && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{err}</p>}

      {entries && entries.length > 0 && (
        <div className="sticky bottom-0 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border bg-background/95 py-3 backdrop-blur">
          <span className="min-w-0 flex-1 text-sm text-muted-foreground" aria-live="polite" data-testid="lore-import-summary">
            {t('world.import.summary', { records, lore: Math.max(0, lore) })}
          </span>
          <Button className="max-md:h-11" onClick={() => void submit()} disabled={busy || !!blocked || !!sorting} data-testid="lore-import-go">
            {busy && <CircleNotch className="animate-spin" aria-hidden="true" />}
            {submitLabel}
          </Button>
        </div>
      )}
    </div>
  )
}

/** Toast after an import: what became records, what was skipped, how much lore stays in the book. */
export function importToast(t: ReturnType<typeof useT>, r: { added: string[]; skipped: string[]; kept: number }) {
  toast.success(t('world.import.done', { n: r.added.length, lore: r.kept }), r.skipped.length ? { description: t('world.import.skipped', { names: r.skipped.slice(0, 5).join(', ') }) } : undefined)
}
