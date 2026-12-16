// The calls the Creator's wizard makes to the profile plugin (plugins/profile POST /profile/create/*, pack character@1).
// Each is one bounded model call; nothing is filed. A failure never throws: it is `{ ok: false }` (a cancel still throws).

import { ApiError, j } from '@/lib/engine'
import type { CrConcept, CrExpansion, CrLoreEntry, CrQuestion } from '@/lib/creator/packs/character.js'

export type CreateFail = { ok: false; error: string; code?: 'no-model' | 'model' | 'format' }
export type ConceptsReply = { ok: true; concepts: CrConcept[]; questions: CrQuestion[]; model: string } | CreateFail
export type ExpandReply = { ok: true; card: CrExpansion; model: string } | CreateFail
export type DialogueReply = { ok: true; mes_example: string; model: string } | CreateFail
export type LorebookReply = { ok: true; lorebook: { name: string; entries: CrLoreEntry[] }; model: string } | CreateFail

const message = (e: unknown): string => (e instanceof ApiError || e instanceof Error ? e.message : String(e))
/** The model the wizard picked; '' = the card tasks chain (left out of the body). */
const withModel = (model: string) => (model ? { model } : {})

async function call<T extends { ok: boolean }>(step: string, body: Record<string, unknown>, signal?: AbortSignal): Promise<T | CreateFail> {
  try {
    const r = await j<T | CreateFail | { error?: string }>(`/profile/create/${step}`, { method: 'POST', body: JSON.stringify({ kind: 'character', ...body }), ...(signal ? { signal } : {}) })
    if (r && typeof r === 'object' && 'ok' in r) return r as T | CreateFail
    return { ok: false, error: (r as { error?: string })?.error ?? 'no answer' }
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    return { ok: false, error: message(e) }
  }
}

export interface ConceptsInput { idea: string; wish?: string; pins?: string[]; avoid?: string[]; count?: 1 | 3; lang?: string }
export const fetchConcepts = (input: ConceptsInput, model: string, signal?: AbortSignal) =>
  call<ConceptsReply & { ok: true }>('concepts', { ...input, ...withModel(model) }, signal) as Promise<ConceptsReply>

export interface ExpandInput {
  concept: CrConcept; idea?: string; answers?: { q: string; a: string }[]; pins?: string[]; depth: 'quick' | 'full' | 'deep'; lang?: string; wish?: string; adult?: boolean
}
export const expandConcept = (input: ExpandInput, model: string, signal?: AbortSignal) =>
  call<ExpandReply & { ok: true }>('expand', { ...input, ...withModel(model) }, signal) as Promise<ExpandReply>

/** The card as a layer reads it: the text the expansion made (compiled), so the layer sees what will be saved. */
export interface LayerCard { name: string; description: string; personality: string; scenario: string; first_mes: string }
export const fetchDialogue = (card: LayerCard, model: string, signal?: AbortSignal) =>
  call<DialogueReply & { ok: true }>('dialogue', { card, ...withModel(model) }, signal) as Promise<DialogueReply>
export const fetchLorebook = (card: LayerCard, reason: string, model: string, signal?: AbortSignal) =>
  call<LorebookReply & { ok: true }>('lorebook', { card, ...(reason ? { reason } : {}), ...withModel(model) }, signal) as Promise<LorebookReply>
