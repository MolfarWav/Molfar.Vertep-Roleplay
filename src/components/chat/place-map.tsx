import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Archive, ArrowCounterClockwise, ArrowLeft, ArrowsOutCardinal, CaretDown, Check, CornersOut, DotsThree, EyeSlash, GearSix, ImageSquare, ListChecks, LockSimple, LockSimpleOpen, MapTrifold, Minus, NavigationArrow, Path, PencilSimple, Plus, Sparkle, Stack, Trash, UploadSimple, X } from '@phosphor-icons/react'
import { useDashMaybe } from '@/components/dashboard/dash-context'
import { useConfirm } from '@/components/ui/confirm'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { TONES } from '@/components/ui/tone'
import { PlaceMapBoard, type PlaceMapBoardHandle } from '@/components/chat/place-map-board'
import { MapGalleryDialog } from '@/components/chat/map-gallery-dialog'
import { MapGenerateDialog } from '@/components/chat/map-generate-dialog'
import { MapLevelsDialog } from '@/components/chat/map-levels-dialog'
import { MapHiddenDialog } from '@/components/chat/map-hidden-dialog'
import { MapPlacesDialog } from '@/components/chat/map-places-dialog'
import { PlaceAddDialog } from '@/components/chat/place-add-dialog'
import { PlaceIconDialog } from '@/components/chat/place-icon-dialog'
import { PlaceTravelDialog, type TravelSent } from '@/components/chat/place-travel-dialog'
import { limitArea, stageArea, useComposer } from '@/components/chat/expression-panel'
import { useIsMobile } from '@/hooks/use-mobile'
import { useT } from '@/hooks/use-t'
import { CHIP, boxRect, dragTo, loadBox, resizeTo, saveBox, setFolded, type FloatBox } from '@/lib/float-box'
import { MAIN_LEVEL, addLevel, cleanLabel, handHere, hiddenIds, hiddenOnIds, layoutLevels, levelIds, levelInfo, levelOfPlan, levelSlice, moveNode, parentLevel, placeRows, putSlice, removeLevel, roadsOf, routeOf, setHandHere, setHidden, setHiddenOn, setIcon, setLevelInfo, setMembers, setRouteInfo, spreadPositions, stepRoute, toggleRoute, visibleRoutes, wholePlaces, type PlaceMapData } from '@/lib/place-map'
import { loadLevel, saveLevel } from '@/lib/place-map-level'
import { placeKind } from '@/lib/place-kinds'
import { defaultMapKey, hasMap, mapPackUrl, useMapPacks } from '@/lib/map-packs'
import { placeIconPath, usePlaceIconIndex } from '@/lib/place-icons'
import { askMapLevels, setPlaceMapOpen, useMapLevelsAsked } from '@/lib/place-map-open'
import { loadLock, saveLock } from '@/lib/place-map-lock'
import { placeWithRooms, putBack, sceneRetired, takeOut, type EditRecord } from '@/lib/place-story'
import { useHiddenHere, useNoteBlocks } from '@/lib/look/preview'
import { useApp } from '@/lib/store'
import type { Chat } from '@/lib/types'
import { ApiError } from '@/lib/engine'
import { askRoadName, editWorldRecord, loadWorld, loadWorldHere, peekWorld, useWorldLive, type WorldRecord } from '@/lib/world'
import { isRevealed, markRevealed, needsGate } from '@/lib/world-reveal'
import { storeBackground } from '@/lib/webp'
import { cn } from '@/lib/utils'

const NAME = 'map'
const storage = (): Storage | null => { try { return localStorage } catch { return null } }
/** How far a press may wander and still be a tap on the chip (px). */
const TAP_SLOP = 8
/** How long the toast with Undo stays after a place left the story. */
const UNDO_MS = 15_000

/**
 * The places map (Molfar.Vertep#454): a floating window over the chat, folded into a round chip, that shows the places of the
 * chat's World book on a board you can pan, zoom and rearrange, with the roads the story has walked between them and,
 * if you like, a picture of your own under them. Shows only in a chat whose book has places. Layout and roads are
 * kept in the chat (`Chat.placeMap`); where the window stands is kept in this browser. No model is called.
 */
