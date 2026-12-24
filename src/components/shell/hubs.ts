// The four groups the sections are kept in (Play, Create, Story & lore, Game setup): the desktop rail shows them as
// buttons that open a window of tiles, the phone's "All sections" sheet as headings over the same tiles. One list, so the
// two never drift apart.
import { GameController, GlobeStand, PlusCircle, SlidersHorizontal } from '@phosphor-icons/react'
import { NEW_WORLD } from '@/lib/world-nav'
import type { WorldTop } from '@/lib/world-nav'
import type { CanvasBoardKey } from '@/lib/canvas-board'
import type { MsgKey } from '@/lib/i18n'
import { useApp } from '@/lib/store'
import { SECTIONS, itemId, prepareItem, type SectionItem } from '@/components/shell/sections'

export const HUBS = [
  { key: 'nav.hub.play', icon: GameController, hue: 'rose', items: ['chats', 'characters', 'personas', 'groups', 'marketplace'] },
  { key: 'nav.hub.create', icon: PlusCircle, hue: 'violet', items: ['new-character', 'new-persona', 'new-world'] },
  { key: 'nav.hub.lore', icon: null, hue: 'emerald', items: ['lorebooks', 'litopys', 'canvas', 'chat-worlds', 'worlds'] },
  { key: 'nav.hub.setup', icon: SlidersHorizontal, hue: 'blue', items: ['dm', 'models', 'presets', 'agents', 'quickreplies', 'extensions', 'settings'] },
] as const

export type Hub = (typeof HUBS)[number]
export type HubItemId = Hub['items'][number]

/** The section a tile stands for (a "New …" tile borrows the section it lands in). */
export function hubItem(id: HubItemId): SectionItem | undefined {
  const key = id === 'new-character' ? 'characters' : id === 'new-persona' ? 'personas' : id === 'new-world' ? 'worlds' : id
  const item = SECTIONS.find((s) => itemId(s) === key)
  // making a world is its own action: not the look of the list it lands in
  return item && id === 'new-world' ? { ...item, icon: GlobeStand, hue: 'teal' } : item
}

export const hubTitleKey = (id: HubItemId, item: SectionItem): MsgKey =>
  id === 'new-character' ? 'characters.createCharacter'
    : id === 'new-persona' ? 'personas.new'
      : id === 'new-world' ? 'world.new.button'
        : id === 'characters' ? 'nav.gallery.characters'
          : id === 'personas' ? 'nav.gallery.personas'
            : item.labelKey

/** What a press on a tile does, the same on the rail and in the phone's sheet. */
export function openHubItem(id: HubItemId, item: SectionItem, canvas: CanvasBoardKey, world: WorldTop): void {
  const app = useApp.getState()
  if (id === 'chats') { app.setView('chats'); return }
  if (id === 'new-character') { useApp.setState({ newCharacterOpen: true }); return }
  if (id === 'new-world') { app.focusWorldWorld(NEW_WORLD); return }
  if (id === 'new-persona') { useApp.setState({ newPersonaOpen: true, newPersonaTag: null }); return }
  if (id === 'characters' || id === 'groups') app.openCharacter(null)
  if (app.drawer === item.key && (!item.worldTop || world === item.worldTop)) { app.closeDrawer(); return }
  prepareItem(item, canvas, world)
  app.navigate(item.key)
}
