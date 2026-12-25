import { useRecordDraft, type DraftKind } from '@/components/character/use-record-draft'
import { changedPersonaPanels } from '@/lib/card-draft'
import { changeText } from '@/lib/draft-changes'
import { movesFromPersona } from '@/lib/leave-guard'
import { useApp } from '@/lib/store'
import type { Persona } from '@/lib/types'
import { t as tNow, MsgKey } from '@/lib/i18n'

const BINDING: Record<string, MsgKey> = { default: 'per.bind.default', character: 'per.bind.character', chat: 'per.bind.chat' }

const PERSONA: DraftKind<Persona> = {
  stored: (id) => useApp.getState().personas.find((x) => x.id === id),
  write: async (id, patch) => {
    const app = useApp.getState()
    const ok = await app.savePersona(id, patch)
    // a new name joins the Personas section's tag list, so it has a colour and can become a folder; a discarded one never does
    const known = new Set(app.tags.filter((x) => x.scope === 'persona').map((x) => x.name))
    if (ok) for (const name of patch.tags ?? []) if (!known.has(name)) app.addTag(name, 'persona')
    return ok
  },
  panels: changedPersonaPanels,
  window: 'persona',
  moves: movesFromPersona,
  text: (key, v) => {
    if (key === 'boundCharacterIds' && Array.isArray(v)) {
      const { characters } = useApp.getState()
      return v.map((id) => characters.find((c) => c.id === id)?.name ?? '').filter(Boolean).join(', ')
    }
    if (key === 'binding') { const k = BINDING[String(v)]; return k ? tNow(k) : String(v ?? '') }
    return changeText(key, v)
  },
}

/** The persona page's working copy: the same draft, bar and questions as the card editor (Molfar.Vertep#715, RPB-26). Its
 *  books, gallery and memory are kept at once: they are records of their own, and a drawn picture has cost money. */
export const usePersonaDraft = (persona: Persona) => useRecordDraft(persona, PERSONA)
