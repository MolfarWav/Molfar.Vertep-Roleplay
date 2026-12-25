// The "Soul" tab of the character editor. It keeps a working copy of the card's
// souls; "Save soul" writes the selected one (and locks its traits and spectra),
// a proposal from the plugin or from Molfar is overlaid onto the copy for review. Contract:
// docs/SOUL.md. The tab stays mounted while the editor shows other tabs, so an
// unsaved copy survives a tab switch.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CircleNotch, DotsThree, PencilSimple, Plus, Trash } from '@phosphor-icons/react'
import { toast } from 'sonner'
import { PlaceHelp } from '@/components/guide/place-help'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useConfirm } from '@/components/ui/confirm'
import { useT } from '@/hooks/use-t'
import { ApiError, j } from '@/lib/engine'
import { useApp } from '@/lib/store'
import { setOwnPortraits, useOwnPortraits, usePortraitMap } from '@/lib/portraits'
import { PortraitDialog } from '@/components/library/portrait-dialog'
import {
  MAX_ALIASES, cardTypeOf, clampSoul, cleanNames, finalizeSoul, isCardType, isNarratorSelf, minorOf, overlaySoul, refreshOverlays,
  soulsOf, stableJson, validSoulName, withCardType, withMinor, withSouls,
  type Soul, type SoulClass, type SoulDraft, type SoulMap,
} from '@/lib/soul'
import type { Character } from '@/lib/types'
import { cn } from '@/lib/utils'
import { AvatarImg } from './dash-common'
import { SoulForm, type VocabEvent } from './soul-form'
import { SoulGuests } from './soul-guests'
import { SoulModelPicker } from './soul-model-picker'
import type { CardTasksState } from '@/components/character/use-card-tasks'
import type { SideDraft } from '@/components/character/use-card-draft'
import { mk, type Effect } from './effect-text'
import type { LayoutMode } from '@/components/ui/layout-grid'

const CLASS_COLORS: Record<SoulClass, string> = {
  romantic: '#d4577f', ally: '#5fae86', neutral: '#8b8478', hostile: '#c9545a',
}
const POLL_MS = 5000

const has = (o: object, k: string) => Object.hasOwn(o, k)
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const errMsg = (e: unknown) => String((e as Error)?.message ?? e)

function normalizeDraft(raw: unknown): SoulDraft | null {
  if (!isObj(raw)) return null
  const characters: SoulMap = {}
  if (isObj(raw.characters)) {
    for (const [name, soul] of Object.entries(raw.characters)) {
      if (validSoulName(name) && isObj(soul)) characters[name] = soul as Soul
    }
  }
  return { ...(raw as object), characters, minor: cleanNames(raw.minor) } as SoulDraft
}

/** What the editor's tab trigger shows: unrated = no souls and no live proposal. */
export type SoulStatus = 'unrated' | 'pending' | 'failed' | null
const UNRATED_POLL_MS = 10_000
const UNRATED_POLL_FOR_MS = 5 * 60_000

/** Tells the editor what is unsaved here. The editor keeps that in its state, so this must report only when the
 *  answer changes (the unsaved names, their label): a report on every render loops until React gives up. */
export function useSideReport(editedKey: string, onSide: ((side: SideDraft | null) => void) | undefined, run: { readonly current: Required<Pick<SideDraft, 'save' | 'discard' | 'keep'>> }) {
  const t = useT()
  const label = `${t('soul.tab')} (${editedKey.split('\n').join(', ')})`
  useEffect(() => {
    onSide?.(editedKey ? {
      dirty: true,
      label,
      panel: 'soul',
      save: () => run.current.save(),
      discard: () => run.current.discard(),
      keep: () => run.current.keep(),
    } : null)
  }, [editedKey, onSide, label, run])
  useEffect(() => () => onSide?.(null), [onSide])
}

