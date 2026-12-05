// "Reply" from the letter reader: the letter goes into the chat's message box as a quote the player edits before
// sending (never sent by itself). An existing chat gets it at once through the composer's fill; a new chat does not
// exist yet when the player presses Reply (the new-chat step may ask for a preset first), so the quote waits here,
// keyed by the card, and `startChatWith` hands it to the chat it creates. Its own module: the app store imports it.

/** The letter as a quote: every line behind "> ", then an empty line to write under. */
export function quoteOf(text: string): string {
  const lines = text.trim().split(/\r?\n/).map((l) => (l.trim() ? `> ${l}` : '>'))
  return `${lines.join('\n')}\n\n`
}

/** How long a waiting quote stays good: a new-chat step left open longer than this is a different intent. */
export const QUOTE_TTL_MS = 10 * 60 * 1000

let waiting: { charId: string; text: string; at: number } | null = null

export function holdQuote(charId: string, text: string, now = Date.now()): void {
  waiting = { charId, text, at: now }
}

/** The quote waiting for a new chat with this card, taken once; null when there is none or it went stale. */
export function takeQuote(charId: string, now = Date.now()): string | null {
  const w = waiting
  if (!w || w.charId !== charId) return null
  waiting = null
  return now - w.at <= QUOTE_TTL_MS ? w.text : null
}
