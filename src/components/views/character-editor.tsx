import { PushPin as TabPin, ArrowsClockwise as RotateTabs } from '@phosphor-icons/react'
import { useLang as useLayoutLang } from '@/components/dashboard/use-lang'

import { useEffect, useMemo, useRef, useState } from 'react'
import { LayoutGrid, LayoutToolbar, useLayoutMode } from '@/components/ui/layout-grid'
import { AddDivider, SortableRow } from '@/components/ui/sortable-row'
import { layoutChanged, remember, useLayoutVersion } from '@/lib/layout-history'
import { Gauge, MagicWand, ArrowLeft, Translate, Star, Chats, Copy, Export, Plus, Trash, ClockCounterClockwise, Palette, Image as ImageIcon, CaretDown, CaretLeft, CaretRight, ClipboardText, Check, X, UserCircle, ListBullets, ChatsCircle, SlidersHorizontal, Sparkle, Brain, BookOpen, Smiley, Images, Code, SpeakerHigh, CircleNotch, TreeStructure, type Icon as PhosphorIcon } from '@phosphor-icons/react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Tabs, TabsContent, tabsListVariants } from '@/components/ui/tabs'
import { useConfirm } from '@/components/ui/confirm'
import { VariantField } from '@/components/character/variant-field'
import { Switch } from '@/components/ui/switch'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Pager, clampPage } from '@/components/ui/pager'
import { Slider } from '@/components/ui/slider'
import { Label } from '@/components/ui/label'
import { FieldDescription } from '@/components/ui/field'
import { FieldTranslateButton } from '@/components/character/field-translate-button'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { CreatorNotesView } from '@/components/character/creator-notes-view'
import { SourceField } from '@/components/character/source-field'
import { loadOwnBooks, useApp } from '@/lib/store'
import { useGuidePlace } from '@/components/guide/place'
import { useBackClose } from '@/hooks/use-back-close'
import { useT } from '@/hooks/use-t'
import type { MsgKey } from '@/lib/i18n'
import { ALL_PANELS, EDITOR_TABS, TAB_PANELS, panelGroup, panelStep, tabOfPanel } from '@/lib/editor-tabs'
import { SoulTab, type SoulStatus } from '@/components/dashboard/soul-tab'
import { MemoryTab } from '@/components/character/memory-tab'
import { ScrollStrip } from '@/components/ui/scroll-strip'
import { cn } from '@/lib/utils'
import { CardKindMenu } from '@/components/dashboard/card-kind'
import { CharacterBooks } from '@/components/character/character-books'
import { ProfileTab } from '@/components/character/profile-tab'
import { WardrobeEditor } from '@/components/character/wardrobe-editor'
import { RelationsTab } from '@/components/character/relations-tab'
import { VoicesEditor } from '@/components/character/voices-editor'
import { SpritesPanel } from '@/components/character/sprites-panel'
import { CardPortraitDialog } from '@/components/portraits/portrait-dialogs'
import { ErrorBoundary } from '@/components/ui/error-boundary'
import { previewPendingTranslation } from '@/lib/card-translate'
import { usePendingTranslations, savePendingTranslation, discardPendingTranslation } from '@/lib/card-translate-store'
import { TranslateMenu } from '@/components/character/translate-menu'
import { useCardDraft, type SideDraft } from '@/components/character/use-card-draft'
import { useCardTasks } from '@/components/character/use-card-tasks'
import { ExamplesFill } from '@/components/character/examples-fill'
import { DraftDialogs } from '@/components/character/draft-dialogs'
import { estimateTokens, formatTokens, uid } from '@/lib/tokens'
import { CardChatsPopover, useCardChats } from '@/components/character/card-chats'
import { characterToExportCard, fileToDataUrl, fetchEdgeVoices, imageAsDataUrl, storeImageAsset } from '@/lib/engine'
import { dominantColor } from '@/lib/image-gen'
import { ImageViewer } from '@/components/ui/image-viewer'
import { speakText, edgeVoiceLabel, ENGINE_VOICES } from '@/lib/tts'
import { buildCardPng, downloadCardPng } from '@/lib/png-card'
import { buildCharx, cardJson } from '@/lib/charx'
import { saveFile } from '@/lib/export'
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { markProfileSections, setMarkProfileSections } from '@/lib/export-prefs'
import { profileOf } from '@/lib/profile'
import type { Character } from '@/lib/types'
import { copyText, DEFAULT_AVATAR } from '@/lib/utils'
import { cardTalkativeness, guessTalkativeness } from '@/lib/talkativeness'
import { TabBlocks, TabWiden, useTabWidth } from '@/components/ui/tab-blocks'

function TokenBadge({ text }: { text: string }) {
  return <Badge variant="outline" className="text-[10px] text-muted-foreground">{formatTokens(estimateTokens(text))} tok</Badge>
}

const TAB_ICONS: Record<string, PhosphorIcon> = {
  core: UserCircle, profile: Smiley, relations: TreeStructure, dialogue: ChatsCircle, advanced: SlidersHorizontal, soul: Sparkle, memory: Brain,
  lorebook: BookOpen, colors: Palette, sprites: Images, gallery: ImageIcon, regex: Code, voice: SpeakerHigh,
  more: ListBullets,
}
/** The tinted border and fill per group: Core sky, Profile emerald, Soul violet, Memory pink, Lorebook amber,
 *  everything else slate. The desktop strip paints all twelve panels with their group's
 *  color; the phone strip paints the six groups the same way. */
const GROUP_TINT: Record<string, string> = {
  core: 'border-sky-500/30 bg-sky-500/10 data-active:bg-sky-500/25',
  profile: 'border-emerald-500/30 bg-emerald-500/10 data-active:bg-emerald-500/25',
  soul: 'border-violet-500/30 bg-violet-500/10 data-active:bg-violet-500/25',
  memory: 'border-pink-500/30 bg-pink-500/10 data-active:bg-pink-500/25',
  lorebook: 'border-amber-500/30 bg-amber-500/10 data-active:bg-amber-500/25',
  more: 'border-slate-500/30 bg-slate-500/10 data-active:bg-slate-500/25',
}
/** Arrow keys move the selection and the focus with it (the tab row is one tab stop, roving). */
function focusTab(list: HTMLElement, key: string) {
  requestAnimationFrame(() => list.querySelector<HTMLElement>(`[data-tab="${key}"]`)?.focus())
}
/** The look of a tab button: the app's own TabsTrigger look plus a tinted border. */
const TAB_BUTTON = 'inline-flex items-center justify-center gap-1.5 rounded-md border px-2.5 text-xs font-medium whitespace-nowrap text-foreground transition-all hover:brightness-125 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-1 focus-visible:outline-ring data-active:shadow-sm'
/** The readable name of one panel: single panels reuse their group label. */
function panelLabel(panel: string, t: (key: MsgKey) => string): string {
  if (panel === 'soul') return t('soul.tab')
  if (panel === 'profile' || panel === 'relations' || panel === 'lorebook' || panel === 'memory') return t(`editor.tab.${panel}` as MsgKey)
  return t(`editor.panel.${panel}` as MsgKey)
}