export function SoulTab({ c, tasks, active, onStatus, onSide, layout }: {
  layout?: LayoutMode; c: Character; tasks: CardTasksState; active: boolean; onStatus?: (status: SoulStatus) => void
  /** the edits no "Save soul" has written yet, for the editor's own Save, Discard and question on leaving */
  onSide?: (side: SideDraft | null) => void
}) {
  const t = useT()
  const updateCharacter = useApp((s) => s.updateCharacter)
  const updateSettings = useApp((s) => s.updateSettings)
  const lorebooks = useApp((s) => s.lorebooks)
  const chats = useApp((s) => s.chats)
  const overChat = useApp((s) => s.view === 'chat')
  const openDashSettings = useApp((s) => s.openDashSettings)
  const [confirm, confirmDialog] = useConfirm()
  // the Library's portraits by name (narrator cards and lorebook characters have no card of their own)
  const portraits = usePortraitMap([c.id, ...(c.members ?? [])])
  const ownPortraits = useOwnPortraits()
  const [portraitFor, setPortraitFor] = useState<string | null>(null)

  const extras = c.cardExtras
  const saved = useMemo(() => soulsOf({ cardExtras: extras }), [extras])
  const minor = useMemo(() => minorOf({ cardExtras: extras }), [extras])
  const savedKey = stableJson(saved)
  const [work, setWork] = useState<SoulMap>(saved)
  const prevSaved = useRef<SoulMap>(saved)
  const edited = useRef(new Set<string>())
  const [unlocked, setUnlocked] = useState<Set<string>>(new Set())
  const [proposedNames, setProposedNames] = useState<string[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  // souls that are not rated yet (a blank "Give a soul", "+ Add", or one just deleted) and the ones whose form was opened by hand
  const [blank, setBlank] = useState<Set<string>>(new Set())
  const [byHand, setByHand] = useState<Set<string>>(new Set())
  const wasBlank = useRef(new Set<string>())
  // name → stableJson of the proposal that was put into the working copy
  const overlaidFrom = useRef<Record<string, string>>({})
  // the card+proposal whose kind guess was already applied
  const kindDone = useRef('')
  const [ratingName, setRatingName] = useState<string | null>(null)
  const [newName, setNewName] = useState('')

  const [draft, setDraft] = useState<SoulDraft | null>(null)
  const [guests, setGuests] = useState<string[]>([])
  const [seen, setSeen] = useState<string[]>([])
  const [events, setEvents] = useState<VocabEvent[] | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const [draftLoaded, setDraftLoaded] = useState(false)
  const [rating, setRating] = useState(false)
  const [effects, setEffects] = useState<Effect[] | null>(null)
  const effectsReq = useRef(0)

  // a soul is unsaved when its working copy differs from the saved one
  const dirtyOf = (name: string) => has(work, name) && !blank.has(name) && stableJson(work[name]) !== stableJson(saved[name])
  const dirtyNames = Object.keys(work).filter(dirtyOf)

  // the card changed under us (an import, an accepted proposal, the same card in
  // another tab): every soul without edits in progress follows it
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs only when the saved souls change; `saved` is read as it is at that moment
  useEffect(() => {
    const before = prevSaved.current
    prevSaved.current = saved
    setWork((w) => {
      const next = { ...w }
      for (const name of new Set([...Object.keys(before), ...Object.keys(saved)])) {
        if (stableJson(w[name]) !== stableJson(before[name])) continue // edits in progress stay
        const now = saved[name]
        if (now) next[name] = now
        else delete next[name]
      }
      return next
    })
  }, [savedKey])

  // only the user's own edits can be lost: a proposal that was opened but not changed stays on the server
  const editedNames = dirtyNames.filter((n) => edited.current.has(n))
  const editedKey = editedNames.join('\n')

  // ── data from the plugin ──
  const loadDraft = useCallback(async () => {
    try {
      const r = await j<{ draft?: unknown }>(`/dashboard/soul-draft?characterId=${encodeURIComponent(c.id)}`)
      setDraft(normalizeDraft(r.draft))
      setUnavailable(false)
      setDraftLoaded(true)
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) setUnavailable(true)
    }
  }, [c.id])

  const loadGuests = useCallback(async () => {
    try {
      const r = await j<{ guests?: unknown[]; seen?: unknown[] }>(`/dashboard/guests?characterId=${encodeURIComponent(c.id)}`)
      const names = (list: unknown[] | undefined) => (Array.isArray(list) ? list : [])
        .map((g) => (typeof g === 'string' ? g : isObj(g) && typeof g.name === 'string' ? g.name : ''))
        .filter((g) => validSoulName(g))
      setGuests(names(r.guests))
      setSeen(names(r.seen))
    } catch { /* the plugin is missing: loadDraft reports it */ }
  }, [c.id])

  useEffect(() => {
    void loadDraft()
    void loadGuests()
    void j<{ events?: VocabEvent[] }>('/dashboard/config')
      .then((r) => setEvents(Array.isArray(r.events)
        ? r.events.filter((e) => e && typeof e.id === 'string').map((e) => ({ id: e.id, family: String(e.family ?? ''), meaning: e.meaning }))
        : null))
      .catch(() => setEvents(null))
  }, [loadDraft, loadGuests])

  // looking at the tab again: the proposal may have arrived meanwhile
  useEffect(() => { if (active) { void loadDraft(); void loadGuests() } }, [active, loadDraft, loadGuests])

  // poll the proposal while a rating runs
  useEffect(() => {
    if (!active || unavailable) return
    if (!rating) return
    const id = setInterval(() => {
      if (document.visibilityState !== 'visible') return
      if (!rating) { clearInterval(id); return }
      void loadDraft()
    }, POLL_MS)
    return () => clearInterval(id)
  }, [active, unavailable, rating, loadDraft])

  // a proposal may arrive from Molfar or from the plugin at any time: look now and then while the tab is open
  useEffect(() => {
    if (!active || unavailable) return
    const id = setInterval(() => { if (document.visibilityState === 'visible') void loadDraft() }, 30_000)
    return () => clearInterval(id)
  }, [active, unavailable, loadDraft])

  const pending = !!draft && !draft.dismissedAt && !draft.error && Object.keys(draft.characters).length > 0
  const failed = !!draft && !draft.dismissedAt && !!draft.error
  const pendingNames = pending && draft ? Object.keys(draft.characters) : []
  const status: SoulStatus = unavailable || !draftLoaded ? null
    : pending ? 'pending'
    : failed ? 'failed'
    : Object.keys(saved).length === 0 ? 'unrated' : null
  useEffect(() => { onStatus?.(status) }, [status, onStatus])

  // an import rates the card in the background: while nothing is rated, look for the proposal
  // now and then, also when the tab is not shown, for a few minutes
  useEffect(() => {
    if (status !== 'unrated') return
    const until = Date.now() + UNRATED_POLL_FOR_MS
    const id = setInterval(() => {
      if (Date.now() > until) { clearInterval(id); return }
      if (document.visibilityState === 'visible') void loadDraft()
    }, UNRATED_POLL_MS)
    return () => clearInterval(id)
  }, [status, loadDraft])

  const workNames = Object.keys(work)
  const chipNames = [...workNames, ...pendingNames.filter((n) => !has(work, n))]
  const selName = selected && has(work, selected) ? selected : workNames[0] ?? null
  const selSoul = selName ? (work[selName] ?? null) : null
  const selKey = selSoul ? stableJson(selSoul) : ''
  const lockedNow = selName !== null && !!selSoul && selSoul.locked === true && !unlocked.has(selName)
  const isEmpty = chipNames.length === 0
  const selDirty = selName !== null && dirtyOf(selName)

  // the proposal file decides what the overlaid names show:
  // a live proposal wins over "no soul"; a newer proposal replaces an older one in the form
  // (unless the user edited it since); a proposal that is gone puts the saved soul back
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when a proposal arrives or a name turns blank
  useEffect(() => {
    const proposals: SoulMap = pending && draft ? draft.characters : {}
    let w = work
    let proposed = proposedNames
    const from = { ...overlaidFrom.current }
    let changed = false
    const hit = Object.keys(proposals).filter((n) => blank.has(n) && has(work, n))
    if (hit.length) {
      w = { ...w }
      for (const n of hit) {
        wasBlank.current.add(n)
        edited.current.delete(n) // a blank name holds no edits
        w[n] = overlaySoul(proposals[n] ?? {}, draft?.by)
        from[n] = stableJson(proposals[n])
      }
      proposed = [...new Set([...proposed, ...hit])]
      changed = true
    }
    const r = refreshOverlays({ work: w, saved, proposals, by: draft?.by, proposedNames: proposed, overlaidFrom: from, edited: edited.current, wasBlank: wasBlank.current })
    overlaidFrom.current = r.overlaidFrom
    if (!changed && !r.changed) return
    for (const n of r.reblank) wasBlank.current.delete(n)
    setWork(r.work)
    setProposedNames(r.proposedNames)
    setBlank((b) => {
      const next = new Set([...b].filter((n) => !hit.includes(n)))
      for (const n of r.reblank) next.add(n)
      return next
    })
  }, [draft, blank])

  // the rating's guess of the card's kind is written at once when the card has none
  useEffect(() => {
    if (!draft || draft.dismissedAt || draft.error || !isCardType(draft.cardType) || cardTypeOf(c)) return
    const key = `${c.id}:${draft.at ?? 0}`
    if (kindDone.current === key) return
    kindDone.current = key
    updateCharacter(c.id, withCardType(c, draft.cardType))
    toast.success(t('kind.setByRating', { kind: t(mk(`kind.${draft.cardType}`)) }))
  }, [draft, c, updateCharacter, t])

  // ── effects of the selected soul ──
  // biome-ignore lint/correctness/useExhaustiveDependencies: the key of the selected soul stands for its content
  useEffect(() => {
    if (!selSoul || unavailable || !active) { if (!selSoul || unavailable) setEffects(null); return }
    const id = ++effectsReq.current
    const h = setTimeout(() => {
      j<{ effects?: Effect[] }>('/dashboard/soul/effects', { method: 'POST', body: JSON.stringify({ soul: clampSoul(selSoul) }) })
        .then((r) => { if (id === effectsReq.current) setEffects(Array.isArray(r.effects) ? r.effects : null) })
        .catch(() => { if (id === effectsReq.current) setEffects(null) })
    }, 300)
    return () => clearTimeout(h)
  }, [selKey, unavailable, active])

  // ── working copy ──
  const patchSoul = (name: string, fn: (s: Soul) => Soul) => {
    edited.current.add(name)
    setBlank((b) => { if (!b.has(name)) return b; const next = new Set(b); next.delete(name); return next })
    setWork((w) => ({ ...w, [name]: fn(w[name] ?? {}) }))
  }

  const addSoul = (raw: string) => {
    const name = raw.trim()
    setAdding(false)
    setNewName('')
    if (!name || !validSoulName(name)) return
    if (!has(work, name)) {
      edited.current.add(name)
      setWork((w) => ({ ...w, [name]: {} }))
      setBlank((b) => new Set(b).add(name))
    }
    setSelected(name)
  }

  /** Lays the live proposals onto the copy. An already overlaid name stays when the user edited it or its proposal is unchanged. */
  const overlay = (w: SoulMap, names = pendingNames): SoulMap => {
    if (!draft) return w
    const next = { ...w }
    for (const name of names) {
      const proposal = draft.characters[name]
      if (!proposal) continue
      const key = stableJson(proposal)
      if (proposedNames.includes(name) && has(w, name) && (edited.current.has(name) || overlaidFrom.current[name] === key)) continue
      next[name] = overlaySoul(proposal, draft.by)
      overlaidFrom.current[name] = key
      edited.current.delete(name) // the form shows the proposal again
    }
    return next
  }

  const review = () => {
    setWork(overlay(work))
    setProposedNames(pendingNames)
    setBlank((b) => new Set([...b].filter((n) => !pendingNames.includes(n))))
    if (!selName && pendingNames[0]) setSelected(pendingNames[0])
  }

  /** The soul as it is written to the card: in range, locked, signed by who set it. */
  const finalize = (name: string, soul: Soul): Soul => finalizeSoul(soul, edited.current.has(name))

  const forget = (names: string[]) => {
    for (const n of names) edited.current.delete(n)
    setUnlocked((u) => { const next = new Set(u); for (const n of names) next.delete(n); return next })
    setProposedNames((p) => p.filter((n) => !names.includes(n)))
    for (const n of names) { wasBlank.current.delete(n); delete overlaidFrom.current[n] }
    setBlank((b) => new Set([...b].filter((n) => !names.includes(n))))
    setByHand((h) => new Set([...h].filter((n) => !names.includes(n))))
  }

  const dropDraft = async (accepted: boolean, name?: string) => {
    const q = `characterId=${encodeURIComponent(c.id)}${accepted ? '&accepted=1' : ''}${name ? `&name=${encodeURIComponent(name)}` : ''}`
    try {
      await j(`/dashboard/soul-draft?${q}`, { method: 'DELETE' })
    } catch (e) { toast.error(errMsg(e)) }
    await Promise.all([loadDraft(), loadGuests()])
  }

  /** Save soul: only the selected character goes into the card; the other edits stay unsaved. */
  const saveOne = async () => {
    if (!selName || !selSoul) return
    const name = selName
    const soul = finalize(name, selSoul)
    updateCharacter(c.id, withSouls(c, { ...saved, [name]: soul }))
    setWork((w) => ({ ...w, [name]: soul }))
    forget([name])
    toast.success(t('soul.saved'))
    if (pendingNames.includes(name)) await dropDraft(true, name)
  }

  // what the editor's Save changes and Discard run, always over the latest edits
  const sideRun = useRef({ save: async () => true, discard: () => {}, keep: () => () => {} })
  sideRun.current = {
    save: () => new Promise<boolean>((resolve) => {
      // the card as it is now: the same Save has just written its other fields
      const card = useApp.getState().characters.find((x) => x.id === c.id) ?? c
      const done = Object.fromEntries(editedNames.map((n) => [n, finalize(n, work[n]!)]))
      updateCharacter(c.id, withSouls(card, { ...soulsOf({ cardExtras: card.cardExtras }), ...done }), (stored) => {
        if (!stored) { resolve(false); return }
        setWork((w) => ({ ...w, ...done }))
        forget(editedNames)
        resolve(true)
        void (async () => { for (const n of editedNames) if (pendingNames.includes(n)) await dropDraft(true, n) })()
      })
    }),
    discard: () => {
      setWork((w) => {
        const next = { ...w }
        for (const n of editedNames) {
          if (saved[n]) next[n] = saved[n]
          else delete next[n]
        }
        return next
      })
      forget(editedNames)
    },
    keep: () => {
      const names = [...editedNames]
      const mine = Object.fromEntries(names.flatMap((n) => (work[n] ? [[n, work[n]]] : [])))
      return () => {
        for (const n of names) edited.current.add(n)
        setWork((w) => ({ ...w, ...mine }))
      }
    },
  }
  useSideReport(editedKey, onSide, sideRun)

  /** Accept all: every proposed soul and the proposal's minor names go into the card. */
  const acceptAll = async () => {
    if (!draft) return
    const merged: SoulMap = { ...saved }
    for (const name of pendingNames) {
      const base = proposedNames.includes(name) && has(work, name)
        ? work[name]!
        : overlaySoul(draft.characters[name] ?? {}, draft.by)
      merged[name] = finalize(name, base)
    }
    const withS = withSouls(c, merged)
    const withM = withMinor({ cardExtras: withS.cardExtras }, [...minor, ...(draft.minor ?? [])])
    // the rating's guess of the card's kind counts only when the card has none
    const kind = !cardTypeOf(c) && isCardType(draft.cardType) ? draft.cardType : null
    updateCharacter(c.id, kind ? withCardType({ cardExtras: withM.cardExtras }, kind) : withM)
    setWork((w) => ({ ...w, ...Object.fromEntries(pendingNames.map((n) => [n, merged[n]!])) }))
    forget(pendingNames)
    toast.success(t('soul.saved'))
    await dropDraft(true)
  }

  const dismiss = async () => {
    setWork((w) => {
      const next = { ...w }
      for (const name of proposedNames) {
        const old = saved[name]
        if (old) next[name] = old
        else if (wasBlank.current.has(name)) next[name] = {}
        else delete next[name]
        edited.current.delete(name)
      }
      return next
    })
    setBlank((b) => new Set([...b, ...proposedNames.filter((n) => !has(saved, n) && wasBlank.current.has(n))]))
    wasBlank.current.clear()
    overlaidFrom.current = {}
    setProposedNames([])
    await dropDraft(false)
  }

  const removeSoul = async () => {
    if (!selName) return
    const name = selName
    if (blank.has(name)) { // nothing was rated: just take the chip away
      forget([name])
      setWork((w) => { const next = { ...w }; delete next[name]; return next })
      setSelected(null)
      return
    }
    const yes = await confirm({
      title: t('soul.deleteTitle', { name }),
      description: t('soul.deleteBody'),
      actionLabel: t('soul.delete'),
    })
    if (!yes) return
    if (has(saved, name)) {
      const { [name]: _gone, ...rest } = saved
      updateCharacter(c.id, withSouls(c, rest))
      toast.success(t('soul.deleted'))
    }
    forget([name])
    // the character stays in the row as "no soul", so it can be rated again
    setWork((w) => ({ ...w, [name]: {} }))
    setBlank((b) => new Set(b).add(name))
    setSelected(name)
  }

  const unlock = async () => {
    if (!selName) return
    const yes = await confirm({ title: t('soul.editTitle'), description: t('soul.editWarn'), actionLabel: t('soul.edit') })
    if (yes) setUnlocked((u) => new Set(u).add(selName))
  }

  // ── rating ──
  // `model`: the editor's unsaved or just-made pick; without one the plugin follows the saved chain
  const rateNow = async (model = tasks.edit.model) => {
    setRating(true)
    try {
      const r = await j<{ ok?: boolean; added?: unknown; error?: string; draft?: { error?: string } }>('/dashboard/soul/rate', { method: 'POST', body: JSON.stringify({ characterId: c.id, ...(model ? { taskModel: model } : {}) }) })
      if (r.ok === false) toast.error(r.error || `${t('soul.ratingFailed')} ${r.draft?.error ?? ''}`.trim())
      else if (Array.isArray(r.added) && r.added.length === 0) toast.info(t('soul.noneNew'))
      await loadDraft()
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) setUnavailable(true)
      else toast.error(errMsg(e))
    } finally {
      setRating(false)
    }
  }

  /** Rate one character: its result is merged into the proposal and shown for review. */
  const rateName = async (name: string) => {
    setRatingName(name)
    try {
      const r = await j<{ ok?: boolean; error?: string }>('/dashboard/soul/rate', { method: 'POST', body: JSON.stringify({ characterId: c.id, names: [name], ...(tasks.edit.model ? { taskModel: tasks.edit.model } : {}) }) })
      if (r.ok === false) { toast.error(r.error || t('soul.ratingFailed')); await loadDraft(); return }
      const fresh = await j<{ draft?: unknown }>(`/dashboard/soul-draft?characterId=${encodeURIComponent(c.id)}`)
      const next = normalizeDraft(fresh.draft)
      setDraft(next)
      const proposal = next && !next.dismissedAt && !next.error ? next.characters[name] : undefined
      if (!proposal) {
        if (has(saved, name)) toast.info(t('soul.sameAsSaved', { name }))
        else toast.error(t('soul.rateEmpty', { name }))
        return
      }
      if (blank.has(name)) wasBlank.current.add(name)
      edited.current.delete(name) // the form shows the new rating
      overlaidFrom.current[name] = stableJson(proposal)
      setWork((w) => ({ ...w, [name]: overlaySoul(proposal, next?.by) }))
      setBlank((b) => { const n2 = new Set(b); n2.delete(name); return n2 })
      setProposedNames((p) => (p.includes(name) ? p : [...p, name]))
      setSelected(name)
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) setUnavailable(true)
      else toast.error(errMsg(e))
    } finally {
      setRatingName(null)
    }
  }

  /** "Rate again" on a saved soul: unsaved edits are only replaced when the user agrees. */
  const rateAgain = async (name: string) => {
    if (dirtyOf(name) && edited.current.has(name)) {
      const yes = await confirm({ title: t('soul.rateAgainTitle'), description: t('soul.rateAgainBody'), actionLabel: t('soul.rateAgain'), destructive: false })
      if (!yes) return
    }
    await rateName(name)
  }

  /** "Choose another model": the pick replaces the model in force where that one is set (the app-wide Card tasks
   *  model, else this card's own), then the rating runs again. The Dashboard's sensor model is never changed (#505). */
  const pickModel = async (ref: string) => {
    try {
      if (tasks.resolved.source === 'app') updateSettings({ cardTasks: { model: ref } })
      else await tasks.saveModel(ref)
    } catch (e) {
      toast.error(errMsg(e))
      return
    }
    await rateNow(ref)
  }

  const modelLine = (
    <p className="min-w-0 break-all font-mono text-caption text-muted-foreground" data-testid="soul-model">
      {t('soul.modelLine', { model: tasks.resolved.model || t('ct.none'), source: t(`ct.src.${tasks.resolved.source}`) })}
    </p>
  )


  const taken = new Set([
    ...Object.keys(work), ...pendingNames, ...minor,
    ...Object.values(work).flatMap((sl) => (Array.isArray(sl.aliases) ? sl.aliases : [])),
  ].map((n) => String(n).toLowerCase()))
  const shownGuests = guests.filter((g) => !taken.has(g.toLowerCase()) && !isNarratorSelf({ cardName: c.name, cardType: cardTypeOf(c) }, g))

  const giveSoul = (name: string) => {
    edited.current.add(name)
    if (!has(work, name)) setBlank((b) => new Set(b).add(name))
    setWork((w) => (has(w, name) ? w : { ...w, [name]: {} }))
    setSelected(name)
  }
  const sameAs = (name: string, target: string) => {
    patchSoul(target, (sl) => ({ ...sl, aliases: cleanNames([...(Array.isArray(sl.aliases) ? sl.aliases : []), name]).slice(0, MAX_ALIASES) }))
    setSelected(target)
  }
  const hide = (name: string) => updateCharacter(c.id, withMinor(c, [...minor, name]))
  const unhide = (name: string) => updateCharacter(c.id, withMinor(c, minor.filter((m) => m !== name)))

  // ONE rating button; the state decides what it runs: a saved soul is rated again, else the card's unrated characters
  const again = !!selName && has(saved, selName) && !blank.has(selName)
  const rateBusy = again ? ratingName === selName : rating
  const rateButtons = (
    <>
      <Button
        data-guide="soul.rate"
        variant="outline"
        size="sm"
        className="rounded-none"
        disabled={rating || ratingName !== null || unavailable}
        onClick={() => void (again && selName ? rateAgain(selName) : rateNow())}
      >
        {rateBusy && <CircleNotch className="animate-spin" aria-hidden="true" />}
        {rateBusy ? t('soul.rating') : t(again ? 'soul.rateAgain' : 'soul.rateNow')}
      </Button>
    </>
  )

  const addControl = adding ? (
    <Input
      autoFocus
      value={newName}
      maxLength={60}
      placeholder={t('soul.addName')}
      aria-label={t('soul.addName')}
      className="h-7 w-40 rounded-none text-xs md:text-xs"
      onChange={(e) => setNewName(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') addSoul(newName)
        else if (e.key === 'Escape') { setAdding(false); setNewName('') }
      }}
      onBlur={() => addSoul(newName)}
    />
  ) : null

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {unavailable && <p className="text-xs text-muted-foreground">{t('soul.pluginMissing')}</p>}
      {/* the switch is for all cards, so it lives in the Dashboard's settings; those open only over a chat */}
      {!unavailable && (
        <p className="flex flex-wrap items-center gap-x-2 text-caption text-muted-foreground">
          {t('soul.noticeElsewhere')}
          {overChat && <Button variant="link" size="sm" className="h-auto p-0 max-md:min-h-10" onClick={() => openDashSettings('how')}>{t('soul.noticeOpen')}</Button>}
        </p>
      )}

      {/* banners: a proposal, or its failure; then guests */}
      {pending && draft && (
        <div className="flex flex-col gap-2 border border-amber-500/50 bg-amber-500/10 p-3 text-xs" role="status">
          <div>
            <b>{t(draft.by === 'molfar' ? 'soul.proposalMolfar' : 'soul.proposalAuto')}</b>{' '}
            {t('soul.proposalFor', { names: pendingNames.join(', ') })}
            {draft.note && <p className="mt-1 whitespace-pre-wrap break-words text-foreground/80">{draft.note}</p>}
            <p className="mt-1 text-muted-foreground">{t('soul.proposalUsed')}</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Button variant="outline" size="sm" className="rounded-none" onClick={review} disabled={pendingNames.every((n) => proposedNames.includes(n))}>{t('soul.review')}</Button>
            <Button size="sm" className="rounded-none" onClick={() => void acceptAll()}>{t('soul.acceptAll')}</Button>
            <Button variant="ghost" size="sm" className="rounded-none" onClick={() => void dismiss()}>{t('soul.dismiss')}</Button>
          </div>
        </div>
      )}
      {failed && draft && (
        <div className="flex flex-col gap-2 border border-destructive/50 bg-destructive/10 p-3 text-xs" role="alert">
          <div className="min-w-0 break-words">
            <b>{t('soul.ratingFailed')}</b> {draft.error}
            {draft.model && <p className="mt-1 font-mono text-caption text-muted-foreground">{t('soul.failedModel', { model: draft.model })}</p>}
            <div className="mt-1">{modelLine}</div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Button variant="outline" size="sm" className="rounded-none max-md:h-10" disabled={rating || unavailable} onClick={() => void rateNow()}>
              {rating && <CircleNotch className="animate-spin" aria-hidden="true" />}{t('soul.retry')}
            </Button>
            <SoulModelPicker disabled={rating || unavailable || !tasks.loaded} onPick={(ref) => void pickModel(ref)} />
          </div>
          <p className="text-muted-foreground">{t(tasks.resolved.source === 'app' ? 'soul.pickApp' : 'soul.pickCard')}</p>
        </div>
      )}
      <SoulGuests guests={shownGuests} soulNames={Object.keys(work)} minor={minor} onGive={giveSoul} onSame={sameAs} onHide={hide} onUnhide={unhide} />

      {isEmpty ? (
        <div data-guide="soul.chars" className="flex flex-col items-start gap-2 border border-dashed border-border p-4">
          <p className="max-w-prose text-xs text-muted-foreground">{t('soul.empty')}</p>
          <div className="flex flex-wrap items-center gap-1.5">
            {rateButtons}
            {addControl ?? (
              <Button variant="outline" size="sm" className="rounded-none" onClick={() => setAdding(true)}>
                <Plus aria-hidden="true" />{t('soul.addByHand')}
              </Button>
            )}
          </div>
          {!failed && !unavailable && modelLine}
        </div>
      ) : (
        <div data-guide="soul.chars" className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t('soul.chars')}>
          <PlaceHelp place="soul" className="order-last ml-auto" />
          {chipNames.map((name) => {
            const inWork = has(work, name)
            const inDraft = pendingNames.includes(name)
            const overlaid = proposedNames.includes(name)
            const cls = (inWork ? work[name]?.class : draft?.characters[name]?.class) ?? 'neutral'
            const isUpdate = inDraft && has(saved, name)
            const proposed = overlaid || (inDraft && !inWork)
            const noSoul = inWork && blank.has(name) && !inDraft
            const on = name === selName
            return (
              <button
                key={name}
                type="button"
                aria-pressed={on}
                onClick={() => { if (!inWork || (inDraft && !overlaid)) review(); setSelected(name) }}
                className={cn(
                  'flex items-center gap-1.5 border px-2.5 py-1 text-xs transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
                  on ? 'border-primary bg-primary/15' : 'border-border hover:bg-muted',
                  (proposed || isUpdate || noSoul) && 'border-dashed',
                  noSoul && 'text-muted-foreground',
                )}
              >
                {/* the class colour rings the portrait; no soul yet = a thin ring of the text colour */}
                <span className="flex shrink-0" style={{ boxShadow: `0 0 0 1.5px ${noSoul ? 'currentColor' : (CLASS_COLORS[cls as SoulClass] ?? CLASS_COLORS.neutral)}` }} aria-hidden="true">
                  <AvatarImg name={name} url={portraits.get(name.toLowerCase())} className="size-5 [&_[data-slot=avatar-fallback]]:text-caption" />
                </span>
                <span className="max-w-40 truncate">{name}</span>
                {noSoul && <span className="text-caption">{t('soul.noSoul')}</span>}
                {(proposed || isUpdate) && <span className="text-caption text-amber-600 dark:text-amber-400">{t(isUpdate ? 'soul.update' : 'soul.proposed')}</span>}
                {inWork && dirtyOf(name) && <span className="size-1.5 shrink-0 rounded-full bg-amber-500" title={t('soul.unsavedDot')} role="img" aria-label={t('soul.unsavedDot')} />}
              </button>
            )
          })}
          {addControl ?? (
            <Button variant="ghost" size="sm" className="rounded-none" onClick={() => setAdding(true)}>
              <Plus aria-hidden="true" />{t('soul.add')}
            </Button>
          )}
        </div>
      )}

      {selName && !isEmpty && (
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => setPortraitFor(selName)}
            title={t('lit.portrait.change')}
            aria-label={`${selName}: ${t('lit.portrait.change')}`}
            data-testid="soul-portrait"
            className="group relative shrink-0 rounded-md outline-none hover:ring-2 hover:ring-primary focus-visible:ring-2 focus-visible:ring-ring/60"
          >
            <AvatarImg name={selName} url={portraits.get(selName.toLowerCase())} className="size-16 rounded-md after:rounded-md" />
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-md bg-black/55 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden="true">
              <PencilSimple className="size-5" />
            </span>
          </button>
          <div className="min-w-0">
            <div className="truncate font-heading text-lg leading-tight">{selName}</div>
            <p className="text-xs text-muted-foreground">{t('soul.portraitHint')}</p>
          </div>
        </div>
      )}
      {portraitFor && (
        <PortraitDialog
          name={portraitFor}
          current={portraits.get(portraitFor.toLowerCase())}
          own={!!ownPortraits[portraitFor.toLowerCase()]}
          open
          onOpenChange={(o) => { if (!o) setPortraitFor(null) }}
          onSaved={setOwnPortraits}
        />
      )}

      {/* actions */}
      {!isEmpty && (
        <div className="flex flex-wrap items-center gap-1.5">
          {!isEmpty && rateButtons}
          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            {lockedNow && (
              <Button variant="outline" size="sm" className="rounded-none" onClick={() => void unlock()}>{t('soul.edit')}</Button>
            )}
            {selName && (
              <DropdownMenu>
                <DropdownMenuTrigger render={
                  <Button variant="ghost" size="sm" className="size-8 rounded-none p-0 max-md:size-10" aria-label={t('soul.moreActions')} title={t('soul.moreActions')}>
                    <DotsThree className="size-5" weight="bold" aria-hidden="true" />
                  </Button>
                } />
                <DropdownMenuContent align="end">
                  <DropdownMenuItem variant="destructive" onClick={() => void removeSoul()}>
                    <Trash className="size-4" aria-hidden="true" />{t('soul.delete')}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            {selDirty && <span className="flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400"><span aria-hidden="true">●</span>{t('soul.unsaved')}</span>}
            <Button data-guide="soul.save" size="sm" className="rounded-none" disabled={!selDirty} onClick={() => void saveOne()}>{t('soul.save')}</Button>
          </div>
        </div>
      )}
      {!isEmpty && !failed && !unavailable && modelLine}

      {selSoul && selName && blank.has(selName) && !pendingNames.includes(selName) && !byHand.has(selName) ? (
        <div className="flex flex-col items-start gap-2 border border-dashed border-border p-4" data-testid="soul-not-rated">
          <p className="text-sm font-semibold">{t('soul.notRated')}</p>
          <p className="max-w-prose text-xs text-muted-foreground">{t('soul.notRatedHint')}</p>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button size="sm" className="rounded-none" disabled={ratingName !== null || unavailable} onClick={() => void rateName(selName)}>
              {ratingName === selName && <CircleNotch className="animate-spin" aria-hidden="true" />}
              {ratingName === selName ? t('soul.rating') : t('soul.rateThis')}
            </Button>
            <Button variant="outline" size="sm" className="rounded-none" onClick={() => setByHand((h) => new Set(h).add(selName))}>{t('soul.fillByHand')}</Button>
          </div>
        </div>
      ) : selSoul && selName ? (
        <SoulForm
          layout={layout}
          key={selName}
          soul={selSoul}
          locked={lockedNow}
          events={events}
          effects={effects}
          was={proposedNames.includes(selName) ? (saved[selName] ?? null) : null}
          onChange={(fn) => patchSoul(selName, fn)}
        />
      ) : !isEmpty ? (
        <p className="text-xs text-muted-foreground">{t('soul.noSoulSelected')}</p>
      ) : null}

      {confirmDialog}
    </div>
  )
}
