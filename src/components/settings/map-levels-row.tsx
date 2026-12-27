// Settings > Chat behaviour, under "Map of places": a chat can hold several maps, and the list of them lives in the map's own gear menu, where
// it was not found (#521). This row says where it is and opens it for the open chat.
import { useEffect, useState } from 'react'
import { Stack } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { useT } from '@/hooks/use-t'
import { askMapLevels } from '@/lib/place-map-open'
import { useApp } from '@/lib/store'
import { loadWorld, useWorldLive } from '@/lib/world'

export function MapLevelsRow() {
  const t = useT()
  const chat = useApp((s) => s.chats.find((c) => c.id === s.activeChatId) ?? null)
  const on = useApp((s) => s.settings.showPlaceMap !== false)
  const places = useWorldLive((s) => (chat ? s.views[chat.id]?.kinds.place : undefined))
  // the chat whose World was asked for and has none: no map either
  const [empty, setEmpty] = useState<string | null>(null)
  const id = chat?.id
  useEffect(() => {
    if (!id) return
    let live = true
    void loadWorld(id).then((v) => { if (live) setEmpty(v ? null : id) }).catch(() => {})
    return () => { live = false }
  }, [id])
  const why = !on ? t('stg.placeMapLevels.off') : !chat ? t('stg.placeMapLevels.noChat') : places === 0 || empty === id ? t('stg.placeMapLevels.noPlaces', { name: chat.title }) : null
  const open = () => {
    if (!chat) return
    const app = useApp.getState()
    askMapLevels(chat.id)
    if (app.view === 'chat') app.closeDrawer()
    else app.openChat(chat.id)
  }
  return (
    <>
      <span className="flex min-w-0 flex-col">
        {t('stg.placeMapLevels')}
        <span className="text-caption text-muted-foreground">{t('stg.placeMapLevels.hint')}</span>
        {why && <span className="text-caption text-muted-foreground">{why}</span>}
      </span>
      <Button variant="outline" size="sm" className="max-md:h-10" disabled={!!why} onClick={open} data-testid="settings-map-levels">
        <Stack className="size-4" aria-hidden="true" />{t('stg.placeMapLevels.open')}
      </Button>
    </>
  )
}
