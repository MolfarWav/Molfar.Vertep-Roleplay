// The message keys of the wardrobe slots and states (Block 2C), shared by the Dashboard and the card editor.

import type { MsgKey } from '@/lib/i18n'
import type { ItemState, SlotKey } from '@/lib/wardrobe'

export const SLOT_MSG: Record<SlotKey, MsgKey> = {
  hair: 'dash.outfit.slot.hair',
  makeup: 'dash.outfit.slot.makeup',
  marks: 'dash.outfit.slot.marks',
  head: 'dash.outfit.slot.head',
  face: 'dash.outfit.slot.face',
  outer: 'dash.outfit.slot.outer',
  top: 'dash.outfit.slot.top',
  bottom: 'dash.outfit.slot.bottom',
  full: 'dash.outfit.slot.full',
  underTop: 'dash.outfit.slot.underTop',
  underBottom: 'dash.outfit.slot.underBottom',
  legwear: 'dash.outfit.slot.legwear',
  feet: 'dash.outfit.slot.feet',
  hands: 'dash.outfit.slot.hands',
  accessories: 'dash.outfit.slot.accessories',
  held: 'dash.outfit.slot.held',
}

export const STATE_MSG: Record<ItemState, MsgKey> = {
  wet: 'dash.outfit.state.wet',
  torn: 'dash.outfit.state.torn',
  open: 'dash.outfit.state.open',
}

/** Body slots (hair, makeup, marks) live in the card editor only; the Dashboard shows what is worn. */
export const DASH_HIDDEN_SLOTS: readonly SlotKey[] = ['hair', 'makeup', 'marks']
