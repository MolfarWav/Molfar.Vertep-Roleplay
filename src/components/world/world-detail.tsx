// A saved world in the Worlds tab: the World builder (Molfar.Vertep#569). The same tabs as a chat's World tab, over the
// world's own file: Overview (the DM settings a chat starts with, the deck, the cast deck), World book, Places, Start
// (the deck, and adding to the world from cards or an interview), Backgrounds, and Details (name, description, delete,
// Memory). No Runs: nothing has been played. No spoiler gate: the world is the player's own to build.

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { BookOpenText, Image, Info, MapPin, Trash, X } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { MemorySection } from '@/components/character/memory-section'
import { useT } from '@/hooks/use-t'
import type { MsgKey } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { deleteSavedWorld, renameSavedWorld, setWorldLorebooks, useWorldLive, type SavedWorld, type WorldRecord } from '@/lib/world'
import { useApp } from '@/lib/store'
import { LevelChip } from './world-common'
import { WorldBackgrounds } from './world-backgrounds'
import { WorldControls } from './world-controls'
import { refreshSavedWorlds, useSavedWorlds } from './world-library'
import { WorldPlaces } from './world-places'
import { WorldRecords } from './world-records'
import { WorldExtend } from './world-start'
import { PHONE_FULL, WorldTask } from './world-task'

export type WorldDetailTab = 'overview' | 'book' | 'places' | 'start' | 'backgrounds' | 'details'
const WIDE = 'sm:max-w-4xl ' + PHONE_FULL

