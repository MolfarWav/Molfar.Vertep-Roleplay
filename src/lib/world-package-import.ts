// The world package import (docs/WORLD-PACKAGE.md): one file makes the persona, the cards, the lorebooks, a saved World DM
// world, a group, and opens the World section on the new world with "New chat in this world" ready. Each part is one step
// on the import progress card. A step that fails stops the import: what was made before it stays, the summary names it.
// The reading and the limits are the pure src/lib/world-package.ts.

import { toast } from 'sonner'
import { imageAsDataUrl, isNativeBook, j, nativeBookToEngine, NEW_GROUP_DYNAMICS } from '@/lib/engine'
import { beginImport } from '@/lib/import-progress'
import { t } from '@/lib/i18n'
import { useApp } from '@/lib/store'
import { uid } from '@/lib/tokens'
import { DEFAULT_AVATAR } from '@/lib/utils'
import { refreshSavedWorlds } from '@/components/world/world-library'
import {
  chatTarget,
  compileCardFromProfile,
  groupMemberIds,
  PACKAGE_FORMAT,
  PACKAGE_MAX_BYTES,
  parseWorldPackage,
  personaFields,
  worldBody,
  type WorldPackage,
} from '@/lib/world-package'

export interface PackageImportResult {
  ok: boolean
  /** the step that failed, as the progress card names it */
  failedStep?: string
  error?: string
  personaId: string | null
  characterIds: string[]
  lorebookIds: string[]
  worldId: string | null
  groupId: string | null
}

/** Whether parsed JSON is a world package (any version: the import says why a version is refused). */
export const isWorldPackage = (json: unknown): boolean =>
  !!json && typeof json === 'object' && (json as { format?: unknown }).format === PACKAGE_FORMAT

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** A data URL avatar as the app keeps one (512 px); undefined when it does not decode. */
async function smallAvatar(src: string | undefined): Promise<string | undefined> {
  if (!src) return undefined
  try {
    return await imageAsDataUrl(src, 512)
  } catch {
    return undefined
  }
}

/** Read the file and import it. Errors are shown on the progress card (or a toast for a file that is not a package). */
export async function importWorldPackageFile(file: File): Promise<PackageImportResult | null> {
  if (file.size > PACKAGE_MAX_BYTES) {
    toast.error(t('pkg.tooBig', undefined, { name: file.name }))
    return null
  }
  let json: unknown
  try {
    json = JSON.parse(await file.text())
  } catch {
    toast.error(t('pkg.notJson', undefined, { name: file.name }))
    return null
  }
  return importWorldPackage(json)
}

/** Import a parsed package (the steps of docs/WORLD-PACKAGE.md, "What the importer does"). */
export async function importWorldPackage(json: unknown): Promise<PackageImportResult | null> {
  const read = parseWorldPackage(json)
  if (!read.ok) {
    toast.error(t('pkg.refused'), { description: read.error })
    return null
  }
  return runImport(read.pkg)
}

