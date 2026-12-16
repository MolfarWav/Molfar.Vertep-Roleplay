// The curtain (#448, T3, variant A): one button in the chat header (and a block in the phone menu) that opens the existing
// Backstage section drawers at the object this chat uses: the card, the preset, the lorebooks, the Library and the World
// of this chat, and What fired. The chat stays under the drawer, so closing it returns to the same message.
// The targets come from `backstageTargets` (src/lib/backstage-targets.ts), a pure function a test can read.

import { Brain, BookOpenText, Faders, GlobeHemisphereWest, Lightning, MaskHappy, SlidersHorizontal, User } from '@phosphor-icons/react'
import { MenuTile } from './menu-tile'
import type { Icon as PhosphorIcon } from '@phosphor-icons/react'
import { useT } from '@/hooks/use-t'
import { useApp } from '@/lib/store'
import { useDashMaybe } from '@/components/dashboard/dash-context'
import { backstageTargets, type BackstageKey, type TargetInput } from '@/lib/backstage-targets'

const ICON: Record<BackstageKey, PhosphorIcon> = { card: User, preset: SlidersHorizontal, book: BookOpenText, library: Brain, world: GlobeHemisphereWest, fired: Lightning, dash: Faders }

export interface BackstageRow {
  id: string
  icon: PhosphorIcon
  label: string
  onSelect: () => void
}

/** The curtain's rows for this chat: label and action per target. `onFired` is the chat's own What fired sheet. */
export function useBackstageRows(
  character: TargetInput['character'],
  preset: TargetInput['preset'],
  chatId: string,
  onFired: () => void,
): BackstageRow[] {
  const t = useT()
  const lorebooks = useApp((s) => s.lorebooks)
  const openCard = useApp((s) => s.openCard)
  const focusPreset = useApp((s) => s.focusPreset)
  const focusLorebook = useApp((s) => s.focusLorebook)
  const focusLibraryChat = useApp((s) => s.focusLibraryChat)
  const focusWorldChat = useApp((s) => s.focusWorldChat)
  const openDashSettings = useApp((s) => s.openDashSettings)
  const dashStatus = useDashMaybe()?.status
  const hasDashboard = !!dashStatus && dashStatus !== 'absent' && dashStatus !== 'loading'
  return backstageTargets({ character, preset, lorebooks, hasDashboard }).map((tg): BackstageRow => {
    const name = tg.objectName ?? ''
    const base = { id: tg.id, icon: ICON[tg.key] }
    switch (tg.key) {
      case 'card': return { ...base, label: t('backstage.card', { name }), onSelect: () => openCard(tg.objectId!) }
      case 'preset': return { ...base, label: t('backstage.preset', { name }), onSelect: () => focusPreset(tg.objectId!) }
      case 'book': return { ...base, label: t('backstage.book', { name }), onSelect: () => focusLorebook(tg.objectId!) }
      case 'fired': return { ...base, label: t('backstage.fired'), onSelect: onFired }
      case 'library': return { ...base, label: t('backstage.library'), onSelect: () => focusLibraryChat(chatId) }
      case 'world': return { ...base, label: t('backstage.world'), onSelect: () => focusWorldChat(chatId) }
      case 'dash': return { ...base, label: t('dash.set.title'), onSelect: openDashSettings }
    }
  })
}

interface MenuProps {
  character: TargetInput['character']
  preset: TargetInput['preset']
  chatId: string
  /** The chat's own What fired sheet. */
  onFired: () => void
}

/** The same targets in the phone menu: one tile that opens them; `closeMenu` shuts the menu before the drawer opens. */
export function BackstagePhoneBlock({ closeMenu, ...p }: MenuProps & { closeMenu: () => void }) {
  const t = useT()
  // What fired has its tile above; the card is behind the portrait and the preset behind the Preset button's Edit
  const rows = useBackstageRows(p.character, p.preset, p.chatId, p.onFired).filter((r) => r.id !== 'fired' && !r.id.startsWith('card') && !r.id.startsWith('preset'))
  const actions = rows.map((r) => ({ key: r.id, label: r.label, icon: <r.icon />, onSelect: () => { closeMenu(); r.onSelect() } }))
  return (
    <MenuTile testId="backstage-phone" guide={'chat.backstage'} tone="sky" icon={<MaskHappy />} title={t('chat.header.editors')}
      hint={actions.map((a) => a.label).join(', ')} sections={[{ groups: [{ id: 'editors', title: t('backstage.button'), tone: 'sky', actions }] }]} />
  )
}
