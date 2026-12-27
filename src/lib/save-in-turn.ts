/** How many saves are on their way at once: a library of hundreds of cards must not send them all in one burst. */
const LANES = 4

/**
 * Saves the rows a few at a time and stops at the first one that fails (the engine is away: the rest would fail too, each with a toast
 * of its own). Returns the rows that were saved, in their order; `onDone` counts them as they finish.
 */
export async function saveInTurn<T>(rows: readonly T[], save: (row: T) => Promise<boolean>, onDone?: (done: number) => void): Promise<T[]> {
  const saved = new Set<T>()
  let next = 0
  let stopped = false
  const lane = async () => {
    while (!stopped && next < rows.length) {
      const row = rows[next++]
      const ok = await save(row).catch(() => false)
      if (!ok) { stopped = true; return }
      saved.add(row)
      onDone?.(saved.size)
    }
  }
  await Promise.all(Array.from({ length: Math.min(LANES, rows.length) }, lane))
  return rows.filter((r) => saved.has(r))
}
