// The running side of the New character wizard (#629): one draft (draft.ts), the calls that fill it and its copy in the
// browser. It lives outside the popup on purpose. Closing the popup neither stops a call that is already paid for nor
// loses its result: the reply lands in the draft, and the next opening shows it.

import { create } from 'zustand'
import { toast } from 'sonner'
import { expandConcept, fetchConcepts, fetchDialogue, fetchLorebook, type CreateFail } from '@/lib/creator/api'
import { buildCharacter, buildLorebook, layerCard } from '@/lib/creator/build'
import {
  DRAFT_KEY, answeredQuestions, avoidFor, cardFrom, cardMark, draftToText, editWritten, ideaFrom, newDraft, pickedConcept,
  readDraftText, wasPaid, withConcepts, withWritten, worthKeeping, type CreatorDraft,
} from '@/lib/creator/draft'
import { loadCreatorModels, saveCreatorModels, type CreatorModels } from '@/lib/creator/models'
import { crIsMinor, type CrExpansion } from '@/lib/creator/packs/character.js'
import { t } from '@/lib/i18n'
import { useApp } from '@/lib/store'
import { uid } from '@/lib/tokens'

/** What runs now: all concepts, one place's concept (its number), or a part of the card. */
export type CreatorBusy = null | 'concepts' | number | 'card' | 'dialogue' | 'lorebook' | 'saving'
export type SavedNext = 'editor' | 'chat'

interface CreatorWizard {
  /** what the popup shows: the ways to start, or the wizard */
  view: 'choose' | 'idea'
  draft: CreatorDraft | null
  busy: CreatorBusy
  problem: { text: string; noModel: boolean } | null
  models: CreatorModels
  show: (view: 'choose' | 'idea') => void
  /** the kept draft, read once; a call that is still running keeps the one in memory */
  load: () => void
  /** a new draft in place of whatever was there */
  fresh: () => void
  drop: () => void
  edit: (fn: (d: CreatorDraft) => CreatorDraft) => void
  setModels: (m: CreatorModels) => void
  stop: () => void
  /** three concepts, or another one in `slot` */
  ask: (slot?: number) => Promise<void>
  write: () => Promise<void>
  writeDialogue: () => Promise<void>
  writeBook: () => Promise<void>
  save: (next: SavedNext, onSaved: () => void) => void
}

export const STORE_DELAY_MS = 800
/** One toast about the draft at a time; opening the popup takes it away, or it would lie over the buttons. */
export const DRAFT_TOAST = 'creator-draft'
let timer: ReturnType<typeof setTimeout> | undefined
let loaded = false
/** The call in flight. A reply or a failure of an older one changes nothing. */
let run: AbortController | null = null

/** Write what is waiting, now: when the popup closes and when the page goes away. */
export function flushCreatorDraft(): void {
  if (timer === undefined) return
  clearTimeout(timer)
  timer = undefined
  const d = useCreator.getState().draft
  try {
    if (worthKeeping(d)) localStorage.setItem(DRAFT_KEY, draftToText(d))
    else localStorage.removeItem(DRAFT_KEY)
  } catch { /* no storage: the draft lives as long as the page */ }
}
function keep(now = false): void {
  if (timer !== undefined) clearTimeout(timer)
  timer = setTimeout(flushCreatorDraft, STORE_DELAY_MS)
  if (now) flushCreatorDraft()
}
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  window.addEventListener('pagehide', flushCreatorDraft)
  window.addEventListener('beforeunload', flushCreatorDraft)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushCreatorDraft() })
}

const blank = () => newDraft({ char: uid('char'), book: uid('book') }, Date.now())
const popupOpen = () => useApp.getState().newCharacterOpen

/** Straight to the wizard with the draft in it: the way back a toast offers. */
export function openCreator(): void {
  useCreator.getState().show('idea')
  useApp.setState({ newCharacterOpen: true })
}

