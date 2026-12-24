import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useT } from '@/hooks/use-t'
import type { MsgKey } from '@/lib/i18n'
import { effectivePatch, mergeDraft, sameValue } from '@/lib/card-draft'
import { changeText, draftChanges, revertChange, type DraftChange } from '@/lib/draft-changes'
import { noteUnsaved, setLeaveGuard, type LeaveGuard, type UnsavedWindow } from '@/lib/leave-guard'
import type { DraftPrompt } from '@/components/character/draft-dialogs'

/** A change held beside the card's fields that the same Save writes (the card's model choice, #104; the Soul tab's edits). */
export interface SideDraft {
  dirty: boolean
  /** Shown in the list of unsaved changes. */
  label: string
  /** The editor panel it belongs to (a dot on that tab). */
  panel: string
  save: () => Promise<boolean>
  discard: () => void
  /** Taken before a discard: brings the discarded change back. */
  keep?: () => () => void
}

/** What the draft edits: how the record is read, compared by tab, and written. One constant per editor. */
export interface DraftKind<T extends { id: string }> {
  /** the record as the app holds it now */
  stored: (id: string) => T | undefined
  /** the record as the engine has it now (Save compares with it) */
  refresh?: (id: string) => Promise<unknown>
  write: (id: string, patch: Partial<T>) => Promise<boolean>
  /** the tabs that hold a changed field */
  panels: (base: T, patch: Partial<T>) => Set<string>
  /** the window that shows the "unsaved" dot */
  window: UnsavedWindow
  /** whether a state change takes the user away from this editor */
  moves: LeaveGuard['moves']
  /** a value's text in the list of changes, where the plain rules have none */
  text?: (key: string, v: unknown) => string | null
  /** the rows of the list with their names, for a record whose fields are not the card's (a lorebook's entries) */
  changes?: (base: T, patch: Partial<T>) => (DraftChange & { label: string })[]
}

/** One row of the save bar's list. */
export interface ChangeRow extends Omit<DraftChange, 'keys' | 'ext' | 'restExtras'> {
  label: string
  revert: () => void
}

const named = <T extends { id: string }>(kind: DraftKind<T>, base: T, patch: Partial<T>): (DraftChange & { label?: string })[] =>
  kind.changes?.(base, patch) ?? draftChanges(base, patch, kind.text ?? changeText)

const NO_SIDES: readonly SideDraft[] = []

/**
 * The working copy of an editor with Save changes (GitHub #103 for the card, #715 for the persona page). `up(patch)`
 * changes the draft only; nothing reaches the record until `saveNow`. What is shown is the stored record with the draft
 * laid over it. A draft that meets a record changed in the meantime (Molfar, an accepted soul proposal, sync) asks which
 * side to keep.
 */
