// The curtain (#448, T3, variant A): the "Set up" button in the chat header (and a tile in the phone menu) opens the existing
// Backstage section drawers at the object this chat uses: the card, the preset, the lorebooks and the Dashboard's
// settings. The chat stays under the drawer, so closing it returns to the same message.
// The targets come from `backstageTargets` (src/lib/backstage-targets.ts), a pure function a test can read.

import { BookOpenText, Faders, MaskHappy, SlidersHorizontal, User } from '@phosphor-icons/react'
import { MenuTile } from './menu-tile'
import type { Icon as PhosphorIcon } from '@phosphor-icons/react'
import { useT } from '@/hooks/use-t'
import { useApp } from '@/lib/store'
import { useDashMaybe } from '@/components/dashboard/dash-context'
import { backstageTargets, type BackstageKey, type TargetInput } from '@/lib/backstage-targets'

const ICON: Record<BackstageKey, PhosphorIcon> = { card: User, preset: SlidersHorizontal, book: BookOpenText, dash: Faders }

export interface BackstageRow {
  id: string
  icon: PhosphorIcon
  label: string
  onSelect: () => void
}

/** The curtain's rows for this chat: label and action per target. */
export function useBackstageRows(
  character: TargetInput['character'],
  preset: TargetInput['preset'],
): BackstageRow[] {
  const t = useT()
  const lorebooks = useApp((s) => s.lorebooks)
  const openCard = useApp((s) => s.openCard)
  const focusPreset = useApp((s) => s.focusPreset)
  const focusLorebook = useApp((s) => s.focusLorebook)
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
      case 'dash': return { ...base, label: t('dash.set.title'), onSelect: () => openDashSettings() }
    }
  })
}

interface MenuProps {
  character: TargetInput['character']
  preset: TargetInput['preset']
}

/** The same targets in the phone menu: one tile that opens them; `closeMenu` shuts the menu before the drawer opens. */
export function BackstagePhoneBlock({ closeMenu, ...p }: MenuProps & { closeMenu: () => void }) {
  const t = useT()
  const rows = useBackstageRows(p.character, p.preset)
  const actions = rows.map((r) => ({ key: r.id, label: r.label, icon: <r.icon />, onSelect: () => { closeMenu(); r.onSelect() } }))
  return (
    <MenuTile testId="backstage-phone" guide={'chat.backstage'} tone="sky" icon={<MaskHappy />} title={t('chat.header.setup')}
      sections={[{ groups: [{ id: 'editors', title: t('chat.header.setup'), tone: 'sky', actions }] }]} />
  )
}
