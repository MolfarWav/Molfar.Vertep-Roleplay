// Pinned facts (#629): what the user fixed before asking for concepts. The model is told to keep them; the app checks
// after each call and warns, rather than trusting the model or overwriting its text.

const words = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3)

/** Is the pin in the text: the whole pin, or every one of its words of three letters or more (any order). */
export function pinKept(pin: string, text: string): boolean {
  const hay = text.toLowerCase()
  if (hay.includes(pin.trim().toLowerCase())) return true
  const ws = words(pin)
  if (!ws.length) return true
  const have = new Set(words(text))
  // a word counts when the text has it or a form that starts with its first four letters (Cyrillic endings change)
  return ws.every((w) => have.has(w) || [...have].some((h) => w.length >= 5 && h.startsWith(w.slice(0, 4))))
}

/** The pins the text does not keep. */
export function missingPins(pins: string[], text: string): string[] {
  return pins.filter((p) => p.trim() && !pinKept(p, text))
}

/** Add a pin: trimmed, capped, no repeats (case ignored), at most `max`. */
export function addPin(pins: string[], pin: string, max = 12, len = 120): string[] {
  const p = pin.trim().slice(0, len)
  if (!p || pins.length >= max || pins.some((x) => x.toLowerCase() === p.toLowerCase())) return pins
  return [...pins, p]
}
