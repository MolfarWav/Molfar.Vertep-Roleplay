// Files dropped or picked with their folders. A plain drop gives a folder as one unreadable "file"; its entries are
// walked here, and each file's path inside the drop is remembered, because a File does not carry it.

const paths = new WeakMap<File, string>()

/** Most files read from one drop: a stray drop of a whole disk must end. */
const MAX_FILES = 2000

/** The file's path inside the dropped or picked folder ("formal/full/smile.png"), or its name. */
export const droppedPath = (f: File): string => paths.get(f) || f.webkitRelativePath || f.name

/** Every file of a drop, folders opened. Call it inside the drop event: the items are gone after it. */
export async function filesOfDrop(data: DataTransfer): Promise<File[]> {
  const entries = Array.from(data.items).map((i) => (i.kind === 'file' ? i.webkitGetAsEntry?.() ?? null : null))
  if (!entries.some((e) => e?.isDirectory)) return Array.from(data.files)
  const out: File[] = []
  const walk = async (e: FileSystemEntry): Promise<void> => {
    if (out.length >= MAX_FILES) return
    if (e.isFile) {
      const f = await new Promise<File>((ok, bad) => (e as FileSystemFileEntry).file(ok, bad))
      paths.set(f, e.fullPath.replace(/^\//, ''))
      out.push(f)
      return
    }
    const reader = (e as FileSystemDirectoryEntry).createReader()
    // a reader hands over at most 100 entries at a time, and an empty list at the end
    for (;;) {
      const part = await new Promise<FileSystemEntry[]>((ok, bad) => reader.readEntries(ok, bad))
      if (!part.length) return
      for (const x of part) await walk(x)
    }
  }
  for (const e of entries) if (e) await walk(e)
  return out
}
