/**
 * The model a reply will use. `picked` is the store's `modelFor(chat)` (the chat's own, else the chosen default); with
 * neither, the engine takes the first model the pickers offer, which is the first of `models`. null = nothing can answer.
 */
export function replyRef(picked: string | null, models: { ref: string }[]): string | null {
  return picked || models[0]?.ref || null
}