export function PlaceMap({ chat }: { chat: Chat }) {
  const t = useT()
  const show = useApp((s) => s.settings.showPlaceMap !== false)
  // put away in this chat (#630): not drawn, while the route tracker below goes on
  const away = useHiddenHere(chat, 'map')
  const updateChat = useApp((s) => s.updateChat)
  const backgrounds = useApp((s) => s.backgrounds)
  const view = useWorldLive((s) => s.views[chat.id])
  const dash = useDashMaybe()
  const phone = useIsMobile()
  const composer = useComposer(phone)
  const [confirm, confirmDialog] = useConfirm()

  const [box, setBox] = useState<FloatBox>(() => loadBox(NAME, chat.id, storage()))
  const [forChat, setForChat] = useState(chat.id)
  if (forChat !== chat.id) {
    setForChat(chat.id)
    setBox(loadBox(NAME, chat.id, storage()))
  }
  const boxRef = useRef(box)
  boxRef.current = box
  const update = useCallback((fn: (b: FloatBox) => FloatBox, transient = false) => {
    const next = fn(boxRef.current)
    boxRef.current = next
    setBox(next)
    if (!transient) saveBox(NAME, chat.id, next, storage())
  }, [chat.id])

  // the chat's World: how many places it has, and the places themselves
  useEffect(() => {
    if (show) void loadWorld(chat.id).catch(() => {})
  }, [chat.id, show])
  const places = view?.kinds.place ?? 0
  const lastRunAt = view?.lastRunAt
  const [book, setBook] = useState<{ chatId: string; records: WorldRecord[] } | null>(null)
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  const records = book?.chatId === chat.id ? book.records : null
  const wanted = show && places > 0
  useEffect(() => {
    if (!wanted) return
    let live = true
    peekWorld(chat.id)
      .then((r) => { if (live) { setBook({ chatId: chat.id, records: r }); setFailed(false) } })
      .catch(() => { if (live) setFailed(true) })
    return () => { live = false }
  }, [chat.id, wanted, lastRunAt, retry])

  // where the story is now: after each Dashboard reading and each reply
  const [here, setHere] = useState<{ chatId: string; id: string | null; scene: string } | null>(null)
  const hereId = here?.chatId === chat.id ? here.id : null
  const sceneText = here?.chatId === chat.id ? here.scene : ''
  const sceneKey = `${dash?.view?.key ?? ''}|${dash?.view?.clock?.place ?? ''}`
  const messageCount = chat.messages?.length ?? 0
  useEffect(() => {
    if (!wanted || !records) return
    let live = true
    loadWorldHere(chat.id).then((h) => { if (live) setHere({ chatId: chat.id, id: h?.place?.id ?? null, scene: h?.scenePlace ?? '' }) }).catch(() => {})
    return () => { live = false }
  }, [chat.id, wanted, records, sceneKey, messageCount])

  // a chat can keep several maps (levels); `fullData` is all of them, `data` the one on view, as a map of its own
  const fullData = chat.placeMap ?? null
  // the place the story is in: the Dashboard's, else the one the player marked by hand (while the Dashboard names no place of the book)
  const handId = handHere(fullData, records ?? [], hereId, sceneText)
  const hereEff = hereId ?? handId
  const lay = useMemo(() => (records ? layoutLevels(records, fullData, hereEff) : null), [records, fullData, hereEff])
  const baseFull = lay?.data ?? fullData
  const [levelPick, setLevelPick] = useState(() => loadLevel(chat.id, storage()))
  useEffect(() => { setLevelPick(loadLevel(chat.id, storage())) }, [chat.id])
  const level = levelIds(baseFull).includes(levelPick) ? levelPick : MAIN_LEVEL
  const info = levelInfo(baseFull, level, t('placeMap.mainName'))
  const data = useMemo(() => levelSlice(baseFull, level), [baseFull, level])
  const layout = lay?.layouts.find((l) => l.id === level) ?? null
  const openLevel = (id: string) => {
    setLevelPick(id)
    saveLevel(chat.id, id, storage())
    setSelectedId(null)
  }
  // keep what a change made to the map on view: the other maps stay as they are
  // two saves in one tick (a trip keeps the road, then the hand mark) must build on each other: `pendingFull` is what the last save wrote, until the page has it
  const pendingFull = useRef<PlaceMapData | null>(null)
  const fullRef = useRef(baseFull)
  fullRef.current = baseFull
  useEffect(() => { pendingFull.current = null }, [baseFull])
  const latestFull = () => pendingFull.current ?? fullRef.current
  const save = (slice: PlaceMapData) => {
    const next = putSlice(latestFull(), level, slice)
    pendingFull.current = next
    updateChat(chat.id, { placeMap: next })
  }
  // new places get their position, and the road the story just walked is kept, even while the window is folded
  useEffect(() => {
    if (!records || !lay) return
    const next = stepRoute(lay.data, records, hereEff)
    if (next && next !== fullData) updateChat(chat.id, { placeMap: next })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [records, lay, hereEff])

  // the spoiler question of a world built before the story, as the World section asks it
  const [, bumpReveal] = useState(0)
  const ref = { chatId: chat.id }
  const locked = needsGate(ref, view ? { origin: view.origin } : null) === true && !isRevealed(ref)
  const askReveal = async () => {
    if (!(await confirm({ title: t('world.peekTitle'), description: t('world.peekWarn'), actionLabel: t('world.peekGo'), destructive: false }))) return
    markRevealed(ref)
    bumpReveal((n) => n + 1)
  }

  // the room the window may stand in
  const [, bump] = useState(0)
  useEffect(() => {
    const on = () => bump((n) => n + 1)
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  const area = phone && composer.top !== null ? limitArea({ top: composer.logTop, bottom: composer.top }) : stageArea(chat.id)
  const areaRef = useRef(area)
  areaRef.current = area
  const phoneRef = useRef(phone)
  phoneRef.current = phone

  const visible = show && places > 0 && !away
  useNoteBlocks(show && places > 0 ? ['map'] : [])
  const open = visible && !box.folded
  useEffect(() => {
    setPlaceMapOpen(open)
    return () => setPlaceMapOpen(false)
  }, [open])

  // dragging the window by its bar or the chip, and resizing it from its corner
  const dragRef = useRef<{ dx: number; dy: number; sx: number; sy: number; moved: boolean } | null>(null)
  const resizeRef = useRef<{ x: number; y: number; w: number; h: number } | null>(null)
  const movedRef = useRef(false)
  useEffect(() => {
    const up = () => {
      if (!resizeRef.current && !dragRef.current) return
      resizeRef.current = null
      dragRef.current = null
      update((b) => b)
    }
    const move = (e: PointerEvent) => {
      // a button let go outside the page (an app frame does not always hear it): the drag is over
      if (e.pointerType === 'mouse' && e.buttons === 0) { up(); return }
      const rs = resizeRef.current
      if (rs) {
        update((b) => resizeTo(b, { w: rs.w + (e.clientX - rs.x), h: rs.h + (e.clientY - rs.y) }, areaRef.current, phoneRef.current), true)
        return
      }
      const d = dragRef.current
      if (!d) return
      if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < TAP_SLOP) return
      d.moved = true
      movedRef.current = true
      update((b) => dragTo(b, { x: e.clientX - d.dx, y: e.clientY - d.dy }, areaRef.current, phoneRef.current), true)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [update])
  const startDrag = (e: React.PointerEvent) => {
    const r = boxRect(boxRef.current, areaRef.current, phoneRef.current)
    // the first drag fixes the place the box stands in now
    update((b) => ({ ...b, x: r.x, y: r.y }), true)
    dragRef.current = { dx: e.clientX - r.x, dy: e.clientY - r.y, sx: e.clientX, sy: e.clientY, moved: false }
    movedRef.current = false
  }
  const fold = (v: boolean) => update((b) => setFolded(b, v, areaRef.current, phoneRef.current))

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const boardRef = useRef<PlaceMapBoardHandle>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const iconIndex = usePlaceIconIndex()
  useEffect(() => { setSelectedId(null) }, [chat.id])
  // the lock: places stay where they are; kept per chat in this browser
  const [pinned, setPinned] = useState(() => loadLock(chat.id, storage()))
  useEffect(() => { setPinned(loadLock(chat.id, storage())) }, [chat.id])
  const toggleLock = () => {
    const next = !pinned
    setPinned(next)
    saveLock(chat.id, next, storage())
  }
  // renaming a place on the map: a label kept in the chat. The World record keeps its own name (the book, the Dashboard and
  // travel by a tap all go by the record), and an empty label puts the book's name back
  const [draft, setDraft] = useState<string | null>(null)
  useEffect(() => { setDraft(null) }, [selectedId, chat.id])
  const saveName = () => {
    const rec = records?.find((x) => x.id === selectedId)
    const label = cleanLabel(draft)
    setDraft(null)
    if (!rec) return
    const labels = { ...(data?.labels ?? {}) }
    if (!label || label === rec.name) delete labels[rec.id]
    else labels[rec.id] = label
    save({ ...data, labels })
  }
  // drawing a road by hand: from the picked place to the next whole place that is tapped (a road that is there is taken away)
  const [connectFrom, setConnectFrom] = useState<string | null>(null)
  useEffect(() => { setConnectFrom(null) }, [chat.id])
  // travel by a tap: the dialog for the picked place
  // after a trip with an unnamed road: when its reply is in, one call asks what the reply called the road; the player keeps it or not
  const streaming = useApp((s) => s.streaming)
  const [journey, setJourney] = useState<{ chatId: string; baseId: string | null; sent: TravelSent } | null>(null)
  const [roadOffer, setRoadOffer] = useState<{ chatId: string; a: string; b: string; name: string } | null>(null)
  useEffect(() => {
    if (!journey || journey.chatId !== chat.id || (streaming && streaming.chatId === chat.id)) return
    const msgs = chat.messages ?? []
    const base = journey.baseId ? msgs.findIndex((m) => m.id === journey.baseId) : -1
    const after = msgs.slice(base + 1)
    const last = after[after.length - 1]
    if (after.length < 2 || !last || last.role !== 'assistant') return
    const text = last.swipes[last.activeSwipe]?.content ?? ''
    const { sent } = journey
    setJourney(null)
    if (!text.trim() || !sent.fromId) return
    askRoadName(chat.id, { from: sent.from ?? '', to: sent.to, reply: text })
      .then((name) => { if (name) setRoadOffer({ chatId: chat.id, a: sent.fromId!, b: sent.toId, name }) })
      .catch(() => {})
  }, [journey, streaming, chat.messages, chat.id])
  useEffect(() => { setJourney(null); setRoadOffer(null) }, [chat.id])
  const keepRoadName = () => {
    if (!roadOffer) return
    save(setRouteInfo(data, roadOffer.a, roadOffer.b, { via: roadOffer.name }))
    setRoadOffer(null)
  }
  // the card's less used actions live in a menu: rename, icon, road
  const [moreOpen, setMoreOpen] = useState(false)
  useEffect(() => { setMoreOpen(false) }, [selectedId, chat.id])
  // the icon picker for the picked place
  const [iconOpen, setIconOpen] = useState(false)
  useEffect(() => { setIconOpen(false) }, [selectedId, chat.id])
  const [travelOpen, setTravelOpen] = useState(false)
  const [travelRun, setTravelRun] = useState(0)
  useEffect(() => { setTravelOpen(false) }, [selectedId, chat.id])
  const nodes = layout?.nodes ?? []
  const pick = (id: string | null) => {
    if (!connectFrom) { setSelectedId(id); return }
    const from = nodes.find((n) => n.id === connectFrom)
    const to = id ? nodes.find((n) => n.id === id) : null
    setConnectFrom(null)
    if (!from || !to || to.spot || to.id === from.id) return
    const done = toggleRoute(data, from.id, to.id)
    save(done.data)
    toast.success(t(done.added ? 'placeMap.roadAdded' : 'placeMap.roadRemoved', { a: from.name, b: to.name }))
  }
  const selected = nodes.find((n) => n.id === selectedId) ?? null
  const selectedRecord = selected ? records?.find((r) => r.id === selected.id) ?? null : null
  const parentName = selected?.parentId ? nodes.find((n) => n.id === selected.parentId)?.name ?? null : null
  const thumb = selectedRecord?.background ? backgrounds.find((b) => b.id === selectedRecord.background && b.type === 'image')?.url ?? null : null
  // the picture under the places: the player's own, a ready map they chose, none (the grid), or by default a ready map that suits the places
  const packs = useMapPacks()
  const chosen = data?.picture ?? null
  const autoKey = !chosen && records ? defaultMapKey(records.filter((r) => data.nodes[r.id]), chat.id, packs, info.scale) : null
  const pictureKey = chosen && 'builtin' in chosen ? chosen.builtin : autoKey
  const pictureUrl = chosen && 'id' in chosen ? `/v1/assets/${chosen.id}` : chosen && 'none' in chosen ? null : pictureKey && hasMap(pictureKey, packs) ? mapPackUrl(pictureKey) : null
  const [galleryOpen, setGalleryOpen] = useState(false)

  const onMoved = (id: string, to: { x: number; y: number }) => {
    const spots = nodes.filter((n) => n.parentId === id).map((n) => n.id)
    save(moveNode(data, id, to, spots))
  }
  const upload = async (file: File) => {
    try {
      const stored = await storeBackground(file, 'places-map')
      const id = stored.url.split('/').pop()
      if (!id) throw new Error('no id')
      save({ ...data, picture: { id } })
      toast.success(t('placeMap.picked'))
    } catch (e) {
      toast.error(t('placeMap.uploadFail', { message: e instanceof Error ? e.message : String(e) }))
    }
  }
  const removePicture = () => save({ ...data, picture: { none: true } })
  const autoPicture = () => { const { picture: _p, ...rest } = data; save(rest) }
  const pickReady = (key: string) => save({ ...data, picture: { builtin: key } })
  const resetLayout = async () => {
    if (!(await confirm({ title: t('placeMap.resetTitle'), description: t('placeMap.resetBody'), actionLabel: t('placeMap.resetGo'), destructive: false }))) return
    // the places stay on this map, only their spots on it are laid out again
    const onMap = Object.keys(data.nodes)
    updateChat(chat.id, { placeMap: setMembers(putSlice(baseFull, level, { ...data, nodes: {} }), records ?? [], level, onMap) })
  }

  // spread the places over the whole board (and the picture under them); the toast can take it back
  const spread = () => {
    const moved = spreadPositions(nodes)
    if (!moved) { toast(t('placeMap.spreadNone')); return }
    const before = data.nodes
    save({ ...data, nodes: { ...data.nodes, ...moved } })
    toast(t('placeMap.spreadDone'), {
      action: { label: t('placeMap.spreadUndo'), onClick: () => save({ ...levelSlice(latestFull(), level), nodes: before }) },
    })
  }

  // the maps of the chat: the places that can stand on one, the dialogs and what they change
  const hiddenSet = useMemo(() => hiddenIds(records ?? [], baseFull), [records, baseFull])
  const wholes = useMemo(() => (records ? wholePlaces(records, null).filter((r) => !hiddenSet.has(r.id)).map((r) => ({ id: r.id, name: cleanLabel(baseFull?.labels?.[r.id]) ?? r.name, emoji: placeKind(r.name, ...(r.aliases ?? [])).emoji })) : []), [records, baseFull?.labels, hiddenSet])
  const rows = useMemo(() => (records ? placeRows(records, baseFull, level) : []), [records, baseFull, level])
  const [hiddenOpen, setHiddenOpen] = useState(false)
  // hide places from every map: the toast takes it back, the World book and the story are not touched
  const hidePlaces = (ids: string[], name: string) => {
    const next = setHidden(latestFull(), ids, true)
    if (!next) return
    pendingFull.current = next
    updateChat(chat.id, { placeMap: next })
    setSelectedId(null)
    toast(t('placeMap.hiddenDone', { name }), {
      action: { label: t('placeMap.spreadUndo'), onClick: () => { const back = setHidden(latestFull(), ids, false); if (back) { pendingFull.current = back; updateChat(chat.id, { placeMap: back }) } } },
    })
  }
  // hide from this map only (#521): the other maps still show it; the toast takes it back
  const hideHere = (id: string, name: string) => {
    const lv = level
    const next = setHiddenOn(latestFull(), lv, [id], true)
    if (!next) return
    pendingFull.current = next
    updateChat(chat.id, { placeMap: next })
    setSelectedId(null)
    toast(t('placeMap.hiddenHereDone', { name }), {
      action: { label: t('placeMap.spreadUndo'), onClick: () => { const back = setHiddenOn(latestFull(), lv, [id], false); if (back) { pendingFull.current = back; updateChat(chat.id, { placeMap: back }) } } },
    })
  }
  // out of the story (#521): the World records of the place and its rooms are retired, so the DM does not write them again; the undo gives back their full text
  const edit: EditRecord = (op, record) => editWorldRecord(chat.id, op, record)
  /** the book after a change made here, and the World's own counts (the chip shows only while the book has places) */
  const keepBook = (next: WorldRecord[]) => {
    // a toast's Undo may come when another chat is open: its book stays
    setBook((b) => (!b || b.chatId === chat.id ? { chatId: chat.id, records: next } : b))
    void loadWorld(chat.id).catch(() => {})
  }
  const worldFail = (e: unknown) => {
    toast.error(e instanceof ApiError && e.status === 409 ? t('world.rec.clash') : t('placeMap.worldFail', { message: e instanceof Error ? e.message : String(e) }))
    setRetry((n) => n + 1)
  }
  const outOfStory = async (id: string, name: string) => {
    const was = placeWithRooms(records ?? [], id)
    if (!was.length) return
    const parts = [t('placeMap.outBody')]
    if (was.length > 1) parts.push(t('placeMap.outRooms', { n: was.length - 1 }))
    if ((view?.deck ?? 0) > 0) parts.push(t('placeMap.outDeck'))
    if (!(await confirm({ title: t('placeMap.outTitle', { name }), description: parts.join(' '), actionLabel: t('placeMap.outGo'), destructive: false }))) return
    try {
      keepBook(await takeOut(edit, was))
    } catch (e) { worldFail(e); return }
    setSelectedId(null)
    toast.success(t('placeMap.outDone', { name }), {
      duration: UNDO_MS,
      action: { label: t('placeMap.spreadUndo'), onClick: () => { putBack(edit, was).then(keepBook, worldFail) } },
    })
  }
  // the story's place is not in the book: add it with a short form, or bring it back when it is there but out of the story
  const [addOpen, setAddOpen] = useState(false)
  useEffect(() => { setAddOpen(false) }, [chat.id])
  const goneHere = useMemo(() => sceneRetired(records ?? [], sceneText), [records, sceneText])
  const addPlace = async (record: Partial<WorldRecord>): Promise<boolean> => {
    try {
      keepBook(await edit('add', record))
      toast.success(t('placeMap.addDone', { name: record.name ?? '' }))
      return true
    } catch (e) { worldFail(e); return false }
  }
  const bringBack = (r: WorldRecord) => {
    edit('restore', { id: r.id }).then((next) => { keepBook(next); toast.success(t('placeMap.backDone', { name: r.name })) }, worldFail)
  }
  const [levelsOpen, setLevelsOpen] = useState(false)
  // Settings > Chat behaviour asked for the list of maps: the window opens with it, once the places are read
  const levelsAsked = useMapLevelsAsked() === chat.id
  useEffect(() => {
    if (!levelsAsked || !visible || !records) return
    askMapLevels(null)
    fold(false)
    setLevelsOpen(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [levelsAsked, visible, records])
  const [placesOpen, setPlacesOpen] = useState(false)
  const [generateOpen, setGenerateOpen] = useState(false)
  const [levelMenu, setLevelMenu] = useState(false)
  const several = levelIds(baseFull).length > 1
  const upLevel = parentLevel(baseFull, level)
  const planLevel = selected && !selected.spot ? levelOfPlan(baseFull, selected.id) : null
  const newLevel = (plan: string | null, name: string, scale: 'town' | 'region' | 'world') => {
    const made = addLevel(baseFull, records ?? [], { name, scale, plan })
    if (!made.id) { toast.error(t('placeMap.levelLimit')); return }
    updateChat(chat.id, { placeMap: made.data })
    openLevel(made.id)
  }
  const dropLevel = async (id: string) => {
    const name = levelInfo(baseFull, id, t('placeMap.mainName')).name
    if (!(await confirm({ title: t('placeMap.levelDeleteTitle', { name }), description: t('placeMap.levelDeleteBody'), actionLabel: t('placeMap.levelDeleteGo'), destructive: true }))) return
    updateChat(chat.id, { placeMap: removeLevel(baseFull, id) ?? undefined })
    if (level === id) openLevel(MAIN_LEVEL)
  }

  if (!visible) return confirmDialog
  const hidden = phone && composer.typing
  const r = boxRect(box, area, phone)

  if (box.folded) {
    return (
      <>
        <div
          data-place-map
          data-testid="place-map-chip"
          className={cn('fixed z-30 touch-none select-none', hidden && 'hidden')}
          style={{ left: r.x, top: r.y, width: CHIP, height: CHIP }}
          onPointerDown={startDrag}
        >
          <button
            type="button"
            onClick={() => { if (movedRef.current) { movedRef.current = false; return } fold(false) }}
            className="flex size-full items-center justify-center rounded-full border border-border/60 bg-card text-foreground shadow-lg ring-cta/50 hover:ring-2 focus-visible:ring-2"
            aria-label={t('placeMap.chip')}
            title={t('placeMap.chipHint')}
          >
            <MapTrifold className="size-6" weight="duotone" aria-hidden="true" />
          </button>
        </div>
        {confirmDialog}
      </>
    )
  }

  const ctl = 'size-8 max-md:size-10 shrink-0'
  const kind = selected ? placeKind(...selected.names) : null
  const selectedIcon = kind && selected ? placeIconPath(kind.id, selected.id, iconIndex) : null
  return (
    <>
      <div
        data-place-map
        data-testid="place-map"
        role="dialog"
        aria-label={t('placeMap.title')}
        className={cn('fixed z-30 flex flex-col overflow-hidden rounded-lg border border-border bg-card shadow-xl', hidden && 'hidden')}
        style={{ left: r.x, top: r.y, width: r.w, height: r.h }}
      >
        <div
          className="flex shrink-0 cursor-grab touch-none select-none items-center gap-1 border-b border-border px-2 py-1 active:cursor-grabbing max-md:py-0.5"
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest('button, input')) return
            try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* a drag without capture still works */ }
            startDrag(e)
          }}
          title={t('placeMap.grip')}
          data-testid="place-map-bar"
        >
          <MapTrifold className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{t('placeMap.title')}</span>
          <Button variant="ghost" size="icon" className={ctl} onClick={() => boardRef.current?.zoom(1 / 1.3)} aria-label={t('placeMap.zoomOut')} title={t('placeMap.zoomOut')}>
            <Minus className="size-4" aria-hidden="true" />
          </Button>
          <Button variant="ghost" size="icon" className={ctl} onClick={() => boardRef.current?.zoom(1.3)} aria-label={t('placeMap.zoomIn')} title={t('placeMap.zoomIn')}>
            <Plus className="size-4" aria-hidden="true" />
          </Button>
          <Button variant="ghost" size="icon" className={ctl} onClick={() => boardRef.current?.fit()} aria-label={t('placeMap.fit')} title={t('placeMap.fit')}>
            <CornersOut className="size-4" aria-hidden="true" />
          </Button>
          <Button
            variant={pinned ? 'secondary' : 'ghost'}
            size="icon"
            className={ctl}
            onClick={toggleLock}
            aria-pressed={pinned}
            aria-label={pinned ? t('placeMap.unlock') : t('placeMap.lock')}
            title={pinned ? t('placeMap.unlockHint') : t('placeMap.lockHint')}
            data-testid="place-map-lock"
          >
            {pinned ? <LockSimple className={cn('size-4', TONES.amber.ink)} weight="fill" aria-hidden="true" /> : <LockSimpleOpen className="size-4" aria-hidden="true" />}
          </Button>
          <Popover>
            <PopoverTrigger
              className={cn('inline-flex items-center justify-center rounded-md hover:bg-muted', ctl)}
              aria-label={t('placeMap.menu')}
              title={t('placeMap.menu')}
              data-testid="place-map-menu"
            >
              <GearSix className="size-4" aria-hidden="true" />
            </PopoverTrigger>
            <PopoverContent align="end" className="flex w-72 flex-col gap-2 max-md:w-[calc(100vw-1.5rem)]">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                data-testid="place-map-file"
                onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void upload(f) }}
              />
              <Button variant="outline" size="sm" className="justify-start max-md:h-10" onClick={() => fileRef.current?.click()}>
                <UploadSimple className={cn('size-4', TONES.sky.ink)} aria-hidden="true" />
                {t('placeMap.uploadPicture')}
              </Button>
              {packs && packs.length > 0 && (
                <Button variant="outline" size="sm" className="justify-start max-md:h-10" onClick={() => setGalleryOpen(true)} data-testid="place-map-gallery">
                  <MapTrifold className={cn('size-4', TONES.teal.ink)} weight="duotone" aria-hidden="true" />
                  {t('placeMap.readyMaps')}
                </Button>
              )}
              {chosen && 'none' in chosen && packs && packs.length > 0 && (
                <Button variant="outline" size="sm" className="justify-start max-md:h-10" onClick={autoPicture} data-testid="place-map-auto-picture">
                  <ArrowCounterClockwise className={cn('size-4', TONES.sky.ink)} aria-hidden="true" />
                  {t('placeMap.autoPicture')}
                </Button>
              )}
              {pictureUrl && (
                <Button variant="outline" size="sm" className="justify-start max-md:h-10" onClick={removePicture} data-testid="place-map-no-picture">
                  <Trash className={cn('size-4', TONES.orange.ink)} aria-hidden="true" />
                  {t('placeMap.removePicture')}
                </Button>
              )}
              <Button variant="outline" size="sm" className="justify-start max-md:h-10" onClick={() => setGenerateOpen(true)} data-testid="place-map-generate">
                <Sparkle className={cn('size-4', TONES.violet.ink)} weight="fill" aria-hidden="true" />
                {t('placeMap.generate')}
              </Button>
              <p className="text-xs text-muted-foreground">{t('placeMap.pictureHint')}</p>
              <Button variant="outline" size="sm" className="justify-start max-md:h-10" onClick={() => setLevelsOpen(true)} data-testid="place-map-levels-open">
                <Stack className={cn('size-4', TONES.teal.ink)} weight="duotone" aria-hidden="true" />
                {t('placeMap.levelsOpen')}
              </Button>
              {several && (
                <Button variant="outline" size="sm" className="justify-start max-md:h-10" onClick={() => setPlacesOpen(true)} data-testid="place-map-places-open">
                  <ListChecks className={cn('size-4', TONES.emerald.ink)} weight="bold" aria-hidden="true" />
                  {t('placeMap.placesOpen')}
                </Button>
              )}
              <Button variant="outline" size="sm" className="justify-start max-md:h-10" onClick={() => setHiddenOpen(true)} data-testid="place-map-hidden-open">
                <EyeSlash className={cn('size-4', TONES.orange.ink)} aria-hidden="true" />
                {t('placeMap.hiddenOpen')}
              </Button>
              <Button variant="outline" size="sm" className="justify-start max-md:h-10" onClick={spread} data-testid="place-map-spread">
                <ArrowsOutCardinal className={cn('size-4', TONES.emerald.ink)} aria-hidden="true" />
                {t('placeMap.spread')}
              </Button>
              <Button variant="outline" size="sm" className="justify-start max-md:h-10" onClick={() => void resetLayout()}>
                <ArrowCounterClockwise className={cn('size-4', TONES.amber.ink)} aria-hidden="true" />
                {t('placeMap.reset')}
              </Button>
            </PopoverContent>
          </Popover>
          <Button variant="ghost" size="icon" className={ctl} onClick={() => fold(true)} aria-label={t('placeMap.fold')} title={t('placeMap.fold')} data-testid="place-map-fold">
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>

        {view?.settings.level === 'off' && (
          <p className="shrink-0 truncate border-b border-border bg-muted/40 px-3 py-1 text-xs text-muted-foreground" title={t('placeMap.dmOff')}>{t('placeMap.dmOff')}</p>
        )}

        {connectFrom && (
          <div className="flex shrink-0 items-center gap-2 border-b border-border bg-cta/10 px-3 py-1 text-xs" role="status" data-testid="place-map-connecting">
            <span className="min-w-0 flex-1 truncate" title={t('placeMap.connectMore', { name: nodes.find((n) => n.id === connectFrom)?.name ?? '' })}>{t('placeMap.connectHint', { name: nodes.find((n) => n.id === connectFrom)?.name ?? '' })}</span>
            <Button variant="ghost" size="sm" className="h-6 shrink-0 px-2 text-xs max-md:h-9" onClick={() => setConnectFrom(null)} data-testid="place-map-connect-cancel">{t('placeMap.connectCancel')}</Button>
          </div>
        )}

        {roadOffer && roadOffer.chatId === chat.id && !routeOf(data, roadOffer.a, roadOffer.b)?.via && (
          <div className="flex shrink-0 items-center gap-2 border-b border-border bg-cta/10 px-3 py-1 text-xs" role="status" data-testid="place-map-road-offer">
            <span className="min-w-0 flex-1 truncate" title={t('placeMap.roadOffer', { name: roadOffer.name })}>{t('placeMap.roadOffer', { name: roadOffer.name })}</span>
            <Button variant="secondary" size="sm" className="h-6 shrink-0 px-2 text-xs max-md:h-9" onClick={keepRoadName} data-testid="place-map-road-keep">{t('placeMap.roadKeep')}</Button>
            <Button variant="ghost" size="icon" className="size-6 shrink-0 max-md:size-9" onClick={() => setRoadOffer(null)} aria-label={t('placeMap.close')} title={t('placeMap.close')}><X className="size-3.5" aria-hidden="true" /></Button>
          </div>
        )}

        {several && (
          <div className="flex shrink-0 items-center gap-1 border-b border-border bg-muted/40 px-1.5 py-0.5" data-testid="place-map-levelbar">
            {upLevel && (
              <Button variant="ghost" size="icon" className="size-8 shrink-0 max-md:size-10" onClick={() => openLevel(upLevel)} aria-label={t('placeMap.levelUp', { name: levelInfo(baseFull, upLevel, t('placeMap.mainName')).name })} title={t('placeMap.levelUp', { name: levelInfo(baseFull, upLevel, t('placeMap.mainName')).name })} data-testid="place-map-up">
                <ArrowLeft className="size-4" aria-hidden="true" />
              </Button>
            )}
        <Popover open={levelMenu} onOpenChange={setLevelMenu}>
          <PopoverTrigger
            className="flex min-h-8 min-w-0 flex-1 items-center gap-1 rounded-md px-1.5 text-left text-sm font-medium hover:bg-muted max-md:min-h-10"
            aria-label={t('placeMap.levelSwitch', { name: info.name })}
            title={t('placeMap.levelSwitchHint')}
            data-testid="place-map-levels"
          >
            <span className="min-w-0 flex-1 truncate">{info.name}</span>
            <CaretDown className="size-4 shrink-0" aria-hidden="true" />
          </PopoverTrigger>
          <PopoverContent align="start" className="flex w-64 flex-col gap-0.5 p-1">
            {levelIds(baseFull).map((id) => {
              const li = levelInfo(baseFull, id, t('placeMap.mainName'))
              return (
                <Button
                  key={id}
                  variant={id === level ? 'secondary' : 'ghost'}
                  size="sm"
                  className="h-auto justify-between gap-2 whitespace-normal py-2 text-left max-md:min-h-11"
                  onClick={() => { openLevel(id); setLevelMenu(false) }}
                  aria-current={id === level ? 'true' : undefined}
                  data-level-pick={id}
                >
                  <span className="min-w-0 flex-1 break-words">{li.name}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{t(`placeMap.scale.${li.scale}`)}</span>
                </Button>
              )
            })}
            <Button variant="ghost" size="sm" className="h-auto justify-start gap-2 whitespace-normal py-2 text-left max-md:min-h-11" onClick={() => { setLevelMenu(false); setLevelsOpen(true) }} data-testid="place-map-levels-manage">
              <Stack className={cn('size-4 shrink-0', TONES.teal.ink)} weight="duotone" aria-hidden="true" />{t('placeMap.levelsManage')}
            </Button>
          </PopoverContent>
        </Popover>
            <span className="shrink-0 pr-1.5 text-xs text-muted-foreground">{t(`placeMap.scale.${info.scale}`)}</span>
          </div>
        )}

        {!hereEff && sceneText && (
          <div className="flex shrink-0 items-center gap-2 border-b border-border bg-muted/40 px-3 py-1.5" data-testid="place-map-scene">
            <p className="line-clamp-4 min-w-0 flex-1 break-words text-xs text-muted-foreground" title={sceneText}>
              {t(goneHere ? 'placeMap.sceneGone' : 'placeMap.sceneUnknown', { name: sceneText })}
            </p>
            {records && !locked && (goneHere ? (
              <Button variant="outline" size="sm" className="max-md:h-10" onClick={() => bringBack(goneHere)} data-testid="place-map-bring-back">
                <ArrowCounterClockwise className="size-4" aria-hidden="true" />{t('world.rec.restore')}
              </Button>
            ) : (
              <Button variant="outline" size="sm" className="max-md:h-10" onClick={() => setAddOpen(true)} data-testid="place-map-add-here">
                <Plus className="size-4" aria-hidden="true" />{t('placeMap.addHere')}
              </Button>
            ))}
          </div>
        )}

        {selected && !connectFrom && (
          // over the bottom of the board, so the board keeps its room
          <div className="absolute inset-x-2 bottom-2 z-10 flex items-center gap-2 rounded-md border border-border bg-card/95 py-1 pl-2 pr-1 shadow-md max-md:bottom-3" style={{ marginRight: 32 }} data-testid="place-map-card">
            {thumb ? (
              <img src={thumb} alt="" draggable={false} className="size-10 shrink-0 rounded-md object-cover" />
            ) : (
              <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-muted text-xl" aria-hidden="true">
                {selectedIcon ? <img src={selectedIcon} alt="" draggable={false} className="size-9 object-contain" /> : kind?.emoji}
              </span>
            )}
            <div className="min-w-0 flex-1">
              {draft !== null ? (
                <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); saveName() }}>
                  <input
                    autoFocus
                    value={draft}
                    maxLength={80}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setDraft(null) } }}
                    className="h-8 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-sm max-md:h-10 max-md:text-base"
                    aria-label={t('placeMap.renameLabel')}
                    placeholder={selected.bookName}
                    data-testid="place-map-rename-input"
                  />
                  <Button type="submit" variant="ghost" size="icon" className={ctl} aria-label={t('placeMap.renameSave')} title={t('placeMap.renameSave')} data-testid="place-map-rename-save">
                    <Check className="size-4" aria-hidden="true" />
                  </Button>
                </form>
              ) : (
                <p className="line-clamp-3 break-words text-sm font-medium" title={selected.name} data-testid="place-map-card-name">{selected.name}</p>
              )}
              <p className="line-clamp-2 break-words text-xs text-muted-foreground">
                {[
                  selected.here ? (handId === selected.id ? t('placeMap.hereHand') : t('placeMap.here')) : null,
                  selected.bookName !== selected.name ? t('placeMap.bookName', { name: selected.bookName }) : null,
                  parentName ? t('placeMap.inside', { name: parentName }) : null,
                  selected.visits > 0 ? t('placeMap.visits', { n: selected.visits }) : t('placeMap.neverVisited'),
                  !selected.spot && roadsOf(data, selected.id) > 0 ? t('placeMap.roads', { n: roadsOf(data, selected.id) }) : null,
                ].filter(Boolean).join(' · ')}
              </p>
            </div>
            {draft === null && planLevel && (
              <Button variant="outline" size="icon" className={ctl} onClick={() => openLevel(planLevel)} aria-label={t('placeMap.levelEnter', { name: levelInfo(baseFull, planLevel, t('placeMap.mainName')).name })} title={t('placeMap.levelEnter', { name: levelInfo(baseFull, planLevel, t('placeMap.mainName')).name })} data-testid="place-map-enter">
                <MapTrifold className={cn('size-4', TONES.teal.ink)} weight="duotone" aria-hidden="true" />
              </Button>
            )}
            {draft === null && !selected.here && (
              <Button variant="secondary" size="icon" className={ctl} onClick={() => { setTravelRun((n) => n + 1); setTravelOpen(true) }} aria-label={t('placeMap.travel')} title={t('placeMap.travel')} data-testid="place-map-travel">
                <NavigationArrow className={cn('size-4', TONES.sky.ink)} weight="fill" aria-hidden="true" />
              </Button>
            )}
            {draft === null && (
              <Popover open={moreOpen} onOpenChange={setMoreOpen}>
                <PopoverTrigger className={cn('inline-flex items-center justify-center rounded-md hover:bg-muted', ctl)} aria-label={t('placeMap.more')} title={t('placeMap.more')} data-testid="place-map-more">
                  <DotsThree className="size-5" weight="bold" aria-hidden="true" />
                </PopoverTrigger>
                <PopoverContent align="end" className="flex w-64 flex-col gap-0.5 p-1">
                  {selectedRecord && (
                    <Button variant="ghost" size="sm" className="h-auto justify-start gap-2 whitespace-normal py-2 text-left max-md:min-h-11" onClick={() => { setMoreOpen(false); setDraft(selected.name) }} data-testid="place-map-rename">
                      <PencilSimple className={cn('size-4 shrink-0', TONES.emerald.ink)} weight="duotone" aria-hidden="true" />{t('placeMap.rename')}
                    </Button>
                  )}
                  {Object.keys(iconIndex ?? {}).length > 0 && (
                    <Button variant="ghost" size="sm" className="h-auto justify-start gap-2 whitespace-normal py-2 text-left max-md:min-h-11" onClick={() => { setMoreOpen(false); setIconOpen(true) }} data-testid="place-map-icon">
                      <ImageSquare className={cn('size-4 shrink-0', TONES.violet.ink)} weight="duotone" aria-hidden="true" />{t('placeMap.icon')}
                    </Button>
                  )}
                  {!selected.spot && !hereId && (
                    <Button variant="ghost" size="sm" className="h-auto justify-start gap-2 whitespace-normal py-2 text-left max-md:min-h-11" onClick={() => { setMoreOpen(false); save(setHandHere(data, handId === selected.id ? null : selected.id, sceneText)); if (handId !== selected.id) toast.success(t('placeMap.hereMarked', { name: selected.name })) }} data-testid="place-map-here">
                      <NavigationArrow className={cn('size-4 shrink-0', TONES.sky.ink)} weight="fill" aria-hidden="true" />{handId === selected.id ? t('placeMap.hereUnmark') : t('placeMap.hereMark')}
                    </Button>
                  )}
                  {!selected.spot && !planLevel && (
                    <Button variant="ghost" size="sm" className="h-auto justify-start gap-2 whitespace-normal py-2 text-left max-md:min-h-11" onClick={() => { setMoreOpen(false); newLevel(selected.id, selected.name, 'town') }} data-testid="place-map-make-level">
                      <Stack className={cn('size-4 shrink-0', TONES.teal.ink)} weight="duotone" aria-hidden="true" />{t('placeMap.levelMake')}
                    </Button>
                  )}
                  <Button variant="ghost" size="sm" className="h-auto justify-start gap-2 whitespace-normal py-2 text-left max-md:min-h-11" onClick={() => { setMoreOpen(false); hidePlaces([selected.id], selected.name) }} data-testid="place-map-hide">
                    <EyeSlash className={cn('size-4 shrink-0', TONES.orange.ink)} aria-hidden="true" />{selected.spot ? t('placeMap.hideRoom') : t('placeMap.hidePlace')}
                  </Button>
                  {selected.spot && several && (
                    <Button variant="ghost" size="sm" className="h-auto justify-start gap-2 whitespace-normal py-2 text-left max-md:min-h-11" onClick={() => { setMoreOpen(false); hideHere(selected.id, selected.name) }} data-testid="place-map-hide-here">
                      <EyeSlash className={cn('size-4 shrink-0', TONES.orange.ink)} aria-hidden="true" />{t('placeMap.hideHere')}
                    </Button>
                  )}
                  {!selected.spot && nodes.some((n) => !n.spot && n.id !== selected.id) && (
                    <Button variant="ghost" size="sm" className="h-auto justify-start gap-2 whitespace-normal py-2 text-left max-md:min-h-11" onClick={() => { setMoreOpen(false); setConnectFrom(selected.id) }} data-testid="place-map-connect">
                      <Path className={cn('size-4 shrink-0', TONES.teal.ink)} weight="bold" aria-hidden="true" />{t('placeMap.connect')}
                    </Button>
                  )}
                  {selectedRecord && (
                    <Button variant="ghost" size="sm" className="h-auto justify-start gap-2 whitespace-normal py-2 text-left max-md:min-h-11" onClick={() => { setMoreOpen(false); void outOfStory(selected.id, selected.name) }} data-testid="place-map-out">
                      <Archive className={cn('size-4 shrink-0', TONES.amber.ink)} weight="duotone" aria-hidden="true" />
                      <span className="flex min-w-0 flex-col">
                        {t('placeMap.out')}
                        <span className="text-caption font-normal text-muted-foreground">{t('placeMap.outHint')}</span>
                      </span>
                    </Button>
                  )}
                </PopoverContent>
              </Popover>
            )}
            <Button variant="ghost" size="icon" className={ctl} onClick={() => setSelectedId(null)} aria-label={t('placeMap.close')} title={t('placeMap.close')}>
              <X className="size-4" aria-hidden="true" />
            </Button>
          </div>
        )}

        <div className="relative min-h-0 flex-1">
          {locked ? (
            <div className="flex h-full flex-col items-start gap-2 p-3" data-testid="place-map-gate">
              <p className="text-sm">{t('world.places.lead')}</p>
              <p className="text-xs text-muted-foreground">{t('world.runs.hidden')}</p>
              <Button variant="outline" size="sm" className="max-md:h-10" onClick={() => void askReveal()}>{t('world.places.show')}</Button>
            </div>
          ) : !records ? (
            <div className="flex h-full flex-col items-start gap-2 p-3 text-sm text-muted-foreground" role="status">
              {failed ? (
                <>
                  <p>{t('placeMap.failed')}</p>
                  <Button variant="outline" size="sm" className="max-md:h-10" onClick={() => setRetry((n) => n + 1)}>{t('placeMap.retry')}</Button>
                </>
              ) : (
                <p>{t('placeMap.loading')}</p>
              )}
            </div>
          ) : (
            <PlaceMapBoard
              ref={boardRef}
              nodes={nodes}
              routes={visibleRoutes(data, nodes)}
              pictureUrl={pictureUrl}
              selectedId={selectedId}
              onSelect={pick}
              onMoved={onMoved}
              label={t('placeMap.board')}
              hereLabel={t('placeMap.here')}
              locked={pinned}
              connecting={connectFrom !== null}
            />
          )}
          {records && !locked && nodes.length === 0 && (
            <div className="absolute inset-x-3 top-3 z-10 flex max-h-[calc(100%-1.5rem)] flex-col items-start gap-2 overflow-y-auto rounded-md border border-border bg-card/95 p-3 shadow-md" data-testid="place-map-empty">
              <p className="text-sm font-medium">{t('placeMap.emptyTitle', { name: info.name })}</p>
              <p className="text-xs text-muted-foreground">{t('placeMap.emptyBody')}</p>
              <Button size="sm" className="max-md:min-h-10" onClick={() => setPlacesOpen(true)} data-testid="place-map-empty-add">
                <ListChecks className="size-4" weight="bold" aria-hidden="true" />{t('placeMap.placesOpen')}
              </Button>
              {hiddenSet.size > 0 && (
                <>
                  <p className="text-xs text-muted-foreground">{t('placeMap.emptyHidden', { n: hiddenSet.size })}</p>
                  <Button variant="outline" size="sm" className="max-md:min-h-10" onClick={() => setHiddenOpen(true)} data-testid="place-map-empty-hidden">
                    <EyeSlash className="size-4" aria-hidden="true" />{t('placeMap.hiddenOpen')}
                  </Button>
                </>
              )}
              <p className="text-xs text-muted-foreground">{t('placeMap.emptyLevels')}</p>
              <Button variant="outline" size="sm" className="max-md:min-h-10" onClick={() => setLevelsOpen(true)} data-testid="place-map-empty-levels">
                <Stack className="size-4" aria-hidden="true" />{t('placeMap.levelsOpen')}
              </Button>
            </div>
          )}
          <span
            onPointerDown={(e) => {
              e.stopPropagation()
              try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* a resize without capture still works */ }
              resizeRef.current = { x: e.clientX, y: e.clientY, w: r.w, h: r.h }
            }}
            onDoubleClick={() => update((b) => ({ ...b, w: null, h: null }))}
            className="absolute bottom-0 right-0 flex size-7 cursor-nwse-resize touch-none items-end justify-end p-1 text-muted-foreground max-md:size-10"
            role="separator"
            aria-label={t('placeMap.resize')}
            title={t('placeMap.resize')}
            data-testid="place-map-resize"
          >
            <svg viewBox="0 0 10 10" className="size-2.5" aria-hidden="true"><path d="M9 1 1 9M9 5 5 9" stroke="currentColor" strokeWidth="1.2" fill="none" strokeLinecap="round" /></svg>
          </span>
        </div>
      </div>
      {addOpen && <PlaceAddDialog scene={sceneText} open={addOpen} onOpenChange={setAddOpen} onAdd={addPlace} />}
      {galleryOpen && packs && (
        <MapGalleryDialog packs={packs} current={pictureKey && hasMap(pictureKey, packs) && !(chosen && ('id' in chosen || 'none' in chosen)) ? pictureKey : null} open={galleryOpen} onOpenChange={setGalleryOpen} onPick={pickReady} />
      )}
      {generateOpen && (
        <MapGenerateDialog
          key={`${level}:${generateOpen}`}
          open={generateOpen}
          onOpenChange={setGenerateOpen}
          scale={info.scale}
          mapName={info.name}
          placeNames={nodes.filter((n) => !n.spot).map((n) => n.name)}
          onUse={(id) => { save({ ...data, picture: { id } }); toast.success(t('placeMap.picked')) }}
        />
      )}
      {levelsOpen && (
        <MapLevelsDialog
          open={levelsOpen}
          onOpenChange={setLevelsOpen}
          data={baseFull}
          current={level}
          places={wholes}
          onRename={(id, name) => updateChat(chat.id, { placeMap: setLevelInfo(baseFull, id, { name }) })}
          onScale={(id, scale) => updateChat(chat.id, { placeMap: setLevelInfo(baseFull, id, { scale }) })}
          onPlan={(id, plan) => updateChat(chat.id, { placeMap: setLevelInfo(baseFull, id, { plan }) })}
          onAdd={() => newLevel(null, t('placeMap.newLevelName', { n: levelIds(baseFull).length + 1 }), several ? 'town' : 'region')}
          onDelete={(id) => void dropLevel(id)}
          onOpenLevel={openLevel}
        />
      )}
      {hiddenOpen && (
        <MapHiddenDialog
          open={hiddenOpen}
          onOpenChange={setHiddenOpen}
          rows={rows}
          onChange={(id, hide) => { const next = setHidden(latestFull(), [id], hide); if (next) { pendingFull.current = next; updateChat(chat.id, { placeMap: next }) } }}
          onShowAll={() => { const next = setHidden(latestFull(), baseFull?.hidden ?? [], false); if (next) { pendingFull.current = next; updateChat(chat.id, { placeMap: next }) } }}
          onShowHere={(id) => { const next = setHiddenOn(latestFull(), level, [id], false); if (next) { pendingFull.current = next; updateChat(chat.id, { placeMap: next }) } }}
        />
      )}
      {placesOpen && (
        <MapPlacesDialog
          open={placesOpen}
          onOpenChange={setPlacesOpen}
          mapName={info.name}
          places={wholes}
          on={new Set(Object.keys(data.nodes))}
          onChange={(ids) => updateChat(chat.id, { placeMap: setMembers(baseFull, records ?? [], level, ids) })}
        />
      )}
      {selected && iconOpen && iconIndex && (
        <PlaceIconDialog
          key={selected.id}
          node={selected}
          index={iconIndex}
          open={iconOpen}
          onOpenChange={setIconOpen}
          onPick={(key) => save(setIcon(data, selected.id, key))}
        />
      )}
      {selected && (
        <PlaceTravelDialog
          key={`${selected.id}:${travelRun}`}
          chatId={chat.id}
          target={selected}
          from={nodes.find((n) => n.here) ?? null}
          nodes={nodes}
          data={data}
          scale={info.scale}
          open={travelOpen}
          onOpenChange={setTravelOpen}
          onSaveMap={(next) => save({ ...next, nodes: data.nodes })}
          dmOn={view?.settings.level !== 'off'}
          dmEvent={view?.eventWaiting === true}
          messageCount={messageCount}
          onSent={(sent) => {
            // a road with no name yet: read the one the reply gives it
            if (sent.fromId && !sent.within && sent.mode !== 'skip' && !sent.nameKnown && view?.settings.level !== 'off') {
              const msgs = chat.messages ?? []
              setJourney({ chatId: chat.id, baseId: msgs[msgs.length - 1]?.id ?? null, sent })
            }
            // the Dashboard names no place of the book: the trip's end is where the story is now (until the Dashboard says otherwise)
            if (!hereId && !sent.within) save(setHandHere(levelSlice(latestFull(), level), sent.toId, sceneText))
            if (phone) fold(true)
          }}
        />
      )}
      {confirmDialog}
    </>
  )
}
