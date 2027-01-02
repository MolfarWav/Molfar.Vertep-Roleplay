// The one validator of a proposal, typed. Everything that wants to change the look passes here: the fixed examples, a
// model's answer, a proposal moved to another place. It rejects the whole proposal on the first thing it does not know.
import { lkCleanChatLook, lkValidate } from './pack.js'
import type { ChatLook, LookCaps, Validated } from './ops'

export const validateLook = (raw: unknown, caps: LookCaps | null): Validated => lkValidate(raw, caps)

/** A chat's stored look without its unknown and wrong parts; null = the chat has none. */
export const cleanChatLook = (raw: unknown): ChatLook | null => lkCleanChatLook(raw)