export function WorldDetail({
  world,
  onNewChat,
  onGone,
  onOpenSettings,
}: {
  world: SavedWorld
  onNewChat: (w: SavedWorld) => void
  onGone: () => void
  onOpenSettings?: (focus?: 'build') => void
}) {
  const t = useT()
  const [confirm, confirmDialog] = useConfirm()
  const [name, setName] = useState(world.name)
  const [description, setDescription] = useState(world.description)
  const [busy, setBusy] = useState(false)
  const [extendOpen, setExtendOpen] = useState(false)
  const [tab, setTab] = useState<WorldDetailTab>('overview')
  // a row of Places opens its record in the World book, with the records already read
  const [openRec, setOpenRec] = useState<{ records: WorldRecord[]; editId?: string; add?: 'place' | 'thing' } | undefined>(undefined)
  const toBook = (o: { records: WorldRecord[]; editId?: string; add?: 'place' | 'thing' }) => { setOpenRec(o); setTab('book') }
  // 'overview' is the page itself; every other part is the popup of its tile
  const part = (name: WorldDetailTab) => ({
    open: tab === name,
    onOpenChange: (open: boolean) => { setOpenRec(undefined); setTab(open ? name : 'overview') },
  })
  // the header's counts and level follow what a tab changed (a new deck, a switched level, a draft accepted)
  const sig = useWorldLive((s) => { const v = s.views[world.id]; return v ? `${v.settings.level}|${v.records}|${v.fronts}|${v.deck}` : '' })
  useEffect(() => {
    if (sig && sig !== `${world.level}|${world.records}|${world.fronts}|${world.deck}`) void refreshSavedWorlds()
  }, [sig, world.level, world.records, world.fronts, world.deck])

  useEffect(() => {
    setName(world.name)
    setDescription(world.description)
  }, [world.id, world.name, world.description])

  const changed =
    name.trim() !== world.name.trim() ||
    description.trim() !== world.description.trim()
  const canSave = changed && name.trim() !== ''

  const handleSave = async () => {
    setBusy(true)
    try {
      const updated = await renameSavedWorld(world.id, {
        name: name.trim(),
        description: description.trim(),
      })
      useSavedWorlds.getState().setList(updated)
      toast.success(t('world.lib.saved'))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async () => {
    if (
      !(await confirm({
        title: t('world.lib.deleteTitle', { name: world.name }),
        description: t('world.lib.deleteWarn'),
        actionLabel: t('world.lib.delete'),
        destructive: true,
      }))
    ) {
      return
    }
    setBusy(true)
    try {
      const updated = await deleteSavedWorld(world.id)
      useSavedWorlds.getState().setList(updated)
      onGone()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 className="font-heading text-xl">{world.name}</h2>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setExtendOpen(true)} disabled={busy} className="max-md:h-10">{t('world.action.extend')}</Button>
          <Button
            data-testid="world-new-chat"
            onClick={() => onNewChat(world)}
            disabled={busy}
            className="max-md:h-10"
          >
            {t('world.lib.newChat')}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <span>
          {t('world.lib.stats', {
            r: world.records,
            f: world.fronts,
            d: world.deck,
          })}
        </span>
        <LevelChip level={world.level} />
      </div>

      {world.from && (
        <p className="text-sm text-muted-foreground">
          {t('world.lib.from', { chat: world.from.title })}
        </p>
      )}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="world-lib-parts">
        <WorldTask testid="world-lib-tab-places" title={t('world.tab.places')} summary={t('world.part.places')} icon={MapPin} tone="teal" showTitle className={WIDE} {...part('places')}>
          <WorldPlaces
            key={world.id}
            wref={{ worldId: world.id }}
            gated={false}
            folderId={world.backgroundFolderId}
            onOpenBackgrounds={() => setTab('backgrounds')}
            onOpenRecord={(r, all) => toBook({ records: all, editId: r.id })}
            onAdd={(kind, all) => toBook({ records: all, add: kind })}
          />
        </WorldTask>
        <WorldTask testid="world-lib-tab-book" title={t('world.tab.records')} summary={t('world.lib.stats', { r: world.records, f: world.fronts, d: world.deck })} icon={BookOpenText} tone="emerald" showTitle className={WIDE} {...part('book')}>
          <WorldRecords key={`${world.id}:${openRec?.editId ?? ''}${openRec?.add ?? ''}`} wref={{ worldId: world.id }} gated={false} initial={openRec} />
        </WorldTask>
        <WorldTask testid="world-lib-tab-backgrounds" title={t('world.tab.backgrounds')} summary={t('world.part.backgrounds')} icon={Image} tone="pink" showTitle className={WIDE} {...part('backgrounds')}>
          <WorldBackgrounds key={world.id} wref={{ worldId: world.id }} worldName={world.name} onOpenSettings={onOpenSettings} />
        </WorldTask>
        <WorldTask testid="world-lib-tab-details" title={t('world.lib.tab.details')} summary={t('world.part.details')} icon={Info} tone="slate" showTitle className={PHONE_FULL} {...part('details')}>
          <div className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium">{t('world.lib.name')}</span>
            <Input
              value={name}
              maxLength={80}
              onChange={(e) => setName(e.target.value)}
              className="h-10 md:h-9"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium">{t('world.lib.desc')}</span>
            <Textarea
              value={description}
              maxLength={400}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
            />
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              onClick={() => void handleSave()}
              disabled={!canSave || busy}
              className="max-md:h-10"
            >
              {t('world.lib.save')}
            </Button>
            <Button
              variant="outline"
              className="border-destructive/50 text-destructive hover:bg-destructive/10 hover:text-destructive max-md:h-10"
              onClick={() => void handleDelete()}
              disabled={busy}
            >
              <Trash className="size-4" aria-hidden="true" />
              {t('world.lib.delete')}
            </Button>
          </div>

          <WorldLorebooks world={world} />

          <MemorySection key={world.id} owner={{ kind: 'world', id: world.id, name: world.name }} />
          </div>
        </WorldTask>
      </div>

      <WorldControls key={world.id} chatId={world.id} where="hub" wide onOpenSettings={onOpenSettings} />

      {confirmDialog}
      <Dialog open={extendOpen} onOpenChange={setExtendOpen}>
        <DialogContent className="max-h-[calc(var(--vvh,100dvh)-1rem)] max-w-[calc(100vw-1rem)] overflow-y-auto sm:max-w-3xl">
          <DialogTitle>{t('world.action.extend')}</DialogTitle>
          <WorldExtend key={world.id} worldId={world.id} name={world.name} onOpenSettings={(f) => onOpenSettings?.(f)} onAccepted={() => { setTab('book'); setExtendOpen(false) }} />
        </DialogContent>
      </Dialog>
    </div>
  )
}

/** The lorebooks whose general lore a new chat in this world gets (a lorebook import, 2026-12-05); the player can take one away. */
function WorldLorebooks({ world }: { world: SavedWorld }) {
  const t = useT()
  const books = useApp((s) => s.lorebooks)
  const ids = world.lorebookIds ?? []
  if (!ids.length) return null
  const drop = async (id: string) => {
    try {
      useSavedWorlds.getState().setList(await setWorldLorebooks(world.id, ids.filter((x) => x !== id)))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    }
  }
  return (
    <div className="flex flex-col gap-1.5 text-sm" data-testid="world-lorebooks">
      <span className="font-medium">{t('world.lib.books')}</span>
      <span className="text-xs text-muted-foreground">{t('world.lib.booksHint')}</span>
      <ul className="flex flex-col gap-1.5">
        {ids.map((id) => {
          const book = books.find((b) => b.id === id)
          return (
            <li key={id} className="flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2">
              <span className={cn('min-w-0 flex-1 truncate', !book && 'text-muted-foreground')}>{book ? book.name : t('world.lib.bookGone')}</span>
              <Button variant="ghost" size="sm" className="max-md:h-10" onClick={() => void drop(id)} aria-label={`${t('world.lib.bookDrop')}: ${book?.name ?? id}`}>
                <X className="size-4" aria-hidden="true" />
                {t('world.lib.bookDrop')}
              </Button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
