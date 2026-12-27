// What the places map writes into the World book (#521): a place taken out of the story with its rooms, the same put back, and the
// story's place the book lacks. The map's own data (positions, roads, labels) stays as it is, so a place that comes back stands
// where it stood. Every write goes through `edit`, the World's own record edit (lib/world.ts), so a test can run it on the plugin.

import type { WorldRecord, WorldRecordOp } from './world'
import { sceneLine } from './place-map'
import { answersTo, buildPlaceTree, placeKey } from './world-places'

export type EditRecord = (op: WorldRecordOp, record: Partial<WorldRecord>) => Promise<WorldRecord[]>

/** The plugin's limit for a record's name. */
export const PLACE_NAME_MAX = 80

/** The place and, when it is a whole place, its rooms: what leaves the story together. Empty when the book has no such place. */
export function placeWithRooms(records: WorldRecord[], id: string): WorldRecord[] {
  const place = records.find((r) => r.id === id && r.kind === 'place' && r.status === 'active')
  if (!place) return []
  const root = buildPlaceTree(records, null).roots.find((r) => r.place.id === id)
  return [place, ...(root?.spots ?? []).map((s) => s.place)]
}

/** Retires the records one by one; when one fails, those already retired are brought back and the error goes on to the caller. */
export async function takeOut(edit: EditRecord, was: readonly WorldRecord[]): Promise<WorldRecord[]> {
  let records: WorldRecord[] = []
  const done: WorldRecord[] = []
  try {
    for (const r of was) {
      records = await edit('retire', { id: r.id })
      done.push(r)
    }
  } catch (e) {
    if (done.length) await putBack(edit, done).catch(() => {})
    throw e
  }
  return records
}

/** The undo: each record is active again with the text it had (retiring cuts it to a short note). `was` = the records before `takeOut`. */
export async function putBack(edit: EditRecord, was: readonly WorldRecord[]): Promise<WorldRecord[]> {
  let records: WorldRecord[] = []
  for (const r of was) {
    records = await edit('restore', { id: r.id })
    if (records.find((x) => x.id === r.id)?.text !== r.text) records = await edit('update', { id: r.id, text: r.text })
  }
  return records
}

/** The place of the book that is out of the story and carries the name of the story's place line: the DM will not write it again, and a new record of that name is refused, so it can only be brought back. */
export const sceneRetired = (records: readonly WorldRecord[], scene: string | null | undefined): WorldRecord | null =>
  records.find((r) => r.kind === 'place' && r.status !== 'active' && answersTo(r, scene)) ?? null

/** The name the short form starts with: the story's place line, as much as a record's name holds. */
export const sceneName = (scene: string | null | undefined): string => sceneLine(scene).slice(0, PLACE_NAME_MAX).trim()

/**
 * The record the short form adds. The World finds the story's place by a name inside the place line, so when the player wrote another
 * name the line itself becomes an alias; without it the map would go on saying that the place is missing.
 */
export function sceneRecord(name: string, text: string, scene: string | null | undefined): Partial<WorldRecord> {
  const own = placeKey(name)
  const line = placeKey(scene)
  // the same rule as findPlace in plugins/world: the whole line, or a name of four letters and more inside it
  const found = own === line || (own.length >= 4 && ` ${line} `.includes(` ${own} `))
  const alias = sceneName(scene)
  return { kind: 'place', name: name.trim().slice(0, PLACE_NAME_MAX), text: text.trim(), aliases: found || !alias ? [] : [alias] }
}