export function CharacterEditor({ character, onClose }: { character: Character; onClose: () => void }) {
  const t = useT()
  // the open panel (core, dialogue, advanced…); the six tabs are derived from it
  const [tab, setTab] = useState('core')
  const widthKey = 'vertep.layout.v2.character.width.' + tab
  const layoutMode = useLayoutMode('character.' + tab, ['rp.character-editor-tabs', 'vertep.layout.v2.character.header', widthKey])
  const tabWidth = useTabWidth(widthKey)
  const layoutVersion = useLayoutVersion()
  const ukrainian = useLayoutLang() === 'uk'
  const allTabs: string[] = [...ALL_PANELS]
  const [dragTab, setDragTab] = useState('')
  const readTabs = () => {
    const initial = { order: allTabs, pinned: [] as string[], vertical: false }
    try {
      const saved = JSON.parse(localStorage.getItem('rp.character-editor-tabs') || '{}')
      const valid = (v: unknown) => Array.isArray(v) ? v.filter((k): k is string => allTabs.includes(k)) : []
      return { order: [...new Set([...valid(saved.order), ...allTabs])], pinned: valid(saved.pinned), vertical: saved.vertical === true }
    } catch { return initial }
  }
  const [tabPrefs, setTabPrefs] = useState(readTabs)
  // a step back or the factory layout
  useEffect(() => { setTabPrefs(readTabs()) }, [layoutVersion])
  const saveTabs = (next: typeof tabPrefs) => {
    // a drag remembered where it started
    if (!dragTab) remember(layoutMode.id)
    setTabPrefs(next)
    try { localStorage.setItem('rp.character-editor-tabs', JSON.stringify(next)) } catch { /* Session only */ }
    layoutChanged()
  }
  const isPinned = (p: string) => tabPrefs.pinned.includes(p)
  const sorted = [...tabPrefs.order].sort((a,b) => Number(isPinned(b)) - Number(isPinned(a)))
  const orderedGroups = <T extends string,>(groups: readonly T[]) => [...groups].sort((a,b) =>
    sorted.findIndex(p => tabOfPanel(p) === a) - sorted.findIndex(p => tabOfPanel(p) === b))
  const moveTab = (from: string, to: string) => {
    if (!from || !to || from === to || isPinned(from) !== isPinned(to)) return
    const order = [...sorted]
    order.splice(sorted.indexOf(from), 1)
    order.splice(sorted.indexOf(to), 0, from)
    saveTabs({ ...tabPrefs, order })
  }
  const pinTab = (p: string) => saveTabs({ ...tabPrefs, pinned: isPinned(p) ? tabPrefs.pinned.filter(k => k !== p) : [...tabPrefs.pinned, p] })

  // the last panel of the More tab, so that tab opens where the user left it
  const [lastMore, setLastMore] = useState('advanced')
  // the Soul tab stays mounted while hidden: only its own visit counts for the tour
  useGuidePlace('soul', tab === 'soul')
  const [soulStatus, setSoulStatus] = useState<SoulStatus>(null)
  /** Opens a panel: a panel name (a link, the store, an older build) or one of the six
   *  tabs. Panels keep the old names, so anything that asked for an old tab still lands
   *  on the panel it asked for, inside the tab that now holds it. */
  const openPanel = (asked: string | null | undefined) => {
    if (!asked) return
    const group = tabOfPanel(asked)
    if ((EDITOR_TABS as readonly string[]).includes(asked)) {
      if (tabOfPanel(tab) === group) return // the tab is open already: keep the panel
      setTab(group === 'more' ? lastMore : TAB_PANELS[group][0])
      return
    }
    const panel = TAB_PANELS[group].includes(asked) ? asked : TAB_PANELS[group][0]
    setTab(panel)
    if (group === 'more') setLastMore(panel)
  }
  /** A click on one of the twelve desktop buttons: that very panel. (`openPanel('core')` reads the word as the
   *  Core tab and keeps the open panel, so a click on Core while Example dialogue was open did nothing.) */
  const showPanel = (panel: string) => {
    setTab(panel)
    if (tabOfPanel(panel) === 'more') setLastMore(panel)
  }
  // opened on a given tab (the chat's "souls proposed" toast)
  const wantTab = useApp((s) => s.characterEditorTab)
  useEffect(() => {
    if (!wantTab) return
    openPanel(wantTab)
    useApp.setState({ characterEditorTab: null })
  }, [wantTab])
  const updateCharacter = useApp((s) => s.updateCharacter)
  const duplicateCharacter = useApp((s) => s.duplicateCharacter)
  const lorebooks = useApp((s) => s.lorebooks)
  // a translation waiting for Save / Discard: the fields show it, read-only
  const pending = usePendingTranslations((s) => s.byId[character.id])
  const preview = useMemo(
    () => (pending ? previewPendingTranslation(pending, character, lorebooks.find((b) => b.id === pending.bookId && !b.stub)) : null),
    [pending, character, lorebooks],
  )
  // every edit goes to the draft; the card is written once, by Save changes (GitHub #103)
  const tasks = useCardTasks(character.id)
  const [soulSide, setSoulSide] = useState<SideDraft | null>(null)
  const sides = useMemo(() => (soulSide ? [tasks.side, soulSide] : [tasks.side]), [tasks.side, soulSide])
  const draftState = useCardDraft(character, { frozen: !!preview, sides })
  const { up, dirty, dirtyNow, count: changeCount, panels: changedPanelSet, cRef } = draftState
  const c: Character = preview ? { ...draftState.c, ...preview.patch } : draftState.c
  // the phone's back gesture asks about unsaved changes and stays when there are some
  useBackClose(true, () => { onClose(); return dirtyNow() ? false : undefined })
  const regexScripts = useApp((s) => s.regexScripts)
  const startChatAndOpen = useApp((s) => s.startChatAndOpen)
  const [tokenReportOpen, setTokenReportOpen] = useState(false)
  const [versionsOpen, setVersionsOpen] = useState(false)
  const [compareVersion, setCompareVersion] = useState<Character['versions'][number] | null>(null)
  const [lightboxId, setLightboxId] = useState<string | null>(null)
  const [zoom, setZoom] = useState<{ src: string; title: string } | null>(null)
  const [confirm, confirmDialog] = useConfirm()
  const [voiceOptions, setVoiceOptions] = useState<{ value: string; label: string }[]>(
    ENGINE_VOICES.map((v) => ({ value: v, label: v })))
  // galleries and version histories grow for years — both page
  const GALLERY_PAGE = 24
  const [galleryPage, setGalleryPage] = useState(0)
  const safeGalleryPage = clampPage(galleryPage, c.gallery.length, GALLERY_PAGE)
  const pagedGallery = c.gallery.slice(safeGalleryPage * GALLERY_PAGE, safeGalleryPage * GALLERY_PAGE + GALLERY_PAGE)
  const VERSION_PAGE = 20
  const [versionPage, setVersionPage] = useState(0)
  const safeVersionPage = clampPage(versionPage, c.versions.length, VERSION_PAGE)
  const pagedVersions = c.versions.slice(safeVersionPage * VERSION_PAGE, safeVersionPage * VERSION_PAGE + VERSION_PAGE)
  useEffect(() => {
    let alive = true
    void fetchEdgeVoices().then((vs) => {
      if (!alive) return
      setVoiceOptions([
        ...vs.map((v) => ({ value: v, label: edgeVoiceLabel(v) })),
        ...ENGINE_VOICES.map((v) => ({ value: v, label: `${v} (endpoint)` })),
      ])
    })
    return () => { alive = false }
  }, [])
  // "Mark the profile sections" (#105): a choice kept between exports, shown only for a card with a profile
  const [markSections, setMarkSections] = useState(markProfileSections)
  const hasProfile = !!profileOf(character)
  const avatarInput = useRef<HTMLInputElement>(null)
  const [portraitOpen, setPortraitOpen] = useState(false)
  const galleryInput = useRef<HTMLInputElement>(null)

  const exportPng = async () => {
    try {
      const s = savedCard()
      // the card's own book is a summary until loaded: an export without it would lose the book
      const bytes = await buildCardPng(s.avatar || DEFAULT_AVATAR, characterToExportCard(s, await loadOwnBooks([s])))
      downloadCardPng(bytes, s.name)
      toast.success(t('ce.exportedPng', { name: s.name }))
    } catch (e) { toast.error(String((e as Error).message ?? e)) }
  }

  /** Exports and Duplicate work on the card as saved; the editor asks first when there are unsaved changes. */
  const savedCard = (): Character => useApp.getState().characters.find((x) => x.id === character.id) ?? character
  const fileBaseOf = (card: Character) => card.name.replace(/[^\p{L}\p{N}-]+/gu, '_').slice(0, 60) || 'character'
  const exportCharx = async () => {
    try {
      const s = savedCard()
      const bytes = await buildCharx(s, await loadOwnBooks([s]))
      saveFile(new Blob([bytes as BlobPart], { type: 'application/zip' }), `${fileBaseOf(s)}.charx`)
      toast.success(t('ce.exportedCharx', { name: s.name, n: s.expressions.length }))
    } catch (e) { toast.error(String((e as Error).message ?? e)) }
  }
  const exportJson = async () => {
    try {
      const s = savedCard()
      saveFile(new Blob([cardJson(s, await loadOwnBooks([s]))], { type: 'application/json' }), `${fileBaseOf(s)}.json`)
      toast.success(t('ce.exportedJson', { name: s.name }))
    } catch (e) { toast.error(String((e as Error).message ?? e)) }
  }

  const changeAvatar = async (file: File | undefined) => {
    if (!file) return
    try {
      up({ avatar: await fileToDataUrl(file, 512) })
      toast.success(t('ce.avatarUpdated'))
    } catch (e) { toast.error(String((e as Error).message ?? e)) }
  }

  // a drawn or gallery picture is a stored link: the card keeps its own small copy (#541)
  const usePicture = async (url: string, done: string) => {
    try {
      up({ avatar: await imageAsDataUrl(url) })
      toast.success(done)
    } catch (e) { toast.error(String((e as Error).message ?? e)) }
  }

  const addGallery = async (files: FileList | null) => {
    if (!files?.length) return
    // images go to the engine's asset store and the card keeps their URLs (GitHub #17)
    const added: typeof c.gallery = []
    let failed = ''
    for (const file of Array.from(files)) {
      // only images decode here: a video was skipped silently before, now it says so
      if (!file.type.startsWith('image/')) { failed = t('ce.onlyImages', { name: file.name }); continue }
      const caption = file.name.replace(/\.[^.]+$/, '')
      try { added.push({ id: uid('gal'), url: await storeImageAsset(file, 1024, file.name), type: 'image', caption }) } catch (e) { failed = `${file.name}: ${(e as Error).message}` }
    }
    const n = added.length
    if (n) {
      // older items held as data URLs move to the store in the same save
      const kept = await Promise.all(c.gallery.map(async (g) => {
        if (!g.url.startsWith('data:')) return g
        try { return { ...g, url: await storeImageAsset(g.url, 1024, g.caption) } } catch { return g }
      }))
      up({ gallery: [...kept, ...added] })
      toast.success(t('ce.added', { n }))
    }
    if (failed) toast.error(t('ce.notAdded', { why: failed }))
  }

  const lightboxIndex = c.gallery.findIndex((g) => g.id === lightboxId)
  const lightboxItem = lightboxIndex >= 0 ? c.gallery[lightboxIndex]! : null
  const totalTokens = estimateTokens(c.description + c.personality + c.scenario + c.firstMessage + c.exampleDialogue + c.systemPromptOverride + c.postHistoryInstructions)
  const permanentTokens = estimateTokens(c.description + c.personality)
  // its own chats and the group chats it is in: the same list the popover shows and the Chats filter keeps
  const chatCount = useCardChats(c.id).length

  return (
    <div className="flex h-full min-h-0 flex-col">
      {pending && (
        <div role="status" className="flex flex-wrap items-center gap-2 border-b border-sky-500/40 bg-sky-500/10 px-4 py-2 text-sm" data-testid="translation-banner">
          <Translate className="size-4 shrink-0 text-sky-600 dark:text-sky-300" aria-hidden="true" />
          <span className="min-w-0 flex-1 font-medium">{t('tr.banner', { target: pending.meta.target })}</span>
          <Button size="sm" className="h-7" onClick={() => savePendingTranslation(character.id, character.name)}>{t('tr.save')}</Button>
          <Button size="sm" variant="outline" className="h-7" onClick={() => discardPendingTranslation(character.id)}>{t('tr.discard')}</Button>
        </div>
      )}
      {/* header + tab strip scroll WITH the tab content (mobile keyboard room) */}
      <ImageViewer src={zoom?.src ?? null} title={zoom?.title ?? ''} onClose={() => setZoom(null)} />
      <Tabs value={tab} className="flex min-h-0 flex-1 flex-col">
        <ScrollArea className="min-h-0 flex-1">
      <header className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2">
        <Button variant="ghost" size="sm" onClick={onClose} aria-label={t('editor.backToCharacters')}>
          <ArrowLeft className="size-4" aria-hidden="true" />
        </Button>
        <img src={c.avatar || DEFAULT_AVATAR} alt="" className="size-8 rounded-md object-cover" />
        <h1 className="text-sm font-semibold max-md:min-w-0 max-md:flex-1 max-md:truncate" style={{ color: c.colors.name || undefined }}>{c.name}</h1>
        {!c.isGroup && <CardKindMenu c={character} />}
        <span role="status" aria-live="polite" className="ml-auto flex min-w-16 items-center justify-end gap-1 text-[11px] text-muted-foreground max-md:sr-only" data-testid="draft-state">
          {dirty
            ? <span className="flex items-center gap-1 font-medium text-amber-700 dark:text-amber-300"><span className="size-1.5 rounded-full bg-amber-500" aria-hidden="true" />{t('cd.unsaved')} ({changeCount})</span>
            : draftState.savedFlash && !preview && <><Check className="size-3.5 text-primary" aria-hidden="true" />{t('cd.saved')}</>}
        </span>
        <LayoutToolbar mode={layoutMode} className="max-md:w-full max-md:justify-start">
          <AddDivider id="character.header" scope={layoutMode.id} line={1} />
        </LayoutToolbar>
        {/* phone: the three counts are one line, the tools one row under it, so the header is three rows, not a pile of chips */}
        <div className="grid basis-full grid-cols-3 gap-2 md:hidden max-md:order-1" data-testid="card-facts">
          <div className="flex min-w-0 flex-col rounded-lg border border-sky-500/40 bg-sky-500/10 px-2.5 py-1.5" title={t('editor.chipTokensTitle')}>
            <span className="truncate text-[11px] text-muted-foreground">{t('editor.chipTokens')}</span>
            <span className="text-sm font-semibold tabular-nums">{formatTokens(totalTokens)}</span>
          </div>
          <div className="flex min-w-0 flex-col rounded-lg border border-violet-500/40 bg-violet-500/10 px-2.5 py-1.5" title={t('editor.chipPermanentTitle')}>
            <span className="truncate text-[11px] text-muted-foreground">{t('editor.chipPermanent')}</span>
            <span className="text-sm font-semibold tabular-nums">{formatTokens(permanentTokens)}</span>
          </div>
          <CardChatsPopover characterId={c.id} name={c.name} trigger={
          <button
            type="button"
            disabled={chatCount === 0}
            aria-label={t('editor.chipChatsAria', { name: c.name, n: chatCount })}
            className="flex min-h-10 min-w-0 items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/60 disabled:opacity-60"
          >
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-[11px] text-muted-foreground">{t(chatCount === 1 ? 'editor.chipChat' : 'editor.chipChats')}</span>
              <span className="text-sm font-semibold tabular-nums">{chatCount}</span>
            </span>
            {chatCount > 0 && <CaretRight className="size-4 shrink-0 text-emerald-600 dark:text-emerald-300" aria-hidden="true" />}
          </button>} />
        </div>
        {/* two lines the player arranges freely: the card's facts, then its tools. On a phone they are one
            scrolling row under the counts. */}
        <div className="flex min-w-0 basis-full flex-col gap-1.5 max-md:order-2 max-md:flex-row max-md:items-center max-md:overflow-x-auto">
          <SortableRow free lines={3} id="character.header" scope={layoutMode.id} editing={layoutMode.editing}
            lineClass="flex min-w-0 flex-wrap items-center justify-end gap-1.5 empty:hidden max-md:contents" items={[
            { id: 'facts.tokens', label: t('editor.chipTokens'), line: 0, wideOnly: true, node: (
              <Badge variant="secondary" title={t('editor.chipTokensTitle')} className="max-md:hidden">{t('editor.chipTokensCount', { n: formatTokens(totalTokens) })}</Badge>
            ) },
            { id: 'facts.permanent', label: t('editor.chipPermanent'), line: 0, wideOnly: true, node: (
              <Badge variant="outline" title={t('editor.chipPermanentTitle')} className="max-md:hidden">{t('editor.chipPermanentTokens', { n: formatTokens(permanentTokens) })}</Badge>
            ) },
            { id: 'facts.chats', label: t('editor.chipChats'), line: 0, wideOnly: true, node: (
              <CardChatsPopover characterId={c.id} name={c.name} trigger={
              <button
          type="button"
          disabled={chatCount === 0}
          title={t('editor.chipChatsTitle')}
          aria-label={t('editor.chipChatsAria', { name: c.name, n: chatCount })}
          className="rounded-4xl outline-none focus-visible:ring-2 focus-visible:ring-ring/60 max-md:hidden"
         
        >
          <Badge variant="outline" className="font-semibold hover:bg-muted">{t('editor.chipChatsCount', { n: chatCount })}</Badge>
        </button>} />
            ) },
            // the id is the card's folder: what to give Molfar so it edits this card and not one with a similar name
            { id: 'facts.id', label: t('editor.copyId'), line: 0, node: (
              <button
          type="button"
          onClick={() => {
            // the app runs in a sandboxed frame where the clipboard API is refused: copyText falls back
            void copyText(c.id).then((ok) => (ok ? toast.success(t('editor.idCopied', { id: c.id })) : toast.error(t('msg.copyFailed'))))
          }}
          title={t('editor.copyId')}
          aria-label={t('editor.copyId')}
          className="inline-flex max-w-48 items-center gap-1 rounded-md border border-border px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground max-md:order-2 max-md:size-10 max-md:max-w-none max-md:shrink-0 max-md:justify-center max-md:border-0"
        >
          <span className="truncate max-md:sr-only">{c.id}</span>
          <ClipboardText className="size-3 shrink-0" aria-hidden="true" />
        </button>
            ) },
            { id: 'favorite', label: t('editor.favoriteShort'), line: 1, node: (
              <Button variant="ghost" size="sm" className="max-md:size-10 max-md:shrink-0 max-md:px-0" onClick={() => updateCharacter(c.id, { favorite: !character.favorite })} aria-pressed={character.favorite} aria-label={t(character.favorite ? 'editor.unfavorite' : 'editor.favorite')} title={t(character.favorite ? 'editor.unfavorite' : 'editor.favorite')}>
              <Star weight={character.favorite ? 'fill' : 'regular'} className={character.favorite ? 'size-4 text-primary' : 'size-4'} aria-hidden="true" />
              <span className="hidden lg:inline">{t('editor.favoriteShort')}</span>
            </Button>
            ) },
            { id: 'translate', label: 'translate', line: 1, node: !c.isGroup && <TranslateMenu c={character} blocked={dirty} /> },
            { id: 'versions', label: t('editor.versions'), line: 1, node: (
              <Button variant="ghost" size="sm" className="max-md:size-10 max-md:shrink-0 max-md:px-0" onClick={() => setVersionsOpen(true)} aria-label={t('editor.versions')} title={t('editor.versions')}>
              <ClockCounterClockwise className="size-4" aria-hidden="true" />
              <span className="hidden lg:inline">{t('editor.versionsShort')}</span>
            </Button>
            ) },
            { id: 'tokens', label: t('ce.tokenReport'), line: 1, node: (
              <Button variant="ghost" size="sm" className="max-md:size-10 max-md:shrink-0 max-md:px-0" onClick={() => setTokenReportOpen(true)} aria-label={t('ce.tokenReport')} title={t('ce.tokenReport')}>
              <Gauge className="size-4 md:hidden" aria-hidden="true" />
              <span className="max-md:hidden">{t('ce.tokenReport')}</span>
            </Button>
            ) },
            { id: 'duplicate', label: t('editor.duplicate'), line: 1, node: !c.isGroup && (
              <Button variant="ghost" size="sm" className="max-md:size-10 max-md:shrink-0 max-md:px-0" onClick={() => draftState.withSavedCard(t('cd.act.duplicate'), () => { duplicateCharacter(c.id); toast.success(t('ce.duplicated')) })} aria-label={t('editor.duplicate')} title={t('editor.duplicate')}>
                <Copy className="size-4" aria-hidden="true" />
                <span className="hidden lg:inline">{t('editor.duplicateShort')}</span>
              </Button>
            ) },
            { id: 'export', label: t('editor.export'), line: 1, node: !c.isGroup && (
              <DropdownMenu>
                <DropdownMenuTrigger render={
                  <Button variant="ghost" size="sm" className="max-md:size-10 max-md:shrink-0 max-md:px-0" aria-label={t('editor.export')} title={t('editor.export')}>
                    <Export className="size-4" aria-hidden="true" />
                    <span className="hidden lg:inline">{t('editor.exportShort')}</span>
                  </Button>
                } />
                <DropdownMenuContent align="end" className="w-64">
                  {hasProfile && (
                    <>
                      <DropdownMenuCheckboxItem checked={markSections} onCheckedChange={(v) => { setMarkSections(v); setMarkProfileSections(v) }} title={t('ex.markSectionsTip')}>
                        {t('ex.markSections')}
                      </DropdownMenuCheckboxItem>
                      <DropdownMenuSeparator />
                    </>
                  )}
                  <DropdownMenuItem onClick={() => draftState.withSavedCard(t('cd.act.export'), () => void exportPng())} className="flex-col items-start gap-0">
                    <span>{t('ce.exp.png')}</span>
                    <span className="text-xs text-muted-foreground">{t('ce.exp.pngHint')}</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => draftState.withSavedCard(t('cd.act.export'), () => void exportCharx())} className="flex-col items-start gap-0">
                    <span>{t('ce.exp.charx')}</span>
                    <span className="text-xs text-muted-foreground">{t('ce.exp.charxHint')}</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => draftState.withSavedCard(t('cd.act.export'), () => void exportJson())} className="flex-col items-start gap-0">
                    <span>{t('ce.exp.json')}</span>
                    <span className="text-xs text-muted-foreground">{t('ce.exp.jsonHint')}</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) },
            { id: 'chat', label: t('ce.chat'), line: 1, node: (
              <Button size="sm" variant={dirty ? 'outline' : 'default'} className="max-md:h-10 max-md:shrink-0" onClick={() => { void startChatAndOpen(c.id) }}>
          <Chats className="size-4" aria-hidden="true" />{t('ce.chat')}
        </Button>
            ) },
          ]} />
        </div>
      </header>

        {layoutMode.editing && <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2 text-xs" data-testid="edit-panel-tabs">
          <Button type="button" size="sm" variant="outline" className="max-md:hidden" onClick={() => saveTabs({ ...tabPrefs, vertical: !tabPrefs.vertical })}>
            <RotateTabs />{tabPrefs.vertical ? (ukrainian ? 'Вкладки зверху' : 'Tabs on top') : (ukrainian ? 'Вкладки збоку' : 'Tabs on side')}
          </Button>
          <span className="text-muted-foreground">{ukrainian ? 'Тягніть вкладки, щоб переставити (або Alt + стрілки).' : 'Drag the tabs to reorder them (or Alt + arrows).'}</span>
          <span className="font-medium">{panelLabel(tab, t)}</span>
          <Button type="button" variant="outline" size="sm" aria-pressed={isPinned(tab)} onClick={() => pinTab(tab)}>
            <TabPin weight={isPinned(tab) ? 'fill' : 'regular'} />
            {isPinned(tab) ? (ukrainian ? 'Відкріпити' : 'Unpin tab') : (ukrainian ? 'Закріпити' : 'Pin tab')}
          </Button>
        </div>}
        <div className={cn('min-w-0', tabPrefs.vertical && 'md:grid md:grid-cols-[12rem_minmax(0,1fr)] md:items-start')}>
        <div className={cn('mt-2 hidden max-w-full md:block', tabPrefs.vertical ? 'px-2' : 'px-4')}>
          {/* Desktop: all twelve panels, wrapping to two rows so every tab fits without
              scrolling. Plain buttons, not Base UI tabs — the panels stay the editor
              Tabs' content. */}
          <div
            data-guide="editor.tabs"
            role="tablist"
            aria-label={t('editor.tabs')}
            onKeyDown={(e) => {
              const shown = sorted.filter((p) => !(c.isGroup && (p === 'profile' || p === 'relations' || p === 'soul' || p === 'memory')))
              const next = panelStep(shown, tab, e.key)
              if (!next) return
              e.preventDefault()
              if (layoutMode.editing && e.altKey) { moveTab(tab, next); return }
              showPanel(next); focusTab(e.currentTarget, next)
            }}
            // the variant's own h-8 would clip the second row and let the panel overlap it: h-auto has to name the same variant to win
            className={cn(tabsListVariants(), 'h-auto w-full flex-wrap items-center gap-1 group-data-horizontal/tabs:h-auto', tabPrefs.vertical && 'w-full flex-col flex-nowrap items-stretch justify-start')}
          >
            {sorted.filter((p) => !(c.isGroup && (p === 'profile' || p === 'relations' || p === 'soul' || p === 'memory'))).map((p) => {
              const Icon = TAB_ICONS[p] ?? UserCircle
              const on = tab === p
              const g = panelGroup(p)
              return (
                <button
                  key={p}
                  type="button"
                  draggable={layoutMode.editing}
                  onDragStart={e => { e.dataTransfer.setData('text/plain', p); remember(layoutMode.id); setDragTab(p) }}
                  onDragEnter={() => { if (layoutMode.editing && dragTab) moveTab(dragTab, p) }}
                  onDragOver={e => { if (layoutMode.editing && dragTab) e.preventDefault() }}
                  onDrop={e => { if (dragTab) { e.preventDefault(); setDragTab('') } }}
                  onDragEnd={() => setDragTab('')}
                  role="tab"
                  data-tab={p}
                  tabIndex={on ? 0 : -1}
                  aria-selected={on}
                  data-active={on || undefined}
                  onClick={() => showPanel(p)}
                  className={cn(
                    TAB_BUTTON,
                    GROUP_TINT[g],
                    'h-8 flex-none', layoutMode.editing && 'cursor-grab',
                    p === 'soul' && soulStatus === 'unrated' && 'outline-1 -outline-offset-1 outline-dashed outline-amber-500',
                  )}
                >
                  <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                  {panelLabel(p, t)}{isPinned(p) && <TabPin weight="fill" className="size-3 text-cta" />}
                  {p === 'soul' && soulStatus === 'unrated' && <span className="ml-1 size-1.5 animate-pulse rounded-full bg-amber-500 motion-reduce:animate-none" role="img" aria-label={t('soul.unratedDot')} title={t('soul.unratedDot')} />}
                  {p === 'soul' && soulStatus === 'pending' && <span className="ml-1 size-1.5 rounded-full bg-amber-500" role="img" aria-label={t('soul.proposalDot')} title={t('soul.proposalDot')} />}
                  {p === 'soul' && soulStatus === 'failed' && <span className="ml-1 size-1.5 rounded-full bg-red-500" role="img" aria-label={t('soul.failedDot')} title={t('soul.failedDot')} />}
                  {changedPanelSet.has(p) && <span className="ml-1 size-1.5 rounded-full bg-amber-500" role="img" aria-label={t('cd.unsavedTab')} title={t('cd.unsavedTab')} data-testid="tab-dot" />}
                </button>
              )
            })}
          </div>
        </div>
        <div className="mt-2 max-w-full md:hidden">
        <ScrollStrip className="px-4">
          {/* Phone: six groups in one row, no icons so they stay short. Groups that hold
              more than one panel open a dropdown — nothing overlaps the content anymore. */}
          <div
            role="tablist"
            aria-label={t('editor.tabs')}
            onKeyDown={(e) => { const next = panelStep(orderedGroups(EDITOR_TABS.filter((p) => !(c.isGroup && (p === 'profile' || p === 'soul' || p === 'memory')))), tabOfPanel(tab), e.key); if (next) { e.preventDefault(); openPanel(next); focusTab(e.currentTarget, next) } }}
            className={cn(tabsListVariants(), 'h-8 w-max max-w-full flex-nowrap items-center gap-1')}
          >
            {orderedGroups(EDITOR_TABS.filter((tabName) => !(c.isGroup && (tabName === 'profile' || tabName === 'soul' || tabName === 'memory')))).map((tabName) => {
              const panels = TAB_PANELS[tabName]
              const on = tabOfPanel(tab) === tabName
              if (panels.length === 1) {
                return (
                  <button
                    key={tabName}
                    type="button"
                    role="tab"
                    data-tab={tabName}
                    tabIndex={on ? 0 : -1}
                    aria-selected={on}
                    data-active={on || undefined}
                    onClick={() => openPanel(tabName)}
                    className={cn(TAB_BUTTON, GROUP_TINT[tabName], 'h-[calc(100%-1px)] flex-none gap-1 px-1.5')}
                  >
                    {t(`editor.tab.${tabName}` as MsgKey)}
                    {tabName === 'soul' && soulStatus === 'unrated' && <span className="ml-1 size-1.5 animate-pulse rounded-full bg-amber-500 motion-reduce:animate-none" role="img" aria-label={t('soul.unratedDot')} title={t('soul.unratedDot')} />}
                    {tabName === 'soul' && soulStatus === 'pending' && <span className="ml-1 size-1.5 rounded-full bg-amber-500" role="img" aria-label={t('soul.proposalDot')} title={t('soul.proposalDot')} />}
                    {tabName === 'soul' && soulStatus === 'failed' && <span className="ml-1 size-1.5 rounded-full bg-red-500" role="img" aria-label={t('soul.failedDot')} title={t('soul.failedDot')} />}
                    {TAB_PANELS[tabName].some((q) => changedPanelSet.has(q)) && <span className="ml-1 size-1.5 rounded-full bg-amber-500" role="img" aria-label={t('cd.unsavedTab')} title={t('cd.unsavedTab')} data-testid="tab-dot" />}
                  </button>
                )
              }
              return (
                <DropdownMenu key={tabName}>
                  <DropdownMenuTrigger render={
                    <button
                      type="button"
                      role="tab"
                      data-tab={tabName}
                      tabIndex={on ? 0 : -1}
                      aria-selected={on}
                      data-active={on || undefined}
                      aria-haspopup="menu"
                      className={cn(TAB_BUTTON, GROUP_TINT[tabName], 'h-[calc(100%-1px)] flex-none gap-1 px-1.5')}
                    >
                      {t(`editor.tab.${tabName}` as MsgKey)}
                      {TAB_PANELS[tabName].some((q) => changedPanelSet.has(q)) && <span className="ml-1 size-1.5 rounded-full bg-amber-500" role="img" aria-label={t('cd.unsavedTab')} title={t('cd.unsavedTab')} data-testid="tab-dot" />}
                      <CaretDown className="size-3 shrink-0 opacity-70" aria-hidden="true" />
                    </button>
                  } />
                  <DropdownMenuContent align="start">
                    {panels.map((p) => {
                      const Icon = TAB_ICONS[p] ?? UserCircle
                      const active = tab === p
                      return (
                        <DropdownMenuItem key={p} onClick={() => showPanel(p)} className="gap-2">
                          <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                          <span>{panelLabel(p, t)}</span>
                          {changedPanelSet.has(p) && <span className="ml-1 size-1.5 rounded-full bg-amber-500" role="img" aria-label={t('cd.unsavedTab')} title={t('cd.unsavedTab')} data-testid="tab-dot" />}
                          {active && <Check className="ml-auto size-3.5" aria-hidden="true" />}
                        </DropdownMenuItem>
                      )
                    })}
                  </DropdownMenuContent>
                </DropdownMenu>
              )
            })}
          </div>
        </ScrollStrip>
        </div>
          <fieldset ref={tabWidth.ref} disabled={!!preview} style={tabWidth.style} className={`mx-auto flex w-full min-w-0 flex-col gap-4 border-0 p-4 ${tab === 'core' ? 'max-w-6xl' : tab === 'soul' ? 'max-w-5xl' : 'max-w-3xl'} ${preview ? 'bg-sky-500/5 ring-1 ring-sky-500/40' : ''}`}>
          <TabWiden.Provider value={tabWidth.widen}>
            <TabsContent value="core">
              {!c.isGroup && <div className="mb-4"><CreatorNotesView key={c.id} id={c.id} notes={c.creatorNotes} multilingual={c.creatorNotesMultilingual} creator={c.creator} /></div>}
              <LayoutGrid mode={layoutMode} onWiden={tabWidth.widen} widenRight items={[
                { id: 'portrait', label: ukrainian ? 'Портрет' : 'Portrait', span: 1, content: (
                  <div className="flex flex-col items-center gap-2">
                    <input ref={avatarInput} type="file" accept="image/*" className="hidden" onChange={(e) => { void changeAvatar(e.target.files?.[0]); e.target.value = '' }} />
                    {c.avatar ? <button type="button" onClick={() => setZoom({ src: c.avatar, title: t('ce.portraitOf', { name: c.name }) })} className="cursor-zoom-in rounded-lg" aria-label={t('ce.openPortrait')}><img src={c.avatar} alt={t('ce.avatarAlt', { name: c.name })} className="size-20 rounded-lg object-cover sm:size-28" /></button> : <img src={DEFAULT_AVATAR} alt={t('ce.avatarAlt', { name: c.name })} className="size-20 rounded-lg object-cover sm:size-28" />}
                    <Button variant="outline" size="sm" className="text-xs max-md:h-10" onClick={() => avatarInput.current?.click()}>{t('ce.change')}</Button>
                    <Button variant="ghost" size="sm" className="text-xs max-md:h-10" onClick={() => setPortraitOpen(true)} data-testid="draw-card-portrait"><MagicWand className="size-3.5" aria-hidden="true" />{t('ce.draw')}</Button>
                  </div>
                ) },
                { id: 'name-tags', label: t('ce.characterName'), span: 3, content: (
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-col gap-1"><Label className="flex items-center gap-2 text-xs">{t('ce.name')} <TokenBadge text={c.name} /></Label><Input value={c.name} onChange={(e) => up({ name: e.target.value })} aria-label={t('ce.characterName')} /></div>
                    {!c.isGroup && (
                      <div className="flex flex-col gap-1" data-guide="card-nickname">
                        <Label className="text-xs" htmlFor="ce-nickname">{t('ce.nickname')}</Label>
                        <Input id="ce-nickname" value={c.nickname ?? ''} placeholder={c.name} onChange={(e) => up({ nickname: e.target.value })} />
                        <p className="text-xs text-muted-foreground">{t('ce.nicknameHint')}</p>
                      </div>
                    )}
                    <div className="flex flex-col gap-1"><Label className="text-xs">{t('ce.tagsLabel')}</Label><Input value={c.tags.join(', ')} onChange={(e) => up({ tags: e.target.value.split(',').map((t) => t.trim()).filter(Boolean) })} aria-label={t('ce.tags')} /></div>
                  </div>
                ) },
                { id: 'description', label: t('ce.description'), content: (<VariantField
                label={t('ce.description')}
                value={c.description}
                onChange={(v) => up({ description: v })}
                variants={c.descVariants}
                onVariantsChange={(descVariants) => up({ descVariants })}
                rows={5}
                translate
              />) },
                { id: 'messages', label: t('ce.firstMessage'), content: (<>
<Field label={t('ce.firstMessage')} value={c.firstMessage} onChange={(v) => up({ firstMessage: v })} rows={4} translate />
              <div className="flex flex-col gap-2">
                <Label className="text-xs">{t('ce.altGreetings')} <span className="text-muted-foreground">{t('ce.altGreetingsHint')}</span></Label>
                {c.altGreetings.map((g, i) => (
                  <div key={i} className="flex gap-2">
                    <Textarea value={g} rows={2} onChange={(e) => up({ altGreetings: c.altGreetings.map((x, j) => j === i ? e.target.value : x) })} aria-label={t('ce.altGreeting', { n: i + 1 })} className="text-sm" />
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <Button variant="ghost" size="sm" onClick={() => up({ altGreetings: c.altGreetings.filter((_, j) => j !== i) })} aria-label={t('ce.deleteGreeting', { n: i + 1 })}>
                        <Trash className="size-4" aria-hidden="true" />
                      </Button>
                      <FieldTranslateButton label={t('ce.altGreeting', { n: i + 1 })} value={g} onChange={(v) => up({ altGreetings: cRef.current.altGreetings.map((x, j) => j === i ? v : x) })} />
                    </div>
                  </div>
                ))}
                <Button variant="outline" size="sm" className="w-fit" onClick={() => up({ altGreetings: [...c.altGreetings, ''] })}>
                  <Plus className="size-4" aria-hidden="true" />{t('ce.addGreeting')}
                </Button>
              </div>
              <div className="flex flex-col gap-2">
                <Label className="text-xs">{t('ce.groupGreetings')} <span className="text-muted-foreground">{t('ce.groupGreetingsHint')}</span></Label>
                {c.groupGreetings.map((g, i) => (
                  <div key={i} className="flex gap-2">
                    <Textarea value={g} rows={2} onChange={(e) => up({ groupGreetings: c.groupGreetings.map((x, j) => j === i ? e.target.value : x) })} aria-label={t('ce.groupGreeting', { n: i + 1 })} className="text-sm" />
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <Button variant="ghost" size="sm" onClick={() => up({ groupGreetings: c.groupGreetings.filter((_, j) => j !== i) })} aria-label={t('ce.deleteGroupGreeting', { n: i + 1 })}>
                        <Trash className="size-4" aria-hidden="true" />
                      </Button>
                      <FieldTranslateButton label={t('ce.groupGreeting', { n: i + 1 })} value={g} onChange={(v) => up({ groupGreetings: cRef.current.groupGreetings.map((x, j) => j === i ? v : x) })} />
                    </div>
                  </div>
                ))}
                <Button variant="outline" size="sm" className="w-fit" onClick={() => up({ groupGreetings: [...c.groupGreetings, ''] })}>
                  <Plus className="size-4" aria-hidden="true" />{t('ce.addGroupGreeting')}
                </Button>
              </div>
                </>) },
              ]} />
            </TabsContent>

            {!c.isGroup && (
              <TabsContent value="profile" className="flex flex-col gap-4">
                <ErrorBoundary resetKey={c.id} what="The profile">
                  <ProfileTab layout={layoutMode} c={c} up={up} tasks={tasks} onOpenRelations={() => showPanel('relations')} onOpenMemory={() => showPanel('memory')} />
                </ErrorBoundary>
                <ErrorBoundary resetKey={c.id} what="The wardrobe">
                  <TabBlocks mode={layoutMode} items={[{ id: 'wardrobe', label: t('ce.wardrobe.title'), content: <WardrobeEditor c={c} up={up} /> }]} />
                </ErrorBoundary>
              </TabsContent>
            )}

            {!c.isGroup && (
              <TabsContent value="relations" className="flex flex-col gap-4">
                <ErrorBoundary resetKey={c.id} what="The relations">
                  <RelationsTab layout={layoutMode} c={c} up={up} tasks={tasks} onOpenProfile={() => showPanel('profile')} />
                </ErrorBoundary>
              </TabsContent>
            )}

            <TabsContent value="dialogue">
              <TabBlocks mode={layoutMode} items={[{ id: 'example', label: t('ce.exampleDialogue'), content: (
                <div className="flex flex-col gap-3">
                  <Field label={t('ce.exampleDialogue')} hint={t('ce.exampleDialogueHint')} value={c.exampleDialogue} onChange={(v) => up({ exampleDialogue: v })} rows={12} mono translate />
                  {!c.isGroup && !preview && <ExamplesFill key={c.id} c={c} up={up} latest={() => cRef.current.exampleDialogue} tasks={tasks} />}
                </div>
              ) }]} />
            </TabsContent>

            <TabsContent value="advanced" className="flex flex-col gap-4">
              <TabBlocks mode={layoutMode} items={[
                { id: 'systemOverride', label: t('ce.systemOverride'), content: (
              <Field label={t('ce.systemOverride')} description={t('ce.systemOverrideHint')} value={c.systemPromptOverride} onChange={(v) => up({ systemPromptOverride: v })} rows={3} />
                ) },
                { id: 'postHistory', label: t('ce.postHistory'), content: (
              <Field label={t('ce.postHistory')} description={t('ce.postHistoryHint')} value={c.postHistoryInstructions} onChange={(v) => up({ postHistoryInstructions: v })} rows={3} />
                ) },
                { id: 'depth', label: t('ce.depthPrompt'), content: (
              <div className="grid gap-3 sm:grid-cols-[1fr_100px_140px]">
                <Field label={t('ce.depthPrompt')} description={t('ce.depthPromptHint')} value={c.depthPrompt.text} onChange={(v) => up({ depthPrompt: { ...c.depthPrompt, text: v } })} rows={2} />
                <div className="flex flex-col gap-1">
                  <Label className="text-xs">{t('ce.atDepth')}</Label>
                  <Input type="number" value={c.depthPrompt.depth} onChange={(e) => up({ depthPrompt: { ...c.depthPrompt, depth: Number(e.target.value) } })} aria-label={t('ce.depth')} />
                  <FieldDescription className="text-[11px]">{t('ce.depthHint')}</FieldDescription>
                </div>
                <div className="flex flex-col gap-1">
                  <Label className="text-xs">{t('ce.role')}</Label>
                  <Select value={c.depthPrompt.role} onValueChange={(v) => up({ depthPrompt: { ...c.depthPrompt, role: v as never } })}>
                    <SelectTrigger aria-label={t('ce.depthRole')}><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="system">system</SelectItem>
                      <SelectItem value="user">user</SelectItem>
                      <SelectItem value="assistant">assistant</SelectItem>
                    </SelectContent>
                  </Select>
                  <FieldDescription className="text-[11px]">{t('ce.roleHint')}</FieldDescription>
                </div>
              </div>
                ) },
                { id: 'scenario', label: t('ce.scenario'), content: (
              <VariantField
                label={t('ce.scenario')}
                hint={t('ce.scenarioHint')}
                value={c.scenario}
                onChange={(v) => up({ scenario: v })}
                variants={c.scenarioVariants}
                onVariantsChange={(scenarioVariants) => up({ scenarioVariants })}
                rows={2}
                translate
              />
                ) },
                { id: 'personality', label: t('ce.personality'), content: (
              <VariantField
                label={t('ce.personality')}
                hint={t('ce.personalityHint')}
                value={c.personality}
                onChange={(v) => up({ personality: v })}
                variants={c.personalityVariants}
                onVariantsChange={(personalityVariants) => up({ personalityVariants })}
                rows={2}
                translate
              />
                ) },
                { id: 'notes', label: t('ce.creatorNotes'), content: (
              <div className="flex flex-col gap-1">
                <Textarea value={c.creatorNotes} rows={4} onChange={(e) => up({ creatorNotes: e.target.value })} aria-label={t('ce.creatorNotes')} className="text-sm" />
                <p className="text-xs text-muted-foreground">{t('ce.creatorNotesHint')}</p>
              </div>
                ) },
                { id: 'talk', label: ukrainian ? 'Балакучість' : 'Talkativeness', content: (
              <TalkativenessField
                value={(c.cardExtras?.extensions as { talkativeness?: unknown } | undefined)?.talkativeness}
                guessFrom={`${c.description}\n${c.personality}`}
                onChange={(v) => up({ cardExtras: { ...c.cardExtras, extensions: { ...(c.cardExtras?.extensions as Record<string, unknown> | undefined), talkativeness: String(v) } } })}
              />
                ) },
                { id: 'creator', label: t('ce.creator'), content: (
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <Label className="text-xs">{t('ce.creator')}</Label>
                  <Input value={c.creator} onChange={(e) => up({ creator: e.target.value })} aria-label={t('ce.creator')} />
                </div>
                <div className="flex flex-col gap-1">
                  <Label className="text-xs">{t('ce.version')}</Label>
                  <Input value={c.version} onChange={(e) => up({ version: e.target.value })} aria-label={t('ce.version')} />
                </div>
                <SourceField value={c.source ?? []} onChange={(source) => up({ source })} />
              </div>
                ) },
              ]} />
            </TabsContent>

            {/* stays mounted behind the other tabs: an unsaved working copy must not vanish on a tab switch */}
            {!c.isGroup && (
              <TabsContent value="soul" keepMounted className="min-w-0">
                <ErrorBoundary resetKey={c.id} what="The soul">
                  <SoulTab layout={tab === 'soul' ? layoutMode : { ...layoutMode, id: 'character.soul', editing: false }} key={c.id} c={character} tasks={tasks} active={tab === 'soul'} onStatus={setSoulStatus} onSide={setSoulSide} />
                </ErrorBoundary>
              </TabsContent>
            )}

            {!c.isGroup && (
              <TabsContent value="memory" className="flex flex-col gap-4">
                <ErrorBoundary resetKey={c.id} what="The memory">
                  <MemoryTab key={c.id} c={c} layout={layoutMode} />
                </ErrorBoundary>
              </TabsContent>
            )}

            <TabsContent value="lorebook" className="flex flex-col gap-3">
              <TabBlocks mode={layoutMode} items={[{ id: 'books', label: t('lore.cb.title'), content: <CharacterBooks c={c} /> }]} />
            </TabsContent>

            <TabsContent value="colors" className="flex flex-col gap-3">
              <TabBlocks mode={layoutMode} items={[
                { id: 'css', label: t('ce.css'), content: (
              <div className="flex flex-col gap-1.5">
                <Label className="text-xs">{t('ce.css')}</Label>
                <Textarea
                  value={c.css}
                  onChange={(e) => up({ css: e.target.value })}
                  placeholder={'.mes_text q { color: #ffb454; }\n.mes_text { font-style: italic; }'}
                  className="min-h-24 font-mono text-xs"
                  aria-label={t('ce.css')}
                />
                <p className="text-[11px] text-muted-foreground">
                  {t('ce.cssNote')}{' '}
                  <code className="font-mono">.mes_text</code>.
                </p>
              </div>
                ) },
                { id: 'colors', label: ukrainian ? 'Кольори' : 'Colors', content: (<div className="flex flex-col gap-3">
              {([['name', t('ce.colorName')], ['dialogue', t('ce.colorDialogue')], ['bubble', t('ce.colorBubble')]] as const).map(([key, label]) => (
                <div key={key} className="flex items-center gap-3">
                  <Label className="w-36 text-xs">{label}</Label>
                  <input
                    type="color"
                    value={c.colors[key] || '#888888'}
                    onChange={(e) => up({ colors: { ...c.colors, [key]: e.target.value } })}
                    aria-label={label}
                    className="size-8 cursor-pointer rounded border-0 bg-transparent p-0"
                  />
                  <span className="text-xs text-muted-foreground">{c.colors[key] || t('ce.unset')}</span>
                </div>
              ))}
              <Button variant="outline" size="sm" className="w-fit" onClick={() => {
                void dominantColor(c.avatar || DEFAULT_AVATAR)
                  .then((hex) => { up({ colors: { ...c.colors, name: hex } }); toast.success(t('ce.nameColorSet', { hex })) })
                  .catch((e) => toast.error(String((e as Error).message ?? e)))
              }}>
                <Palette className="size-4" aria-hidden="true" />{t('ce.fromAvatar')}
              </Button>
                </div>) },
                { id: 'voices', label: ukrainian ? 'Голоси' : 'Voices', content: <VoicesEditor voices={c.voices ?? []} onChange={(voices) => up({ voices })} /> },
              ]} />
            </TabsContent>

            <TabsContent value="sprites" className="flex flex-col gap-3">
              <SpritesPanel layout={layoutMode} c={c} up={up} cRef={cRef} />
            </TabsContent>

            <TabsContent value="gallery" className="flex flex-col gap-3">
              <TabBlocks mode={layoutMode} items={[{ id: 'gallery', label: ukrainian ? 'Галерея' : 'Gallery', content: (<div className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                {pagedGallery.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setLightboxId(g.id)}
                    className="group relative aspect-square overflow-hidden rounded-md border border-border transition-opacity hover:opacity-85"
                    aria-label={t('ce.openItem', { name: g.caption || t('ce.galleryItem') })}
                  >
                    {g.type === 'video' ? (
                      <video src={g.url} className="size-full object-cover" muted playsInline />
                    ) : (
                      <img src={g.url} alt={g.caption} className="size-full object-cover" loading="lazy" />
                    )}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => galleryInput.current?.click()}
                  className="flex aspect-square flex-col items-center justify-center gap-1 rounded-md border border-dashed border-border text-xs text-muted-foreground hover:bg-accent/50"
                >
                  <Plus className="size-5" aria-hidden="true" /> {t('ce.add')}
                </button>
              </div>
              <Pager total={c.gallery.length} page={safeGalleryPage} pageSize={GALLERY_PAGE} onPage={setGalleryPage} />
              {c.gallery.length === 0 && (
                <p className="text-xs text-muted-foreground">{t('ce.noGallery')}</p>
              )}
              <input ref={galleryInput} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { void addGallery(e.target.files); e.target.value = '' }} />

              {/* Lightbox: full item + caption + set-as-avatar + delete */}
              <Dialog open={!!lightboxItem} onOpenChange={(o) => !o && setLightboxId(null)}>
                <DialogContent className="max-h-[85dvh] sm:max-w-lg">
                  <DialogHeader>
                    <DialogTitle>{t('ce.lightboxTitle', { caption: lightboxItem?.caption || t('ce.galleryItemTitle'), i: lightboxIndex + 1, n: c.gallery.length })}</DialogTitle>
                  </DialogHeader>
                  {lightboxItem && (
                    <div className="flex flex-col gap-3">
                      <div className="flex items-center justify-center overflow-hidden rounded-md border border-border bg-muted/30">
                        {lightboxItem.type === 'video' ? (
                          <video src={lightboxItem.url} className="max-h-[45dvh] w-full" controls />
                        ) : (
                          <button type="button" onClick={() => setZoom({ src: lightboxItem.url, title: lightboxItem.caption || t('ce.galleryItemTitle') })} className="w-full cursor-zoom-in" aria-label={t('ce.openFull')}>
                            <img src={lightboxItem.url} alt={lightboxItem.caption} className="max-h-[45dvh] w-full object-contain" />
                          </button>
                        )}
                      </div>
                      <Input
                        value={lightboxItem.caption}
                        onChange={(e) => up({ gallery: c.gallery.map((x) => x.id === lightboxItem.id ? { ...x, caption: e.target.value } : x) })}
                        aria-label={t('ce.caption')}
                        placeholder={t('ce.caption')}
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <Button variant="outline" size="sm" disabled={lightboxIndex === 0} onClick={() => setLightboxId(c.gallery[lightboxIndex - 1]!.id)} aria-label={t('ce.prevItem')}>
                          <CaretLeft className="size-4" aria-hidden="true" />
                        </Button>
                        <Button variant="outline" size="sm" disabled={lightboxIndex >= c.gallery.length - 1} onClick={() => setLightboxId(c.gallery[lightboxIndex + 1]!.id)} aria-label={t('ce.nextItem')}>
                          <CaretRight className="size-4" aria-hidden="true" />
                        </Button>
                        {lightboxItem.type === 'image' && (
                          <Button variant="outline" size="sm" onClick={() => void usePicture(lightboxItem.url, t('ce.setAvatar'))}>
                            <ImageIcon className="size-4" aria-hidden="true" /> {t('ce.setAvatar')}
                          </Button>
                        )}
                        <Button
                          variant="ghost" size="sm" className="ml-auto text-destructive"
                          onClick={() => void confirm({
                            title: t('ce.removeItem'),
                            description: t('ce.removeItemBody'),
                          }).then((yes) => {
                            if (!yes) return
                            up({ gallery: c.gallery.filter((x) => x.id !== lightboxItem.id) })
                            setLightboxId(null)
                          })}
                        >
                          <Trash className="size-4" aria-hidden="true" /> {t('ce.delete')}
                        </Button>
                      </div>
                    </div>
                  )}
                </DialogContent>
              </Dialog>
              </div>) }]} />
            </TabsContent>

            <TabsContent value="regex" className="flex flex-col gap-2">
              <TabBlocks mode={layoutMode} items={[{ id: 'regex', label: ukrainian ? 'Правила' : 'Scripts', content: (<div className="flex flex-col gap-2">
              <p className="text-xs text-muted-foreground">{t('ce.regexNote')}</p>
              {regexScripts.filter((r) => r.scope === 'character' && r.scopeTargetId === c.id).map((r) => (
                <div key={r.id} className="flex items-center gap-2 rounded-md border border-border px-2.5 py-1.5 text-sm">
                  <code className="text-xs text-muted-foreground">/{r.find}/{r.flags}</code>
                  <span>{r.name}</span>
                  <Badge variant={r.enabled ? 'secondary' : 'outline'} className="ml-auto text-[10px]">{r.enabled ? t('ce.on') : t('ce.off')}</Badge>
                </div>
              ))}
              </div>) }]} />
            </TabsContent>

            <TabsContent value="voice" className="flex flex-col gap-3">
              <TabBlocks mode={layoutMode} items={[
                { id: 'tts', label: ukrainian ? 'Озвучення' : 'Speech', content: (<div className="flex flex-col gap-3">
              <p className="text-xs text-muted-foreground">
                {t('ce.ttsNote')}
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <Label className="text-xs">{t('ce.ttsProvider')}</Label>
                  <Select value={c.voiceProvider || 'none'} onValueChange={(v) => up({ voiceProvider: v ?? 'none' })}>
                    <SelectTrigger aria-label={t('ce.voiceProvider')}><SelectValue>{c.voiceProvider || 'none'}</SelectValue></SelectTrigger>
                    <SelectContent>
                      {['none', 'System (Web Speech)', 'Engine'].map((p) => <SelectItem key={p} value={p}>{p === 'none' ? t('ce.ttsNone') : p}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-1">
                  <Label className="text-xs">{t('ce.voice')}</Label>
                  <Select value={c.voiceId || ''} onValueChange={(v) => up({ voiceId: v ?? '' })}>
                    <SelectTrigger aria-label={t('ce.voice')}><SelectValue>{c.voiceId ? (c.voiceId.includes('-') ? c.voiceId.replace(/^([a-z]{2}-[A-Z]{2})-(.+?)Neural$/, '$2 ($1)') : c.voiceId) : t('ce.voiceDefault')}</SelectValue></SelectTrigger>
                    <SelectContent>
                      {voiceOptions.map((v) => <SelectItem key={v.value} value={v.value}>{v.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
                </div>) },
                { id: 'test', label: t('ce.testVoice'), content: (
              <Button variant="outline" size="sm" className="w-fit" onClick={() => {
                if (c.voiceProvider === 'none' || !c.voiceProvider) {
                  toast.info(t('ce.pickProvider'))
                  return
                }
                void speakText(`Hello, traveler. I am ${c.name}.`, {
                  provider: c.voiceProvider, narratorVoice: c.voiceId || 'alloy', speed: 1, model: 'tts-1', engineProvider: 'edge',
                  autoPlay: false, onlyQuotes: false, skipAsterisks: true, skipCodeblocks: true, charVoices: {},
                }).then((played) => {
                  if (!played) toast.info(t('ce.nothingPlayed'))
                }).catch((e: Error) => toast.error(t('ce.ttsFailed', { why: e.message })))
              }}>{t('ce.testVoice')}</Button>
                ) },
              ]} />
            </TabsContent>
          </TabWiden.Provider>
          </fieldset>
        </div>
        </ScrollArea>
      </Tabs>

      {/* Save changes: always within reach, on a phone above the keyboard (GitHub #103) */}
      {dirty && !preview && (
        <div role="region" aria-label={t('cd.unsaved')} data-testid="save-bar" className="flex shrink-0 items-center gap-2 border-t border-amber-500/40 bg-amber-500/10 px-4 py-2">
          <span className="min-w-0 flex-1 text-sm leading-tight"><span className="mr-1.5 inline-block size-1.5 rounded-full bg-amber-500 align-middle" aria-hidden="true" />{t('cd.unsaved')} ({changeCount})</span>
          <Button variant="outline" size="sm" className="max-md:h-10" disabled={draftState.saving} title={t('cd.discardTip')} onClick={draftState.discard}>{t('cd.discard')}</Button>
          <Button size="sm" className="max-md:h-10" disabled={draftState.saving} onClick={() => void draftState.saveNow()}>
            {draftState.saving ? <><CircleNotch className="size-4 animate-spin" aria-hidden="true" />{t('cd.saving')}</> : t('cd.save')}
          </Button>
        </div>
      )}
      <DraftDialogs
        prompt={draftState.prompt}
        labels={draftState.labels}
        saving={draftState.saving}
        onSaveThen={(then) => void draftState.saveThen(then)}
        onDiscardThen={draftState.discardThen}
        onClose={draftState.closePrompt}
      />

      {/* Version compare: snapshot fields against the live card */}
      <Dialog open={!!compareVersion} onOpenChange={(o) => { if (!o) setCompareVersion(null) }}>
        <DialogContent className="max-h-[80dvh] sm:max-w-2xl">
          <DialogHeader><DialogTitle>{t('ce.compareTitle', { label: compareVersion?.label ?? '' })}</DialogTitle></DialogHeader>
          <div className="flex flex-col gap-3 overflow-y-auto">
            {compareVersion && (Object.entries(compareVersion.snapshot) as [keyof Character, unknown][])
              .filter(([, v]) => typeof v === 'string')
              .map(([key, snap]) => {
                const cur = String(c[key] ?? '')
                const snapText = String(snap)
                const changed = snapText !== cur
                return (
                  <div key={String(key)} className="flex flex-col gap-1 rounded-md border border-border p-2 text-xs">
                    <span className="font-semibold uppercase tracking-wider text-muted-foreground">
                      {String(key)} {changed && <Badge variant="outline" className="ml-1 text-[10px] text-primary">{t('ce.changed')}</Badge>}
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-[10px] text-muted-foreground">{t('ce.snapshot')}</span>
                        <p className="max-h-24 overflow-y-auto whitespace-pre-wrap">{snapText}</p>
                      </div>
                      <div className="flex flex-col gap-0.5">
                        <span className="text-[10px] text-muted-foreground">{t('ce.current')}</span>
                        <p className="max-h-24 overflow-y-auto whitespace-pre-wrap">{cur}</p>
                      </div>
                    </div>
                  </div>
                )
              })}
          </div>
        </DialogContent>
      </Dialog>

      {/* Token report */}
      <Dialog open={tokenReportOpen} onOpenChange={setTokenReportOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>{t('ce.tokenReportTitle', { name: c.name })}</DialogTitle></DialogHeader>
          <ul className="flex flex-col gap-1.5 text-sm">
            {([
              [t('ce.description'), c.description], [t('ce.personality'), c.personality], [t('ce.scenario'), c.scenario],
              [t('ce.firstMessage'), c.firstMessage], [t('ce.exampleDialogue'), c.exampleDialogue],
              [t('ce.trSystemOverride'), c.systemPromptOverride], [t('ce.trPostHistory'), c.postHistoryInstructions],
            ] as const).map(([label, text]) => {
              const tok = estimateTokens(text)
              return (
                <li key={label} className="flex items-center gap-2">
                  <span className="w-32 text-xs text-muted-foreground">{label}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded bg-muted">
                    <div className="h-full bg-primary" style={{ width: `${Math.min(100, (tok / Math.max(1, totalTokens)) * 100)}%` }} />
                  </div>
                  <span className="w-14 text-right text-xs">{formatTokens(tok)}</span>
                </li>
              )
            })}
            <li className="mt-1 flex justify-between border-t border-border pt-2 text-xs font-medium">
              <span>{t('ce.total')}</span><span>{t('editor.chipTokensCount', { n: formatTokens(totalTokens) })}</span>
            </li>
          </ul>
        </DialogContent>
      </Dialog>

      {/* Version history */}
      <Dialog open={versionsOpen} onOpenChange={setVersionsOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>{t('ce.versionHistory')}</DialogTitle></DialogHeader>
          <Button variant="outline" size="sm" className="w-fit" onClick={() => {
            const label = t('ce.snapshotLabel', { date: new Date().toLocaleString() })
            up({ versions: [{ id: uid('v'), label, savedAt: Date.now(), snapshot: {
              description: c.description, personality: c.personality, scenario: c.scenario,
              firstMessage: c.firstMessage, exampleDialogue: c.exampleDialogue,
              systemPromptOverride: c.systemPromptOverride, postHistoryInstructions: c.postHistoryInstructions,
            } }, ...c.versions] })
            toast.success(t('ce.savedVersion', { label }))
          }}>
            <Plus className="size-4" aria-hidden="true" />{t('ce.saveVersion')}
          </Button>
          {c.versions.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('ce.noVersions')}</p>
          ) : (
            <>
            <ul className="flex flex-col gap-1.5">
              {pagedVersions.map((v) => (
                <li key={v.id} className="flex items-center gap-2 rounded-md border border-border px-2.5 py-1.5 text-sm">
                  <ClockCounterClockwise className="size-4 text-muted-foreground" aria-hidden="true" />
                  {v.label}
                  <span className="text-[11px] text-muted-foreground">{new Date(v.savedAt).toLocaleString()}</span>
                  <div className="ml-auto flex gap-1">
                    <Button variant="ghost" size="sm" className="h-6 text-xs" onClick={() => { setCompareVersion(v); setVersionsOpen(false) }}>{t('ce.compare')}</Button>
                    <Button variant="ghost" size="sm" className="h-6 text-xs" onClick={() => {
                      up({ ...v.snapshot })
                      toast.success(t('ce.restoredVersion', { label: v.label }))
                    }}>{t('ce.restore')}</Button>
                  </div>
                </li>
              ))}
            </ul>
            <Pager total={c.versions.length} page={safeVersionPage} pageSize={VERSION_PAGE} onPage={setVersionPage} />
            </>
          )}
        </DialogContent>
      </Dialog>

      {confirmDialog}
      <CardPortraitDialog
        open={portraitOpen}
        onOpenChange={setPortraitOpen}
        characterId={c.id}
        name={c.name}
        card={{ name: c.name, description: c.description, personality: c.personality, scenario: c.scenario }}
        onGenerated={(url) => up({ gallery: [...c.gallery, { id: uid('gal'), url, type: 'image', caption: t('ce.drawnPortrait') }] })}
        onUse={(url) => void usePicture(url, t('ce.avatarUpdated'))}
      />
    </div>
  )
}

function Field({ label, hint, description, value, onChange, rows = 3, mono = false, translate = false }: {
  label: string; hint?: string; description?: string; value: string; onChange: (v: string) => void; rows?: number; mono?: boolean
  /** a Translate button for this text (story texts; not prompts, which break when translated) */
  translate?: boolean
}) {
  return (
    <div className="flex flex-col gap-1">
      {/* the Translate button stays outside the label: a label passes its clicks to the first button in it */}
      <div className="flex items-center gap-2 text-xs">
        <Label className="text-xs">{label}</Label>
        <TokenBadge text={value} />
        {hint && <span className="font-normal text-muted-foreground">{hint}</span>}
        {translate && <FieldTranslateButton label={label} value={value} onChange={onChange} />}
      </div>
      <Textarea value={value} rows={rows} onChange={(e) => onChange(e.target.value)} aria-label={label} className={mono ? 'font-mono text-xs' : 'text-sm'} />
      {description && <FieldDescription className="text-[11px]">{description}</FieldDescription>}
    </div>
  )
}

/** How readily this character speaks up in a group when nobody names them
 *  (stored where portable cards keep it). Unset, or SillyTavern's usual 0.5: the groups
 *  guess it from the card's text, and the slider shows that guess. */
function TalkativenessField({ value, guessFrom, onChange }: { value: unknown; guessFrom: string; onChange: (v: number) => void }) {
  const t = useT()
  const own = cardTalkativeness(value)
  const current = own ?? guessTalkativeness(guessFrom)
  return (
    <div className="flex flex-col gap-1.5">
      <Label className="text-xs">{t('ce.talkative', { pct: Math.round(current * 100) })}{own == null && <span className="font-normal text-muted-foreground"> {t('ce.talkativeGuess')}</span>}</Label>
      <Slider value={[current]} min={0} max={1} step={0.05} onValueChange={(v) => onChange(Array.isArray(v) ? v[0]! : (v as number))} aria-label={t('ce.talkativeAria')} />
    </div>
  )
}
