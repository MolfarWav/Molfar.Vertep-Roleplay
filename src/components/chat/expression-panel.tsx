import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { X, ArrowsOutLineVertical, GearSix, DotsSixVertical, Plus, PushPin, Trash } from '@phosphor-icons/react'
import { useDashMaybe } from '@/components/dashboard/dash-context'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { useHiddenHere, useNoteBlocks } from '@/lib/look/preview'
import { useApp } from '@/lib/store'
import { DEFAULT_OUTFIT, DEFAULT_PLACE_VIEW, SPRITE_VIEWS, placeKey, placeView, viewOf, type MoodRead, type SpritePlace, type SpriteView } from '@/lib/expressions'
import { keepMoods, moodFor, moodsOf, useSpriteMoods } from '@/lib/sprite-moods'
import {
  MAX_WINDOWS, MIN_VISIBLE, SPRITE_WIDTH_RATIO, addWindow, arrange, contributions, defaultLayout, fitIn, loadLayout, memberSprite, patchWindow, removeWindow, resolveWindows,
  saveLayout, sceneKeys, speakerOf, stageMembers, windowView,
  type Area, type Contribution, type StageLayout, type StageMember, type StagePlace, type StageWindow,
  phoneVisiblePlace,
} from '@/lib/sprite-stage'
import { usePlaceMapOpen } from '@/lib/place-map-open'
import { useIsMobile } from '@/hooks/use-mobile'
import { useT } from '@/hooks/use-t'
import type { Chat } from '@/lib/types'
import { cn, onImageError } from '@/lib/utils'

const MIN_HEIGHT = 96
const CHIP = 48
const maxHeight = () => Math.round(window.innerHeight * 0.9)
const storage = (): Storage | null => { try { return localStorage } catch { return null } }
/** The chat's column on the page, where windows are laid out; the whole window when it cannot be found. */
export const stageArea = (chatId: string): Area => {
  const root = document.querySelector(`[data-chat-id="${CSS.escape(chatId)}"]`)
  const r = root?.getBoundingClientRect()
  if (!r || r.width <= 120 || r.height <= 200) return { x: 0, y: 0, w: window.innerWidth, h: window.innerHeight }
  // across the column of the messages, not the Dashboard strip beside it
  const log = root?.querySelector('[data-chat-log]')?.getBoundingClientRect()
  return log && log.width > 120 ? { x: log.left, y: r.top, w: log.width, h: r.height } : { x: r.left, y: r.top, w: r.width, h: r.height }
}

/** How far a finger or a mouse may wander between pressing and lifting and still count as a tap (px). */
const TAP_SLOP = 8
/** The part of the page a phone's window may stand on: from the top of the chat's messages to the top of the message box. */
export interface PhoneLimit { top: number; bottom: number }
export const limitArea =(l: PhoneLimit): Area => ({ x: 0, y: l.top, w: window.innerWidth, h: Math.max(0, l.bottom - l.top) })

/**
 * A phone: where the message box starts and whether the user is typing in it. The windows and the chips of the
 * others stand just above the box, wherever it is (it grows with a long draft), and step aside while a draft is
 * being typed (Molfar.Vertep#464).
 */
export function useComposer(phone: boolean): { top: number | null; logTop: number; typing: boolean } {
  const [state, setState] = useState<{ top: number | null; logTop: number; typing: boolean }>({ top: null, logTop: 0, typing: false })
  useEffect(() => {
    if (!phone) return
    const box = () => document.querySelector<HTMLElement>('[data-chat-composer]')
    const field = (el: Element | null): HTMLTextAreaElement | HTMLInputElement | null =>
      el && box()?.contains(el) && (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') ? (el as HTMLTextAreaElement | HTMLInputElement) : null
    const read = (focused?: Element | null) => {
      const r = box()?.getBoundingClientRect()
      const log = document.querySelector('[data-chat-log]')?.getBoundingClientRect()
      const f = field(focused === undefined ? document.activeElement : focused)
      const next = { top: r && r.height > 0 ? Math.round(r.top) : null, logTop: log && log.height > 0 ? Math.round(log.top) : 0, typing: !!f && f.value.length > 0 }
      setState((prev) => (prev.top === next.top && prev.logTop === next.logTop && prev.typing === next.typing ? prev : next))
    }
    const onIn = (e: Event) => read(e.target as Element)
    const onOut = (e: FocusEvent) => read(e.relatedTarget as Element | null)
    const onChange = () => read()
    read()
    document.addEventListener('focusin', onIn)
    document.addEventListener('focusout', onOut)
    document.addEventListener('input', onChange, true)
    window.addEventListener('resize', onChange)
    const vv = window.visualViewport
    vv?.addEventListener('resize', onChange)
    const el = box()
    const ro = el && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onChange) : null
    if (ro && el) ro.observe(el)
    // the messages start lower once a bar appears above them (a group's bars load late): the message box keeps its size then
    const log = document.querySelector('[data-chat-log]')
    if (ro && log) ro.observe(log)
    return () => {
      document.removeEventListener('focusin', onIn)
      document.removeEventListener('focusout', onOut)
      document.removeEventListener('input', onChange, true)
      window.removeEventListener('resize', onChange)
      vv?.removeEventListener('resize', onChange)
      ro?.disconnect()
    }
  }, [phone])
  return phone ? state : { top: null, logTop: 0, typing: false }
}

