// The editor's side of the card operations (Molfar.Vertep#623): the same reads and edits the `cards`
// plugin makes on disk (lib/card-ops.ts), here on one editor working copy. A change is previewed,
// staged into the draft, and saved by the editor's own Save; nothing is written from here.

import { effectivePatch, mergeDraft, type CardPatch } from '@/lib/card-draft'
import { applyPlan, cardOutline, planCard, readCardFields, revisionOf, type CardPlan, type Json } from '@/lib/card-ops'
import { cardToCharacter, characterToCard } from '@/lib/engine'
import type { Character } from '@/lib/types'
import { t } from '@/lib/i18n'

export interface DraftAccess {
  /** The working copy: saved card plus unsaved edits. */
  read: () => Character
  canEdit: () => boolean
  stage: (patch: CardPatch) => void
}

export interface CardPreview {
  readonly revision: string
  readonly diff: CardPlan['diff']
  readonly derived: string[]
}

export type StageResult = { status: 'applied' | 'conflict' | 'unavailable' | 'consumed' }

export function cardOperations(draft: DraftAccess) {
  const pending = new WeakMap<CardPreview, { patch: CardPatch; inverse: CardPatch }>()
  const undo = new WeakMap<CardPreview, { patch: CardPatch; inverse: CardPatch }>()

  function current() {
    const card = draft.read()
    if (card.stub || card.isGroup) throw new Error(t('ci.loadFirst'))
    const stored = JSON.parse(JSON.stringify(characterToCard(card))) as Json
    return { card, stored, revision: revisionOf(JSON.stringify(stored)) }
  }

  return {
    outline() {
      const { stored, revision } = current()
      return { revision, ...cardOutline(stored) }
    },

    readFields(refs: unknown) {
      const { stored, revision } = current()
      return { revision, fields: readCardFields(stored, refs) }
    },

    /** `base` is the revision the caller read; a draft that moved on since is a conflict. */
    preview(base: string, changes: unknown): { status: 'ready'; preview: CardPreview } | { status: 'conflict' | 'unavailable' } {
      if (!draft.canEdit()) return { status: 'unavailable' }
      const { card, stored, revision } = current()
      if (base !== revision) return { status: 'conflict' }
      const plan = planCard(stored, changes)
      const before = cardToCharacter(stored as never, card.id)
      const after = cardToCharacter(applyPlan(stored, plan).card as never, card.id)
      const changed = Object.fromEntries(Object.keys(after).filter((k) => JSON.stringify(after[k as keyof Character]) !== JSON.stringify(before[k as keyof Character])).map((k) => [k, after[k as keyof Character]])) as CardPatch
      const patch = effectivePatch(card, changed)
      const inverse = Object.fromEntries(Object.keys(patch).map((k) => [k, card[k as keyof Character]])) as CardPatch
      const preview: CardPreview = Object.freeze({ revision, diff: plan.diff, derived: plan.derived })
      pending.set(preview, { patch, inverse })
      return { status: 'ready', preview }
    },

    apply(preview: CardPreview): StageResult {
      const held = pending.get(preview)
      if (!held) return { status: 'consumed' }
      if (!draft.canEdit()) return { status: 'unavailable' }
      pending.delete(preview)
      if (current().revision !== preview.revision) return { status: 'conflict' }
      draft.stage(held.patch)
      undo.set(preview, held)
      return { status: 'applied' }
    },

    reject: (preview: CardPreview): boolean => pending.delete(preview),

    /** Puts the fields back, unless one of them was edited since. */
    revert(preview: CardPreview): StageResult {
      const held = undo.get(preview)
      if (!held) return { status: 'consumed' }
      if (!draft.canEdit()) return { status: 'unavailable' }
      const reverted = mergeDraft(held.patch as Character, draft.read(), held.inverse)
      if (Object.keys(reverted.conflicting).length) return { status: 'conflict' }
      draft.stage(reverted.patch)
      undo.delete(preview)
      return { status: 'applied' }
    },
  }
}
