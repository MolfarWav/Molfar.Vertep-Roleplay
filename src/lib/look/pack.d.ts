import type { ChatLook, LookCaps, LookProposal, LookReply, LookScope, LookSizeId, LookTokenId, Validated } from './ops'

export const LK_TASK: string
export const LK_VERSION: 1
export const LK_REQUEST_MAX: number
export const LK_CHANGES_MAX: number
export const LK_NAME_MAX: number
export const LK_SCOPES: LookScope[]
export const LK_OPS: Record<LookScope, string[]>
export const LK_TOKENS: Record<LookTokenId, { label: string; chat?: boolean }>
export const LK_SIZES: Record<LookSizeId, { label: string; min: number; max: number; unit: string }>
export const LK_FONTS: Record<string, string>
export const LK_BASES: Record<string, string>
export const LK_CHAT_BLOCKS: Record<string, string>
export const LK_VIEWS: Record<string, { label: string; blocks: Record<string, string> }>
export const LK_SYSTEM: string
export function lkBlocksOf(scope: LookScope, view: string): Record<string, string>
export function lkCaps(raw: unknown): LookCaps | null
export function lkValidate(raw: unknown, caps: LookCaps | null): Validated
export function lkCleanChatLook(raw: unknown): ChatLook | null
export function lkMessage(request: string, caps: LookCaps): string
export function lkCleanReply(raw: unknown, caps: LookCaps): LookReply | { error: string }
