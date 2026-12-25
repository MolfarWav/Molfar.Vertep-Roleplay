// Names and texts of the app's own plugins in the player's language. A plugin sends English; the text is
// looked up by its English value under the `pt.` keys. A text that is not there (a third-party plugin, a
// tool the player renamed) is shown as it came.
import { DICTIONARIES, t, type MsgKey } from '@/lib/i18n'

const BY_TEXT = new Map<string, MsgKey>(
  (Object.entries(DICTIONARIES.en) as [MsgKey, string][]).filter(([k]) => k.startsWith('pt.')).map(([k, v]) => [v, k]),
)

export function pluginText(text: string): string {
  const key = BY_TEXT.get(text)
  return key ? t(key) : text
}