/**
 * The sprite stage: floating sprite windows over the chat. Each window shows one character, picked by the
 * character's own last line (keyword rules, soft crossfade). By default there is one window that follows whoever
 * speaks, as before; more can be added (up to 8), each following the next one in the scene or one named
 * character, with or without a frame, and placed anywhere or arranged in a row or a grid (Molfar.Vertep#456).
 * The layout is kept per chat in this browser. On a phone one window shows, and the others in the scene are
 * small round pictures. Settings turns every window off.
 */
export function ExpressionPanel({ chat }: { chat: Chat }) {
  const characters = useApp((s) => s.characters)
  const loadCharacter = useApp((s) => s.loadCharacter)
  const on = useApp((s) => s.settings.showExpressionSprites !== false)
  const show = !useHiddenHere(chat, 'sprites') && on
  const windowSetting = useApp((s) => s.settings.spriteWindowView)
  const avatarSetting = useApp((s) => s.settings.spriteAvatarView)
  const dash = useDashMaybe()
  const phone = useIsMobile()

  const [layout, setLayout] = useState<StageLayout>(() => loadLayout(chat.id, storage()))
  const [forChat, setForChat] = useState(chat.id)
  // a phone: the character the user tapped in the strip, shown in the one window until tapped again
  const [pinned, setPinned] = useState<string | null>(null)
  if (forChat !== chat.id) {
    setForChat(chat.id)
    setLayout(loadLayout(chat.id, storage()))
    setPinned(null)
  }
  const layoutRef = useRef(layout)
  layoutRef.current = layout
  // `transient` = in the middle of a drag or resize: kept on the screen, written when it ends
  const update = useCallback((fn: (l: StageLayout) => StageLayout, transient = false) => {
    const next = fn(layoutRef.current)
    layoutRef.current = next
    setLayout(next)
    if (!transient) saveLayout(chat.id, next, storage())
  }, [chat.id])

  const chatCard = characters.find((c) => c.id === chat.characterId)
  const order = chat.groupSettings?.order
  const members = useMemo(() => stageMembers(chatCard, characters, order), [chatCard, characters, order])
  // a group's members come from the list as summaries until loaded
  useEffect(() => {
    if (!chatCard?.isGroup) return
    for (const id of chatCard.group?.memberIds ?? chatCard.members ?? []) {
      if (characters.find((x) => x.id === id)?.stub) void loadCharacter(id)
    }
  }, [chatCard, characters, loadCharacter])

  // what the Dashboard read about the newest reply is kept for that reply, for its windows and its portrait
  const dashView = dash?.view ?? null
  useEffect(() => {
    const last = [...chat.messages].reverse().find((m) => m.role === 'assistant' && !m.picture)
    const moods = moodsOf(dashView, last)
    if (last && moods) keepMoods(dashView!.key, (last.swipes[last.activeSwipe]?.content ?? '').length, moods)
  }, [dashView, chat.messages])
  const moods = useSpriteMoods((s) => s.byReply)
  const said = useMemo(() => contributions(members, chat.messages), [members, chat.messages])
  const speaker = useMemo(() => speakerOf(members, said), [members, said])
  const usable = !!dash && (dash.status === 'ready' || dash.status === 'empty')
  const presentKey = usable ? (dash?.view?.present ?? []).join('\n') : ''
  const present = useMemo(() => (presentKey ? presentKey.split('\n') : null), [presentKey])
  const scene = useMemo(() => sceneKeys(members, said, present), [members, said, present])
  const view = useMemo(() => resolveWindows(layout, members, speaker, scene), [layout, members, speaker, scene])
  const composer = useComposer(phone)
  // a phone: the places map open over the chat takes the room above the message box
  const mapOpen = usePlaceMapOpen()
  const limit: PhoneLimit | null = phone && composer.top !== null ? { top: composer.logTop, bottom: composer.top } : null

  // who holds which window is kept, so nobody moves while they stay in the scene
  const slotsNow = JSON.stringify(view.slots)
  useEffect(() => {
    if (slotsNow !== JSON.stringify(layoutRef.current.slots)) update((l) => ({ ...l, slots: view.slots }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slotsNow])

  // where the windows sit against the chat text; a phone has no room for the strip, so it shows that choice in front
  const place: StagePlace = phoneVisiblePlace(phone, layout.place)
  useNoteBlocks(on && members.length > 0 ? ['sprites'] : [])
  const strip = place === 'reserve' && show && members.length > 0
  // the strip: as tall as the tallest window that shows, never more than 60% of the chat
  const reserve = !strip ? 0 : Math.min(
    Math.max(0, ...layout.windows.filter((w) => !w.folded && (view.shows[w.id] || !layout.hideEmpty)).map((w) => w.h ?? Math.round(window.innerHeight * 0.42))),
    Math.round(stageArea(chat.id).h * 0.6),
  ) + 8
  const [anchor, setAnchor] = useState<number | null>(null)
  const [, bump] = useState(0)
  useLayoutEffect(() => {
    const root = document.querySelector<HTMLElement>(`[data-chat-id="${CSS.escape(chat.id)}"]`)
    if (!root) return
    root.style.setProperty('--stage-reserve', strip ? `${reserve}px` : '0px')
    // behind the text: the messages get a backing of this strength (globals.css, [data-stage-behind])
    if (place === 'behind' && show && members.length > 0) {
      root.setAttribute('data-stage-behind', '')
      root.style.setProperty('--stage-scrim', `${layout.scrim}%`)
    }
    // the log has shrunk by `reserve`: the strip's bottom edge is where the log would have ended
    const log = root.querySelector('[data-chat-log]')
    setAnchor(strip && log ? Math.round(log.getBoundingClientRect().bottom + reserve) : null)
    return () => {
      root.style.removeProperty('--stage-reserve')
      root.removeAttribute('data-stage-behind')
      root.style.removeProperty('--stage-scrim')
    }
  })
  // the composer grows and the window resizes: the strip follows
  useEffect(() => {
    if (!strip) return
    const log = document.querySelector(`[data-chat-id="${CSS.escape(chat.id)}"] [data-chat-log]`)
    const on = () => bump((n) => n + 1)
    window.addEventListener('resize', on)
    const ro = log && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(on) : null
    if (log && ro) ro.observe(log)
    return () => { window.removeEventListener('resize', on); ro?.disconnect() }
  }, [strip, chat.id])

  // a phone: the window and the chips step aside while a draft is being typed
  if (!show || !members.length || (phone && (composer.typing || mapOpen))) return null

  const moodOf = (m: StageMember, c: Contribution | null): MoodRead | null => (c?.reply ? moodFor(moods[c.reply.key], c.reply.length, m.name) : null)
  const menuFor = (id: string) => (
    <StageMenu chat={chat} layout={layout} members={members} current={id} phone={phone} update={update} area={() => stageArea(chat.id)} />
  )
  const windows = phone ? layout.windows.slice(0, 1) : layout.windows
  const shownKey = (w: StageWindow) => (phone && pinned && members.some((m) => m.key === pinned) ? pinned : view.shows[w.id] ?? null)
  const first = windows[0]
  return (
    <>
      {windows.map((w) => {
        const key = shownKey(w)
        const member = members.find((m) => m.key === key) ?? null
        return (
          <SpriteWindow
            key={w.id}
            chatId={chat.id}
            win={w}
            member={member}
            said={member ? said.get(member.key) ?? null : null}
            outfits={chat.spriteOutfits}
            view={member ? windowView(member, chat.spriteViews, windowSetting) : undefined}
            mood={member ? moodOf(member, said.get(member.key) ?? null) : null}
            hideEmpty={layout.hideEmpty}
            place={place}
            visible={phone ? 100 : layout.visible}
            phone={phone}
            limit={limit}
            anchorBottom={strip ? anchor : null}
            onPatch={(patch, transient) => update((l) => patchWindow(l, w.id, patch), transient)}
            menu={menuFor(w.id)}
          />
        )
      })}
      {phone && first && (
        <CastStrip
          members={members}
          shown={shownKey(first)}
          keys={scene}
          said={said}
          outfits={chat.spriteOutfits}
          view={placeView('avatar', chat.spriteViews, avatarSetting)}
          moodOf={moodOf}
          pinned={pinned}
          bottom={limit ? window.innerHeight - limit.bottom + 6 : null}
          onPin={(k) => setPinned((p) => (p === k ? null : k))}
          onAuto={() => setPinned(null)}
        />
      )}
    </>
  )
}

/**
 * A phone: a row just above the message box with an Auto pill and everyone in the scene as small round pictures.
 * The one in the window has a ring; a tap puts another there and pins them (a pin badge), a tap on the pinned one
 * or on Auto lets the window follow whoever speaks again (Molfar.Vertep#464).
 */
function CastStrip({ members, shown, keys, said, outfits, view, moodOf, pinned, bottom, onPin, onAuto }: {
  members: StageMember[]
  shown: string | null
  keys: string[]
  said: ReadonlyMap<string, Contribution | null>
  outfits: Record<string, string> | undefined
  /** small round pictures: the view of the portraits beside the replies */
  view: SpriteView
  moodOf: (m: StageMember, c: Contribution | null) => MoodRead | null
  pinned: string | null
  /** px from the bottom of the screen; null until the message box is measured */
  bottom: number | null
  onPin: (key: string) => void
  onAuto: () => void
}) {
  const t = useT()
  // in the chat's order, so a chip does not jump under the finger while the scene changes
  const list = members.filter((m) => keys.includes(m.key) || m.key === shown || m.key === pinned)
  if (list.length < 2) return null
  return (
    <div
      data-expression-panel
      className="fixed left-2 z-30 flex max-w-[calc(100vw-1rem)] items-center gap-2 overflow-x-auto py-1"
      style={{ bottom: bottom ?? '5rem' }}
      data-testid="cast-strip"
    >
      <button
        type="button"
        onClick={onAuto}
        aria-pressed={pinned === null}
        aria-label={t('sprites.win.autoAria')}
        title={t('sprites.win.autoAria')}
        data-testid="cast-auto"
        className={cn('h-10 shrink-0 rounded-full border px-3 text-xs font-medium shadow-lg', pinned === null ? 'border-cta/60 bg-[color-mix(in_oklch,var(--cta)_25%,var(--card))] font-semibold text-foreground' : 'border-border/60 bg-card text-foreground')}
      >
        {t('sprites.win.auto')}
      </button>
      {list.map((m) => {
        const sp = memberSprite(m, said.get(m.key) ?? null, outfits, view, moodOf(m, said.get(m.key) ?? null))
        if (!sp) return null
        return (
          <div key={m.key} className="relative shrink-0">
            <button
              type="button"
              onClick={() => onPin(m.key)}
              aria-pressed={pinned === m.key}
              aria-label={pinned === m.key ? t('sprites.win.pinned', { name: m.name }) : t('sprites.win.chip', { name: m.name })}
              title={m.name}
              className={cn('block size-10 overflow-hidden rounded-full border border-border/60 bg-card shadow-lg', shown === m.key && 'ring-2 ring-cta')}
            >
              <img src={sp.sprite.url} alt="" draggable={false} className="size-full object-cover object-top" />
            </button>
            {pinned === m.key && (
              <span className="pointer-events-none absolute -right-0.5 -top-0.5 flex size-4 items-center justify-center rounded-full bg-cta text-cta-foreground" aria-hidden="true">
                <PushPin className="size-2.5" weight="fill" />
              </span>
            )}
          </div>
        )
      })}
    </div>
  )
}

/** The outfit and view pickers at the foot of a sprite window. */
const switchClass = 'pointer-events-auto min-w-0 max-w-full rounded-full border-border/60 bg-background/85 text-xs text-foreground shadow backdrop-blur dark:bg-background/85 dark:hover:bg-background max-md:text-sm max-md:data-[size=default]:h-10'

/**
 * One sprite window: drag it anywhere, resize it from its lower corner, fold it into a small chip (a click on the
 * chip brings it back). A transparent window has no frame and lets clicks through to the chat; it is moved by its
 * grip. A window with nobody to show stays as an empty slot, or disappears when "Hide empty windows" is on.
 */
function SpriteWindow({ chatId, win, member, said, outfits, view, mood, hideEmpty, place, visible, phone, limit, anchorBottom, onPatch, menu }: {
  chatId: string
  win: StageWindow
  member: StageMember | null
  said: Contribution | null
  outfits: Record<string, string> | undefined
  view: SpriteView | undefined
  /** what the Dashboard read about this character in that reply */
  mood: MoodRead | null
  hideEmpty: boolean
  place: StagePlace
  /** percent of each picture that shows from the top (100 = all of it); the window's height is the part that shows */
  visible: number
  /** a phone: the picture lets touches through, the window stands above the message box and wholly on the screen */
  phone: boolean
  /** a phone: the part of the page the window may stand on; null until the message box is measured */
  limit: PhoneLimit | null
  /** in the strip: the page y of its bottom edge; the window stands on it and moves sideways only */
  anchorBottom: number | null
  onPatch: (patch: Partial<Omit<StageWindow, 'id'>>, transient?: boolean) => void
  menu: React.ReactNode
}) {
  const t = useT()
  const setSpriteOutfit = useApp((s) => s.setSpriteOutfit)
  const setSpriteView = useApp((s) => s.setSpriteView)
  const dragRef = useRef<{ dx: number; dy: number; sx: number; sy: number } | null>(null)
  const limitRef = useRef(limit)
  limitRef.current = limit
  const resizeRef = useRef<{ y: number; h: number } | null>(null)
  // set by a drag, read by the click that ends it: pointerup clears dragRef before the browser fires that click
  const movedRef = useRef(false)
  const boxRef = useRef<HTMLDivElement>(null)
  const patchRef = useRef(onPatch)
  patchRef.current = onPatch
  const anchored = anchorBottom !== null
  const anchoredRef = useRef(anchored)
  anchoredRef.current = anchored
  // the sprite URL that finished loading, and the ones that failed. Until its image loads the window is not
  // hit-testable: an invisible box over the lower half of the log swallowed touch scrolling on Chromium, and a
  // sprite that never loads (a dead URL) left it there for good
  const [shown, setShown] = useState<{ url: string; member: string } | null>(null)
  const [brokenUrls, setBrokenUrls] = useState<ReadonlySet<string>>(() => new Set())
  const markBroken = (url: string) => setBrokenUrls((prev) => (prev.has(url) ? prev : new Set(prev).add(url)))

  const picked = useMemo(() => (member ? memberSprite(member, said, outfits, view, mood) : null), [member, said, outfits, view, mood])
  const sprite = picked?.sprite ?? null
  // the picture shown until now stays while the next emotion's one loads (or when that one never comes): a window that
  // vanished at every change of mood blinked, and on a busy engine stood empty for seconds. Never another character's.
  const held = sprite && member && shown?.member === member.key && shown.url !== sprite.url ? shown.url : null
  const failed = !!sprite && brokenUrls.has(sprite.url)

  useEffect(() => {
    // keep the whole box on screen: its own size, not a fixed guess
    const clamp = (p: { x: number; y: number }) => {
      const w = boxRef.current?.offsetWidth ?? 80
      const h = boxRef.current?.offsetHeight ?? 80
      // a phone keeps the whole window on the screen and above the message box
      const lim = limitRef.current
      if (lim) return fitIn(p, { w, h }, limitArea(lim))
      return {
        x: Math.min(Math.max(0, p.x), Math.max(0, window.innerWidth - Math.min(w, 80))),
        y: Math.min(Math.max(0, p.y), Math.max(0, window.innerHeight - Math.min(h, 80))),
      }
    }
    const move = (e: PointerEvent) => {
      if (resizeRef.current) {
        const next = resizeRef.current.h + (e.clientY - resizeRef.current.y)
        patchRef.current({ h: Math.min(maxHeight(), Math.max(MIN_HEIGHT, Math.round(next))) }, true)
        return
      }
      if (!dragRef.current) return
      // a press that wanders a few pixels is still a tap
      if (!movedRef.current && Math.hypot(e.clientX - dragRef.current.sx, e.clientY - dragRef.current.sy) < TAP_SLOP) return
      movedRef.current = true
      const to = clamp({ x: e.clientX - dragRef.current.dx, y: e.clientY - dragRef.current.dy })
      patchRef.current(anchoredRef.current ? { x: to.x } : to, true)
    }
    const up = () => {
      if (resizeRef.current) { resizeRef.current = null; patchRef.current({}); return }
      if (!dragRef.current) return
      dragRef.current = null
      patchRef.current({})
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
  }, [])

  const wanted = win.h ?? Math.round(window.innerHeight * 0.42)
  // a phone: no taller than the room between the messages' top and the message box
  const h = limit ? Math.max(MIN_HEIGHT, Math.min(wanted, limit.bottom - limit.top - 12)) : wanted
  const hasPos = win.x !== null && win.y !== null
  const style: React.CSSProperties = anchored
    ? { top: anchorBottom! - h - 4, bottom: 'auto', ...(win.x !== null ? { left: win.x, right: 'auto' } : { right: '1rem' }) }
    : hasPos
      ? { left: win.x!, top: win.y!, right: 'auto', bottom: 'auto' }
      : limit
        ? { right: '0.5rem', bottom: window.innerHeight - limit.bottom + 6 }
        : { right: '1rem', bottom: '5rem' }
  // a phone: a window that was put somewhere (or whose box grew) is pulled back onto the screen above the message box
  useLayoutEffect(() => {
    if (!limit || anchored || win.x === null || win.y === null) return
    const el = boxRef.current
    if (!el || !el.offsetWidth || !el.offsetHeight) return
    const to = fitIn({ x: win.x, y: win.y }, { w: el.offsetWidth, h: el.offsetHeight }, limitArea(limit))
    if (Math.abs(to.x - win.x) > 1 || Math.abs(to.y - win.y) > 1) patchRef.current(to, true)
  })
  const startDrag = (e: React.PointerEvent) => {
    const r = boxRef.current?.getBoundingClientRect()
    const at = anchored
      ? { x: win.x ?? r?.left ?? e.clientX - 60, y: r?.top ?? e.clientY - 60 }
      : hasPos ? { x: win.x!, y: win.y! } : r ? { x: r.left, y: r.top } : { x: e.clientX - 60, y: e.clientY - 60 }
    if (anchored ? win.x === null : !hasPos) onPatch(anchored ? { x: at.x } : { x: at.x, y: at.y }, true)
    dragRef.current = { dx: e.clientX - at.x, dy: e.clientY - at.y, sx: e.clientX, sy: e.clientY }
    movedRef.current = false
  }
  const setFolded = (v: boolean) => {
    if (v || anchored || !hasPos) { onPatch({ folded: v }); return }
    // unfolding: the window opens where the chip is, pulled back wholly onto the screen (it used to keep the chip's corner and leave it)
    const width = Math.round(h * SPRITE_WIDTH_RATIO * 100 / Math.max(MIN_VISIBLE, visible))
    const area = limit ? limitArea(limit) : { x: 0, y: 0, w: window.innerWidth, h: window.innerHeight }
    onPatch({ folded: false, ...fitIn({ x: win.x!, y: win.y! }, { w: width, h }, area) })
  }
  const transparent = win.transparent

  // nobody to show
  if (!sprite || !member || (failed && !held)) {
    if (hideEmpty || win.folded || (!member && win.who === 'speaker')) return null
    return (
      <div
        ref={boxRef}
        data-expression-panel
        className={cn('group fixed z-30 flex cursor-grab touch-none select-none items-center justify-center rounded-lg border border-dashed border-border bg-card/30 p-2 text-center text-xs text-muted-foreground active:cursor-grabbing', (transparent || phone) && 'pointer-events-none')}
        style={{ ...style, height: h, width: Math.round(h * 0.6) }}
        onPointerDown={transparent || phone ? undefined : startDrag}
        data-testid="sprite-window-empty"
      >
        {t('sprites.win.empty')}
        <WindowControls t={t} grip={transparent || phone} faint={transparent} startDrag={startDrag} menu={menu} onFold={null} onResizeStart={(e) => { resizeRef.current = { y: e.clientY, h } }} onResetSize={() => onPatch({ h: null })} />
      </div>
    )
  }

  const who = picked?.character || member.name
  const label = `${member.name}${picked?.character && picked.character !== member.name ? ` (${picked.character})` : ''}: ${sprite.name}`

  if (win.folded) {
    return (
      <div ref={boxRef} data-expression-panel className="fixed z-30 touch-none select-none" style={style} onPointerDown={startDrag}>
        <button
          type="button"
          onClick={() => { if (movedRef.current) { movedRef.current = false; return } setFolded(false) }}
          className="block overflow-hidden rounded-full border border-border/60 bg-card shadow-lg ring-cta/50 hover:ring-2"
          style={{ width: CHIP, height: CHIP }}
          aria-label={t('u.expressionPanel.showAria', { label })}
          title={t('u.expressionPanel.chipTitle', { label })}
        >
          <img src={sprite.url} alt="" draggable={false} onError={(e) => onImageError(e.currentTarget, () => markBroken(sprite.url))} className="size-full object-cover object-top" />
        </button>
      </div>
    )
  }

  const visibleNow = held !== null || shown?.url === sprite.url
  const behind = place === 'behind'
  // behind the text the picture sits under the chat log, which would cover its buttons: they live in a copy of the
  // box above the log, whose picture is only there to give the box its size. Buttons are then faint and the window
  // is moved by its grip, as a transparent one is.
  const layers: ('single' | 'back' | 'front')[] = behind ? ['back', 'front'] : ['single']
  // a phone's picture never catches a touch: a swipe over it scrolls the chat, the window is moved by its grip
  const loose = transparent || behind || phone
  const cropped = visible < 100
  return (
    <>
      {layers.map((layer) => {
        const picture = layer !== 'front'
        const controls = layer !== 'back'
        return (
          <div
            // the box that holds the buttons keeps its key across modes, so an open menu stays open when the mode changes
            key={layer === 'back' ? 'back' : 'main'}
            ref={controls ? boxRef : undefined}
            data-expression-panel
            data-layer={layer}
            className={cn('group fixed touch-none select-none', layer === 'back' ? 'z-[5]' : 'z-30', loose || layer !== 'single' ? 'pointer-events-none' : 'cursor-grab active:cursor-grabbing')}
            style={{ ...style, visibility: visibleNow ? undefined : 'hidden' }}
            onPointerDown={loose ? undefined : startDrag}
            role={picture ? 'img' : undefined}
            aria-label={picture ? label : undefined}
            title={picture ? (loose ? label : t('u.expressionPanel.dragToMove', { label })) : undefined}
            data-transparent={transparent || undefined}
          >
            <div
              className={cn(!picture && 'invisible', !transparent && 'overflow-hidden rounded-lg border border-border/40 bg-card/60 shadow-lg', transparent && cropped && 'overflow-hidden')}
              style={cropped ? { height: h } : undefined}
            >
              {[held, failed ? null : sprite.url].map((url) => url && (
                <img
                  key={url}
                  src={url}
                  alt={picture && (url === sprite.url || failed) ? `${member.name} ${sprite.name}` : ''}
                  draggable={false}
                  onLoad={(e) => {
                    const img = e.currentTarget
                    // it takes the held picture's place at once; only the first picture fades in
                    if (held) img.style.transition = 'none'
                    img.style.opacity = '1'
                    if (url === sprite.url) setShown({ url, member: member.key })
                  }}
                  onError={(e) => onImageError(e.currentTarget, () => markBroken(url))}
                  style={{ height: Math.round(h * 100 / visible), maxHeight: cropped ? 'none' : '90dvh' }}
                  className={cn('block w-auto max-w-none [opacity:0] transition-opacity duration-200', held && url !== held && 'invisible absolute left-0 top-0', transparent && 'drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]')}
                />
              ))}
            </div>
            {controls && (
              <>
                {/* a press on a switch or in its list must not drag the window */}
                {/* the outfit and the view: each only when this character has more than one; the choice is kept for this chat */}
                {picked && (picked.outfits.length > 1 || picked.views.length > 1) && (
                  <div onPointerDown={(e) => e.stopPropagation()} className="pointer-events-none absolute bottom-1 left-1 flex max-w-[calc(100%-3rem)] flex-wrap gap-1">
                    {picked.outfits.length > 1 && (
                      <Select value={picked.outfit} onValueChange={(v) => { if (v) setSpriteOutfit(chatId, member.outfitKey, v) }}>
                        <SelectTrigger className={cn(switchClass, loose && !phone && 'opacity-60 hover:opacity-100 focus-visible:opacity-100 data-[popup-open]:opacity-100')} aria-label={t('sprites.outfitSwitchAria', { name: who })} title={t('sprites.outfitSwitchAria', { name: who })} data-testid="outfit-switch"><SelectValue /></SelectTrigger>
                        <SelectContent wide>
                          {picked.outfits.map((o) => <SelectItem key={o} value={o}>{o.toLowerCase() === DEFAULT_OUTFIT ? t('sprites.outfitDefault') : o}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    )}
                    {picked.views.length > 1 && (
                      <Select value={picked.view} onValueChange={(v) => setSpriteView(chatId, member.outfitKey, v || null)}>
                        <SelectTrigger className={cn(switchClass, loose && !phone && 'opacity-60 hover:opacity-100 focus-visible:opacity-100 data-[popup-open]:opacity-100')} aria-label={t('sprites.viewSwitchAria', { name: who })} title={t('sprites.viewSwitchAria', { name: who })} data-testid="view-switch"><SelectValue /></SelectTrigger>
                        <SelectContent wide>
                          {picked.views.map((v) => <SelectItem key={v || 'none'} value={v}>{t(`sprites.view.${v || 'none'}` as 'sprites.view.none')}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    )}
                  </div>
                )}
                <WindowControls t={t} grip={loose} faint={loose && !phone} startDrag={startDrag} menu={menu} onFold={() => setFolded(true)} onResizeStart={(e) => { resizeRef.current = { y: e.clientY, h } }} onResetSize={() => onPatch({ h: null })} />
              </>
            )}
          </div>
        )
      })}
    </>
  )
}

/**
 * The buttons on a window: fold (×), settings (gear), resize, and for a transparent window a grip to move it.
 * Always visible on touch screens, on hover elsewhere; a transparent window shows them faintly all the time,
 * since hovering a picture that lets clicks through would not reveal them.
 */
function WindowControls({ t, grip, faint, startDrag, menu, onFold, onResizeStart, onResetSize }: {
  t: ReturnType<typeof useT>
  /** the picture lets touches through, so the window is moved by a grip and its buttons always catch them */
  grip: boolean
  /** the buttons show faintly (a transparent window); false = fully, as on a phone */
  faint: boolean
  startDrag: (e: React.PointerEvent) => void
  menu: React.ReactNode
  onFold: (() => void) | null
  onResizeStart: (e: React.PointerEvent) => void
  onResetSize: () => void
}) {
  const reveal = grip
    ? cn('pointer-events-auto', faint && 'opacity-50 hover:opacity-100 focus-visible:opacity-100 data-[popup-open]:opacity-100')
    : '[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 focus-visible:opacity-100 data-[popup-open]:opacity-100'
  const btn = 'absolute flex size-7 items-center justify-center rounded-full bg-background/85 text-foreground shadow backdrop-blur transition-opacity hover:bg-background max-md:size-10'
  return (
    <>
      {grip && (
        <span
          onPointerDown={(e) => { e.stopPropagation(); startDrag(e) }}
          className={cn(btn, reveal, 'left-1 top-1 cursor-grab touch-none active:cursor-grabbing')}
          role="button"
          aria-label={t('sprites.win.grip')}
          title={t('sprites.win.grip')}
          data-testid="sprite-grip"
        >
          <DotsSixVertical className="size-4" aria-hidden="true" />
        </span>
      )}
      <Popover>
        <PopoverTrigger
          onPointerDown={(e) => e.stopPropagation()}
          // a phone: the gear sits under the grip on the left, so the buttons leave the face of a narrow picture free
          className={cn(btn, reveal, onFold ? 'right-9 top-1' : 'right-1 top-1', 'max-md:left-1 max-md:right-auto max-md:top-12')}
          aria-label={t('sprites.win.menuAria')}
          title={t('sprites.win.menuAria')}
          data-testid="sprite-menu"
        >
          <GearSix className="size-4" aria-hidden="true" />
        </PopoverTrigger>
        <PopoverContent data-stage-menu align="end" className="w-80 max-md:w-[calc(100vw-1.5rem)]">{menu}</PopoverContent>
      </Popover>
      {onFold && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onFold}
          className={cn(btn, reveal, 'right-1 top-1')}
          aria-label={t('u.expressionPanel.foldAria')}
          title={t('u.expressionPanel.foldTitle')}
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      )}
      <span
        onPointerDown={(e) => { e.stopPropagation(); onResizeStart(e) }}
        onDoubleClick={onResetSize}
        className={cn(btn, reveal, 'bottom-1 right-1 cursor-ns-resize touch-none')}
        role="separator"
        aria-orientation="horizontal"
        aria-label={t('u.expressionPanel.resizeAria')}
        title={t('u.expressionPanel.resizeTitle')}
      >
        <ArrowsOutLineVertical className="size-4" aria-hidden="true" />
      </span>
    </>
  )
}

const selectClass = 'min-w-0 flex-1 text-xs max-md:text-sm max-md:data-[size=default]:h-10'
const smallBtn = 'inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-xs text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50 max-md:h-10 max-md:text-sm'

/** The one menu every window's gear opens: all the windows, who each shows, and how they are laid out. */
function StageMenu({ chat, layout, members, current, phone, update, area }: {
  chat: Chat
  layout: StageLayout
  members: StageMember[]
  current: string
  phone: boolean
  update: (fn: (l: StageLayout) => StageLayout) => void
  area: () => Area
}) {
  const t = useT()
  const list = phone ? layout.windows.slice(0, 1) : layout.windows
  const full = layout.windows.length >= MAX_WINDOWS
  const shownPlace = phoneVisiblePlace(phone, layout.place)
  const setSpriteView = useApp((s) => s.setSpriteView)
  const settings = useApp((s) => s.settings)
  const hasViews = members.some((m) => m.card.expressions.some((e) => e.url && viewOf(e)))
  const viewRow = (which: SpritePlace, setting: string | undefined) => (
    <div className="flex items-center gap-2 text-xs">
      <span className="w-24 shrink-0 text-muted-foreground">{t(`sprites.place.${which}`)}</span>
      <Select value={viewOf({ view: chat.spriteViews?.[placeKey(which)] })} onValueChange={(v) => setSpriteView(chat.id, placeKey(which), v || null)}>
        <SelectTrigger className={selectClass} aria-label={t(`sprites.place.${which}`)} data-testid={`stage-view-${which}`}><SelectValue /></SelectTrigger>
        <SelectContent wide>
          <SelectItem value="">{t('sprites.place.asSettings', { view: t(`sprites.view.${viewOf({ view: setting }) || DEFAULT_PLACE_VIEW[which]}`) })}</SelectItem>
          {SPRITE_VIEWS.map((v) => <SelectItem key={v} value={v}>{t(`sprites.view.${v}`)}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  )
  return (
    <div className="flex flex-col gap-2.5" data-testid="stage-menu">
      <div className="flex flex-col gap-0.5">
        <div className="text-sm font-medium">{t('sprites.win.title')}</div>
        <p className="text-xs text-muted-foreground">{t('sprites.win.hint')}</p>
      </div>
      <div className="flex flex-col gap-1.5" data-testid="stage-views">
        <div className="text-xs font-medium">{t('sprites.place.title')}</div>
        {hasViews ? (
          <>
            {!settings.hideAvatars && viewRow('avatar', settings.spriteAvatarView)}
            {viewRow('window', settings.spriteWindowView)}
          </>
        ) : <p className="text-xs text-muted-foreground">{t('sprites.place.none')}</p>}
      </div>
      {!phone && (
        <label className="flex items-center gap-2 text-xs">
          <span className="w-14 shrink-0 text-muted-foreground">{t('sprites.win.visible')}</span>
          <input
            type="range" min={MIN_VISIBLE} max={100} step={5} value={layout.visible}
            onChange={(e) => update((l) => ({ ...l, visible: Number(e.target.value) }))}
            aria-label={t('sprites.win.visible')}
            className="h-8 min-w-0 flex-1 accent-cta max-md:h-10"
            data-testid="stage-visible"
          />
          <span className="w-9 shrink-0 text-right tabular-nums text-muted-foreground">{layout.visible}%</span>
        </label>
      )}
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2 text-xs">
          <span className="w-14 shrink-0 text-muted-foreground">{t('sprites.win.place')}</span>
          <Select value={shownPlace} onValueChange={(v) => update((l) => ({ ...l, place: v as StagePlace }))}>
            <SelectTrigger className={selectClass} aria-label={t('sprites.win.place')} data-testid="stage-place"><SelectValue /></SelectTrigger>
            <SelectContent wide>
              <SelectItem value="front">{t('sprites.win.placeFront')}</SelectItem>
              <SelectItem value="behind">{t('sprites.win.placeBehind')}</SelectItem>
              {!phone && <SelectItem value="reserve">{t('sprites.win.placeReserve')}</SelectItem>}
            </SelectContent>
          </Select>
        </div>
        {shownPlace !== 'front' && <p className="text-xs text-muted-foreground">{t(phone ? 'sprites.win.placeHintPhone' : 'sprites.win.placeHint')}</p>}
        {shownPlace === 'behind' && (
          <label className="flex items-center gap-2 text-xs">
            <span className="w-14 shrink-0 text-muted-foreground">{t('sprites.win.scrim')}</span>
            <input
              type="range" min={0} max={100} step={5} value={layout.scrim}
              onChange={(e) => update((l) => ({ ...l, scrim: Number(e.target.value) }))}
              aria-label={t('sprites.win.scrim')}
              className="h-8 min-w-0 flex-1 accent-cta max-md:h-10"
              data-testid="stage-scrim"
            />
            <span className="w-9 shrink-0 text-right tabular-nums text-muted-foreground">{layout.scrim}%</span>
          </label>
        )}
      </div>
      <div className="flex max-h-64 flex-col gap-2 overflow-y-auto overscroll-contain">
        {list.map((w, i) => (
          <div key={w.id} className={cn('flex flex-col gap-1.5 rounded-md border p-2', w.id === current ? 'border-cta/60 bg-cta/5' : 'border-border')} data-testid="stage-window-row">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium">{t('sprites.win.n', { n: i + 1 })}</span>
              {layout.windows.length > 1 && (
                <button
                  type="button"
                  onClick={() => update((l) => removeWindow(l, w.id))}
                  className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground max-md:size-10"
                  aria-label={t('sprites.win.remove')}
                  title={t('sprites.win.remove')}
                >
                  <Trash className="size-4" aria-hidden="true" />
                </button>
              )}
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="w-14 shrink-0 text-muted-foreground">{t('sprites.win.who')}</span>
              <Select value={w.who === 'speaker' || w.who === 'auto' || members.some((m) => m.key === w.who) ? w.who : 'auto'} onValueChange={(v) => { if (v) update((l) => patchWindow(l, w.id, { who: v })) }}>
                <SelectTrigger className={selectClass} aria-label={t('sprites.win.who')}><SelectValue /></SelectTrigger>
                <SelectContent wide>
                  <SelectItem value="speaker">{t('sprites.win.whoSpeaker')}</SelectItem>
                  <SelectItem value="auto">{t('sprites.win.whoAuto')}</SelectItem>
                  {members.map((m) => <SelectItem key={m.key} value={m.key}>{m.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <label className="flex items-center justify-between gap-2 text-xs">
              <span>{t('sprites.win.transparent')}</span>
              <Switch size="sm" checked={w.transparent} onCheckedChange={(v) => update((l) => patchWindow(l, w.id, { transparent: v }))} aria-label={t('sprites.win.transparent')} />
            </label>
          </div>
        ))}
      </div>
      {phone ? (
        <p className="text-xs text-muted-foreground">{t('sprites.win.phoneNote')}</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={smallBtn} disabled={full} onClick={() => update((l) => addWindow(l, area()))} data-testid="stage-add">
              <Plus className="size-4" aria-hidden="true" /> {t('sprites.win.add')}
            </button>
            {full && <span className="text-xs text-muted-foreground">{t('sprites.win.max', { n: MAX_WINDOWS })}</span>}
          </div>
          {layout.windows.length > 1 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground">{t('sprites.win.arrange')}</span>
              <button type="button" className={smallBtn} onClick={() => update((l) => arrange(l, 'row', area(), l.place === 'reserve' ? 0.36 : 0.5, l.visible))} data-testid="stage-row">{t('sprites.win.row')}</button>
              <button type="button" className={smallBtn} onClick={() => update((l) => arrange(l, 'grid', area(), 0.5, l.visible))} data-testid="stage-grid">{t('sprites.win.grid')}</button>
            </div>
          )}
          <label className="flex items-start justify-between gap-3 text-xs">
            <span className="flex flex-col gap-0.5">
              <span>{t('sprites.win.hideEmpty')}</span>
              <span className="text-muted-foreground">{t('sprites.win.hideEmptyHint')}</span>
            </span>
            <Switch size="sm" checked={layout.hideEmpty} onCheckedChange={(v) => update((l) => ({ ...l, hideEmpty: v }))} aria-label={t('sprites.win.hideEmpty')} />
          </label>
        </>
      )}
      {(layout.windows.length > 1 || layout.windows[0]?.transparent) && (
        <button type="button" className={cn(smallBtn, 'self-start border-transparent bg-transparent text-muted-foreground')} onClick={() => update(() => defaultLayout())}>
          {t('sprites.win.reset')}
        </button>
      )}
    </div>
  )
}