export function useRecordDraft<T extends { id: string }>(record: T, kind: DraftKind<T>, opts: { frozen?: boolean; sides?: readonly SideDraft[] } = {}) {
  const t = useT()
  const [draft, setDraft] = useState<Partial<T>>({})
  const draftRef = useRef<Partial<T>>({})
  /** The card as it was when the draft began: what "changed" is measured against. */
  const baseRef = useRef<T | null>(null)
  const recordRef = useRef(record)
  recordRef.current = record
  const sides = opts.sides ?? NO_SIDES
  const sidesRef = useRef(sides)
  sidesRef.current = sides
  const frozenRef = useRef(!!opts.frozen)
  frozenRef.current = !!opts.frozen
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const [prompt, setPromptState] = useState<DraftPrompt | null>(null)
  const promptRef = useRef<DraftPrompt | null>(null)
  const setPrompt = (p: DraftPrompt | null) => { promptRef.current = p; setPromptState(p) }
  const conflictResolve = useRef<((ok: boolean) => void) | null>(null)
  const [savedFlash, setSavedFlash] = useState(false)
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (flashTimer.current) clearTimeout(flashTimer.current) }, [])

  const effective = useMemo(() => effectivePatch(baseRef.current ?? record, draft), [draft, record])
  const dirty = Object.keys(effective).length > 0 || sides.some((s) => s.dirty)
  const changes = useMemo(() => named(kind, baseRef.current ?? record, effective), [effective, record, kind])
  const label = useCallback((x: DraftChange & { label?: string }) => x.label ?? t(`cd.f.${x.id}` as MsgKey), [t])
  const labels = useMemo(() => [...changes.map(label), ...sides.filter((s) => s.dirty).map((s) => s.label)], [changes, sides, label])
  const panels = useMemo(() => {
    const p = new Set(kind.panels(baseRef.current ?? record, draft))
    for (const s of sides) if (s.dirty) p.add(s.panel)
    return p
  }, [draft, record, sides, kind])

  /** Read at any moment (the store asks while a state change is still on its way to a render). */
  const dirtyNow = useCallback(() => {
    const base = baseRef.current ?? recordRef.current
    return Object.keys(effectivePatch(base, draftRef.current)).length > 0 || sidesRef.current.some((s) => s.dirty)
  }, [])

  const c: T = useMemo(() => ({ ...record, ...draft }), [record, draft])
  const cRef = useRef(c)
  cRef.current = c

  /** What the last Discard threw away, until the next edit: one press must not cost an evening's work. */
  const dropped = useRef<{ draft: Partial<T>; base: T | null; sides: (() => void)[] } | null>(null)
  const [discarded, setDiscarded] = useState(false)

  const forgetDiscard = useCallback(() => { dropped.current = null; setDiscarded(false) }, [])
  // a new edit anywhere (a soul too, which never passes through `up`) ends the offer
  useEffect(() => { if (dirty) forgetDiscard() }, [dirty, forgetDiscard])

  const up = useCallback((patch: Partial<T>) => {
    if (frozenRef.current) return
    if (!baseRef.current) baseRef.current = recordRef.current
    draftRef.current = { ...draftRef.current, ...patch }
    setDraft(draftRef.current)
    forgetDiscard()
  }, [forgetDiscard])

  /** The draft as it is this moment, and whether it may be changed now (the card operations of the `cards` plugin). */
  const access = useMemo(() => ({
    read: (): T => ({ ...recordRef.current, ...draftRef.current }),
    canEdit: () => recordRef.current.id === record.id && !frozenRef.current && !savingRef.current && !promptRef.current,
    stage: up,
  }), [record.id, up])

  const clearAll = () => {
    draftRef.current = {}
    baseRef.current = null
    setDraft({})
  }

  /** Drops what was written from the draft; an edit made while the save ran stays. */
  const settle = (snapshot: Partial<T>) => {
    const left: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(draftRef.current)) {
      if (k in snapshot && sameValue((snapshot as Record<string, unknown>)[k], v)) continue
      left[k] = v
    }
    draftRef.current = left as Partial<T>
    setDraft(draftRef.current)
    baseRef.current = Object.keys(left).length ? (kind.stored(record.id) ?? recordRef.current) : null
  }

  const flash = () => {
    setSavedFlash(true)
    if (flashTimer.current) clearTimeout(flashTimer.current)
    flashTimer.current = setTimeout(() => setSavedFlash(false), 2500)
  }

  /** Writes `patch` once, then the side changes one by one, then clears the draft. Resolves false when the engine refused. */
  const commit = (patch: Partial<T>): Promise<boolean> => new Promise((resolve) => {
    const snapshot = draftRef.current
    savingRef.current = true
    setSaving(true)
    const finish = async (stored: boolean) => {
      let ok = stored
      for (const s of sidesRef.current) if (ok && s.dirty) ok = await s.save()
      savingRef.current = false
      setSaving(false)
      if (ok) { settle(snapshot); forgetDiscard(); flash() } else toast.error(t('cd.failed'))
      resolve(ok)
    }
    if (Object.keys(patch).length === 0) { void finish(true); return }
    void kind.write(record.id, patch).then(finish)
  })

  const saveNow = useCallback(async (): Promise<boolean> => {
    if (savingRef.current) return false
    // the card as the engine has it now: a change made a moment ago (Molfar, another tab) must be seen
    try { await kind.refresh?.(record.id) } catch { /* offline: compare with what is held */ }
    const base = baseRef.current ?? recordRef.current
    const stored = kind.stored(record.id) ?? recordRef.current
    const m = mergeDraft(base, stored, draftRef.current)
    if (!Object.keys(m.conflicting).length) return commit(m.patch)
    return await new Promise<boolean>((resolve) => {
      conflictResolve.current = resolve
      const done = (patch: Partial<T>) => { conflictResolve.current = null; setPrompt(null); void commit(patch).then(resolve) }
      setPrompt({ kind: 'conflict', labels: named(kind, base, m.conflicting).map(label), keep: () => done({ ...m.patch, ...m.conflicting }), theirs: () => done(m.patch) })
    })
  }, [record.id, kind, label])

  const throwAway = () => {
    clearAll()
    for (const s of sidesRef.current) if (s.dirty) s.discard()
  }
  const discard = useCallback(() => {
    dropped.current = { draft: draftRef.current, base: baseRef.current, sides: sidesRef.current.flatMap((s) => (s.dirty && s.keep ? [s.keep()] : [])) }
    throwAway()
    setDiscarded(true)
  }, [])
  const undoDiscard = useCallback(() => {
    const d = dropped.current
    dropped.current = null
    setDiscarded(false)
    if (!d) return
    draftRef.current = d.draft
    baseRef.current = d.base
    setDraft(d.draft)
    for (const back of d.sides) back()
  }, [])

  const rows: ChangeRow[] = [
    ...changes.map((x, i) => ({
      id: x.id, parts: x.parts, image: x.image, label: label(x),
      revert: () => {
        const row = changes[i]
        if (!row || savingRef.current) return
        draftRef.current = revertChange(baseRef.current ?? recordRef.current, draftRef.current, row) as Partial<T>
        if (!Object.keys(draftRef.current).length) baseRef.current = null
        setDraft(draftRef.current)
      },
    })),
    ...sides.filter((s) => s.dirty).map((s) => ({ id: `side:${s.label}`, parts: [], label: s.label, revert: s.discard })),
  ]

  const closePrompt = () => {
    if (promptRef.current?.kind === 'conflict') { conflictResolve.current?.(false); conflictResolve.current = null }
    setPrompt(null)
  }

  const saveThen = async (then: () => void) => {
    const ok = await saveNow()
    if (!ok) return
    setPrompt(null)
    then()
  }
  const discardThen = (then: () => void) => {
    throwAway()
    setPrompt(null)
    then()
  }

  /** Runs `run` on the saved card: straight away when nothing is unsaved, else after the user decides. */
  const withSavedCard = (label: string, run: () => void) => {
    if (!dirtyNow()) { run(); return }
    setPrompt({ kind: 'action', label, run })
  }

  /** Asks before `go`; for a way out the store does not see (the persona page's own back). */
  const leave = useCallback((go: () => void) => setPrompt({ kind: 'leave', go }), [])

  // leaving the card (another section or card, a chat, the drawer closing) asks first
  useEffect(() => setLeaveGuard({ dirty: dirtyNow, moves: kind.moves, ask: leave }), [dirtyNow, kind, leave])
  useEffect(() => {
    noteUnsaved(kind.window, dirty)
    return () => noteUnsaved(kind.window, false)
  }, [dirty, kind])

  // a page reload or a closed tab: the browser's own question
  useEffect(() => {
    if (!dirty) return
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [dirty])

  return { c, cRef, up, access, dirty, dirtyNow, count: rows.length, labels, rows, panels, saving, savedFlash, saveNow, discard, discarded, undoDiscard, forgetDiscard, leave, prompt, closePrompt, saveThen, discardThen, withSavedCard }
}
export type RecordDraft = ReturnType<typeof useRecordDraft>