export const useCreator = create<CreatorWizard>((set, get) => {
  const change = (fn: (d: CreatorDraft) => CreatorDraft, now = false) => {
    const d = get().draft
    if (!d) return
    const next = fn(d)
    if (next === d) return
    set({ draft: { ...next, at: Date.now() } })
    keep(now)
  }
  const fail = (r: CreateFail, key: 'characters.create.failed' | 'characters.create.dialogueFailed') => {
    const noModel = r.code === 'no-model'
    const text = noModel ? t('characters.create.noModel') : t(key, undefined, { error: r.error })
    set({ problem: { text, noModel } })
    // nobody looks at the popup: say it where the user is
    if (!popupOpen()) toast.error(text, { id: DRAFT_TOAST })
  }
  /** One bounded call. The calls counter moves when a model was really asked. */
  const call = async <T extends { ok: true }>(busy: CreatorBusy, ask: (signal: AbortSignal) => Promise<T | CreateFail>): Promise<T | null> => {
    run?.abort()
    const mine = new AbortController()
    run = mine
    set({ busy, problem: null })
    try {
      const r = await ask(mine.signal)
      if (run !== mine) return null
      if (r.ok || r.code !== 'no-model') change((d) => ({ ...d, calls: d.calls + 1 }))
      if (!r.ok) { fail(r, busy === 'dialogue' ? 'characters.create.dialogueFailed' : 'characters.create.failed'); return null }
      return r
    } catch {
      return null // stopped
    } finally {
      if (run === mine) { run = null; set({ busy: null }) }
    }
  }
  /** The result of a call that ended behind a closed popup is announced, with a way back to it. */
  const ready = (text: string) => {
    if (!popupOpen()) toast.success(text, { id: DRAFT_TOAST, duration: 12_000, action: { label: t('characters.create.continue'), onClick: openCreator } })
  }

  return {
    view: 'choose', draft: null, busy: null, problem: null, models: loadCreatorModels(),
    show: (view) => set({ view, problem: null }),
    load: () => {
      if (loaded) return
      loaded = true
      let raw: string | null = null
      try { raw = localStorage.getItem(DRAFT_KEY) } catch { /* no storage */ }
      const kept = readDraftText(raw)
      if (kept && !get().draft) set({ draft: kept })
    },
    fresh: () => { get().stop(); loaded = true; set({ draft: blank(), problem: null }); keep(true) },
    drop: () => { get().stop(); set({ draft: null, problem: null }); keep(true) },
    edit: (fn) => change(fn),
    setModels: (models) => { set({ models }); saveCreatorModels(models) },
    stop: () => { run?.abort(); run = null; set((s) => (s.busy === 'saving' ? s : { busy: null })) },

    ask: async (slot) => {
      const d = get().draft
      if (!d?.idea.trim()) return
      const from = ideaFrom(d)
      const avoid = avoidFor(d, slot)
      const r = await call(slot === undefined ? 'concepts' : slot, (signal) => fetchConcepts({
        idea: d.idea.trim(), ...(d.wish.trim() ? { wish: d.wish.trim() } : {}), pins: d.pins, ...(avoid.length ? { avoid } : {}),
        ...(slot === undefined ? {} : { count: 1 as const }), ...(d.lang.trim() ? { lang: d.lang.trim() } : {}),
      }, get().models.ideas, signal))
      if (!r) return
      // one new concept does not make the other two follow the new words
      change((x) => ({ ...withConcepts(x, r.concepts, slot === undefined ? r.questions : null, slot), step: x.step === d.step ? 'concepts' : x.step, ...(slot === undefined ? { askedFrom: from } : {}) }), true)
      ready(t('characters.create.conceptsReady'))
    },

    write: async () => {
      const d = get().draft
      const concept = d && pickedConcept(d)
      if (!d || !concept) return
      const from = cardFrom(d)
      const r = await call('card', (signal) => expandConcept({
        concept, idea: d.idea.trim(), answers: answeredQuestions(d), pins: d.pins, depth: d.depth, ...(d.lang.trim() ? { lang: d.lang.trim() } : {}),
        ...(d.wish.trim() ? { wish: d.wish.trim() } : {}), adult: d.adult && !crIsMinor(concept.ageBand, ''),
      }, get().models.writing, signal))
      if (!r) return
      change((x) => ({ ...withWritten(x, r.card, from), step: x.step === d.step ? 'card' : x.step }), true)
      if (d.depth !== 'quick') await get().writeDialogue()
      ready(t('characters.create.cardReady', undefined, { name: r.card.name }))
    },

    writeDialogue: async () => {
      const card = get().draft?.written?.card
      if (!card) return
      const mark = cardMark(card)
      const r = await call('dialogue', (signal) => fetchDialogue(layerCard(card), get().models.writing, signal))
      if (r) change((d) => editWritten(d, { dialogue: r.mes_example, dialogueFrom: mark }), true)
    },

    writeBook: async () => {
      const card: CrExpansion | undefined = get().draft?.written?.card
      if (!card) return
      const r = await call('lorebook', (signal) => fetchLorebook(layerCard(card), card.lore.reason, get().models.writing, signal))
      if (r) change((d) => editWritten(d, { book: r.lorebook }), true)
    },

    save: (next, onSaved) => {
      const d = get().draft
      const w = d?.written
      if (!d || !w || get().busy !== null) return
      set({ busy: 'saving', problem: null })
      const app = useApp.getState()
      const book = w.book?.entries.length ? w.book : null
      const entries = [...d.ids.entries]
      while (entries.length < (book?.entries.length ?? 0)) entries.push(uid('we'))
      change((x) => ({ ...x, ids: { ...x.ids, entries } }), true)
      const card = { ...w.card, name: w.card.name.trim() || t('characters.create.unnamed') }
      const char = buildCharacter(d.ids.char, Date.now(), card, { exampleDialogue: w.dialogue, bookId: book ? d.ids.book : null })
      const saveCard = () => app.saveNewCharacter(char, (ok) => {
        set({ busy: null })
        if (!ok) return // the draft stays, with the same ids: another try writes the same card
        get().drop()
        onSaved()
        toast.success(t('characters.create.saved', undefined, { name: char.name }))
        const now = useApp.getState()
        if (next === 'chat') void now.startChatAndOpen(char.id)
        else now.openCharacterOnTab(char.id, 'core')
      })
      if (book) app.saveNewLorebook(buildLorebook(d.ids.book, book.name || card.name, book.entries, d.ids.char, (i) => entries[i]!), (ok) => { if (ok) saveCard(); else set({ busy: null }) })
      else saveCard()
    },
  }
})

/** The popup was closed: the draft is written now, and a user who had something in it hears that it is kept. */
export function creatorClosed(): void {
  const { draft, busy } = useCreator.getState()
  flushCreatorDraft()
  if (!worthKeeping(draft)) return
  const back = { label: t('characters.create.continue'), onClick: openCreator }
  const running = busy !== null && busy !== 'saving'
  if (running || wasPaid(draft)) toast(running ? t('characters.create.keptRunning') : t('characters.create.kept'), { id: DRAFT_TOAST, action: back })
}
