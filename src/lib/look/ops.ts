// The changes "Change with Molfar" may make (#630): one versioned list of typed operations. The tables behind the ids
// and the validator are in pack.js, which the Look plugin carries too.
import type { AppSettings } from '@/lib/types'
import type { ThemePreset } from '@/lib/types'

export type LookScope = 'chat' | 'layout' | 'newTheme'
export type LookTokenId = 'mainText' | 'quotes' | 'italics' | 'heading1' | 'heading2' | 'heading3' | 'chatBg' | 'uiBg' | 'userTint' | 'charTint' | 'borders' | 'accent' | 'cta'
export type LookSizeId = 'fontScale' | 'lineSpacing' | 'paragraphSpacing'
export type LookFont = AppSettings['proseFont']
export type LookColors = Partial<Record<LookTokenId, string>>

export type LookChange =
  | { op: 'setColor'; token: LookTokenId; value: string }
  | { op: 'setSize'; size: LookSizeId; value: number }
  | { op: 'setFont'; font: LookFont }
  | { op: 'setBase'; theme: string }
  | { op: 'hide' | 'show' | 'fold' | 'unfold'; block: string }
  | { op: 'order'; blocks: string[] }

export interface LookProposal { version: 1; scope: LookScope; name?: string; changes: LookChange[] }

/** What can be changed in one place, with the values in force ('' or null = not set). */
export interface LookCaps {
  scope: LookScope
  /** the layout's id (`useLayoutMode`), '' outside the layout scope */
  view: string
  colors: Partial<Record<LookTokenId, string>>
  sizes: Partial<Record<LookSizeId, number | null>>
  font: string
  base: string
  blocks: { id: string; hidden: boolean; folded?: boolean }[]
  /** the other places this window can keep a change in */
  others: LookScope[]
}

/** One chat's own look (chat meta `look`). Absent parts follow the app. */
export interface ChatLook {
  v: 1
  colors?: LookColors
  sizes?: Partial<Record<LookSizeId, number>>
  font?: LookFont
  hidden?: string[]
}

export type RejectCode = 'shape' | 'property' | 'version' | 'scope' | 'name' | 'empty' | 'many' | 'op' | 'token' | 'value' | 'range' | 'block'
export type Validated = { ok: true; proposal: LookProposal } | { ok: false; code: RejectCode; at: string }

export type LookReply =
  | { kind: 'proposal'; proposal: LookProposal; /** the part of the request that cannot be done here */ cannot?: string }
  | { kind: 'question'; question: string; choices: string[] }
  | { kind: 'scope'; scope: LookScope }
  | { kind: 'unsupported'; reason: string }

export type ThemeColors = ThemePreset['colors']
