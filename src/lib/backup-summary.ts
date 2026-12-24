// What a backup zip holds, read before it is restored: only the file list and settings.json are unpacked.
import { strFromU8, unzipSync } from 'fflate'

export interface BackupSummary {
  /** a zip made by this app (its settings and lists replace the current ones on restore) */
  app: boolean
  /** ISO time it was saved */
  date: string | null
  characters: number
  chats: number
}

export function backupSummary(zip: Uint8Array): BackupSummary | null {
  let characters = 0
  let chats = 0
  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(zip, {
      filter: (f) => {
        if (/(^|\/)characters\/[^/]+\.(png|json|charx)$/i.test(f.name)) characters++
        else if (/(^|\/)(group )?chats\/.+\.jsonl$/i.test(f.name)) chats++
        return f.name === 'settings.json'
      },
    })
  } catch {
    return null
  }
  let meta: { app?: unknown; exportedAt?: unknown } = {}
  try { meta = JSON.parse(strFromU8(files['settings.json']!)) as typeof meta } catch { /* another app's zip */ }
  const app = meta.app === 'studio'
  return { app, date: app && typeof meta.exportedAt === 'string' ? meta.exportedAt : null, characters, chats }
}