async function runImport(pkg: WorldPackage): Promise<PackageImportResult> {
  const out: PackageImportResult = { ok: true, personaId: null, characterIds: [], lorebookIds: [], worldId: null, groupId: null }
  const cardIds = new Map<string, string>()
  const bookIds = new Map<string, string>()
  const groupMembers = pkg.group ? pkg.group.members.filter((k) => pkg.cards.some((c) => c.key === k)) : []
  type Step = { label: string; run: (step: (text: string, inner?: number) => void) => Promise<void> }
  const steps: Step[] = []

  if (pkg.persona) {
    const p = pkg.persona
    steps.push({
      label: t('pkg.step.persona', undefined, { name: p.name }),
      run: async () => {
        const id = uid('pers')
        const avatar = await smallAvatar(p.avatar)
        const persona = {
          id, avatar: avatar ?? DEFAULT_AVATAR, lorebookIds: [], folderId: null, binding: 'default', boundCharacterIds: [], autoLock: false,
          createdAt: Date.now(), isDefault: useApp.getState().personas.length === 0, ...personaFields(p),
        }
        await j(`/personas/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(persona) })
        out.personaId = id
      },
    })
  }

  if (pkg.cards.length) {
    steps.push({
      label: t('pkg.step.cards', undefined, { n: pkg.cards.length }),
      run: async (step) => {
        // one card a request: the batch route answers the new ids of the cards it wrote, so a skipped card would shift the keys
        for (const [i, c] of pkg.cards.entries()) {
          step(c.name, i / pkg.cards.length)
          const avatar = await smallAvatar(c.avatar)
          const r = await j<{ characters?: string[]; errors?: string[] }>('/import/batch', {
            method: 'POST',
            body: JSON.stringify({ cards: [{ card: compileCardFromProfile(c.card), ...(avatar ? { avatar } : {}) }] }),
          })
          const id = r.characters?.[0]
          if (!id) throw new Error(`${c.name}: ${r.errors?.[0] ?? 'not imported'}`)
          out.characterIds.push(id)
          if (c.key) cardIds.set(c.key, id)
        }
      },
    })
  }

  if (pkg.lorebooks.length) {
    steps.push({
      label: t('pkg.step.lorebooks', undefined, { n: pkg.lorebooks.length }),
      run: async (step) => {
        for (const [i, b] of pkg.lorebooks.entries()) {
          step(b.name, i / pkg.lorebooks.length)
          const book = { ...b.book, name: b.name }
          let id: string
          if (isNativeBook(book)) {
            id = uid('book')
            await j(`/lorebooks/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(nativeBookToEngine(book, id)) })
          } else {
            // not the app's own shape: the world-info normalizer reads it, as a lorebook file import does
            const r = await j<{ lorebooks?: string[] }>('/import/batch', { method: 'POST', body: JSON.stringify({ worldInfo: [book] }) })
            if (!r.lorebooks?.[0]) throw new Error(`${b.name}: not a recognized lorebook`)
            id = r.lorebooks[0]
          }
          out.lorebookIds.push(id)
          if (b.key) bookIds.set(b.key, id)
        }
      },
    })
  }

  if (pkg.world) {
    const w = pkg.world
    steps.push({
      label: t('pkg.step.world', undefined, { name: w.name }),
      run: async () => {
        const r = await j<{ ok?: boolean; id?: string; error?: string }>('/world/library/package', { method: 'POST', body: JSON.stringify(worldBody(w, bookIds)) })
        if (!r.id) throw new Error(r.error || 'the world was not saved')
        out.worldId = r.id
      },
    })
  }

  if (pkg.group && groupMembers.length) {
    const g = pkg.group
    steps.push({
      label: t('pkg.step.group', undefined, { name: g.name || pkg.world?.name || 'Group' }),
      run: async () => {
        const memberIds = groupMemberIds(g, cardIds)
        if (!memberIds.length) throw new Error('none of its members was imported')
        const id = uid('grp')
        const name = g.name || pkg.world?.name || pkg.source.title || 'Group'
        await j(`/groups/${encodeURIComponent(id)}`, {
          method: 'PUT',
          body: JSON.stringify({ id, name, memberIds, mode: 'natural', mutedIds: [], generationMode: g.generationMode, ...NEW_GROUP_DYNAMICS }),
        })
        out.groupId = id
      },
    })
  } else if (pkg.group) {
    pkg.notes.push("group: none of its members is one of the package's cards; no group made")
  }

  const title = pkg.source.title || pkg.world?.name || t('pkg.untitled')
  const job = beginImport(t('pkg.title', undefined, { title }), steps.length + 1)
  try {
    for (const s of steps) {
      if (job.cancelled()) break
      job.start(s.label, t('imp.step.saving'))
      try {
        await s.run((text, inner) => job.step(text, inner))
        job.finish(true)
      } catch (e) {
        out.ok = false
        out.failedStep = s.label
        out.error = errText(e)
        job.finish(false, out.error)
        break
      }
    }
    job.start(t('pkg.step.open'), t('imp.step.refreshing'))
    await useApp.getState().hydrate()
    void refreshSavedWorlds()
    job.finish(true)
  } finally {
    const made = [out.personaId ? 1 : 0, out.characterIds.length, out.lorebookIds.length, out.worldId ? 1 : 0, out.groupId ? 1 : 0].reduce((a, b) => a + b, 0)
    job.end(
      out.ok
        ? t(job.cancelled() ? 'pkg.cancelled' : 'pkg.done', undefined, { n: made })
        : t('pkg.failed', undefined, { step: out.failedStep ?? '', error: out.error ?? '' }),
    )
  }
  for (const n of pkg.notes.slice(0, 6)) toast.info(n)

  // the new chat: the World section on the new world, with "New chat in this world" ready
  if (out.ok && !job.cancelled() && out.worldId) {
    const { charId, personaId } = chatTarget(pkg, { groupId: out.groupId, cardIds, allCardIds: out.characterIds, personaId: out.personaId })
    useApp.getState().focusWorldWorld(out.worldId, { charId, personaId })
  }
  return out
}
