/** Card v3 `nickname` on the client: what the chat calls a character and what {{char}} reads. The engine does the
 *  same for the prompt and the saved messages (plugins/engine `withNickname`). */

type Named = { name: string; nickname?: string }

/** The card's nickname, trimmed; '' when it has none. */
export const nicknameOf = (c: Named | null | undefined): string => c?.nickname?.trim() ?? ''

/** The name the chat shows for a card: its nickname, unless the user keeps nicknames to {{char}} only
 *  (Settings, Chat Behavior). No nickname: the card name. */
export const chatNameOf = (c: Named, macroOnly?: boolean): string => (!macroOnly && nicknameOf(c)) || c.name

/** What {{char}} reads for a card: its nickname, else its name. */
export const macroNameOf = (c: Named): string => nicknameOf(c) || c.name
