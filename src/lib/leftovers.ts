// Files under the ids of deleted chats (`chatLeftovers` in plugins/engine/plugin.js: GET and DELETE /leftovers).
export type Leftovers = { files: number; chats: number; bytes: number }

/** Removes them all. One call takes at most 1,000 files, so it asks again until nothing is left or a call removes nothing. */
export async function deleteLeftovers(call: () => Promise<{ removed: number; left: number }>) {
  let removed = 0
  for (;;) {
    const r = await call()
    removed += r.removed
    if (!r.left || !r.removed) return { removed, left: r.left }
  }
}
