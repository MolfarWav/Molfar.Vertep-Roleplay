import { useMemo, useRef, useState } from 'react'
import { CaretDown, CaretRight, FolderOpen, Plus, Trash, UploadSimple, X } from '@phosphor-icons/react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useConfirm } from '@/components/ui/confirm'
import { ImageViewer } from '@/components/ui/image-viewer'
import { SpriteBatchDialog, type SpriteBatchResult, type SpriteChoice } from '@/components/character/sprite-batch-dialog'
import { useT } from '@/hooks/use-t'
import { storeImageAsset, SPRITE_MAX_PX, SPRITE_QUALITY } from '@/lib/engine'
import { droppedPath, filesOfDrop } from '@/lib/dropped-files'
import { beginImport } from '@/lib/import-progress'
import {
  DEFAULT_OUTFIT, SPRITE_VIEWS, STANDARD_EXPRESSIONS, hasSpriteSets, outfitName, spriteKey, viewOf, viewsIn,
  type SpriteLike, type SpriteOwner, type SpriteView,
} from '@/lib/expressions'
import { mergeSprites } from '@/lib/sprite-batch'
import type { Character } from '@/lib/types'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { TabBlocks } from '@/components/ui/tab-blocks'
import type { LayoutMode } from '@/components/ui/layout-grid'
import { useUk } from '@/components/ui/layout-grid'

type Sprite = Character['expressions'][number]

/** A sprite goes to the asset store at full quality with its transparency, and the card keeps the URL (#167). */
const storeSprite = (file: File) => storeImageAsset(file, SPRITE_MAX_PX, file.name, { alpha: true, quality: SPRITE_QUALITY })
/** Sprites an older version kept as data URLs inside the card move to the store in the same save. */
const moveOldSprites = (list: Sprite[]) => Promise.all(list.map(async (e) => {
  if (!e.url?.startsWith('data:')) return e
  try { return { ...e, url: await storeImageAsset(e.url, SPRITE_MAX_PX, e.name) } } catch { return e }
}))

const low = (s: string) => s.trim().toLowerCase()
const IMAGE_NAME = /\.(png|jpe?g|webp|gif|avif|bmp)$/i

/** One picture slot: the picture (zoom), its name (click: the default expression), a delete mark and a replace link. */
function SpriteCell({ s, isDefault, onZoom, onDefault, onDelete, onReplace }: {
  s: Sprite
  isDefault: boolean
  onZoom: () => void
  onDefault: () => void
  onDelete: () => void
  onReplace: (file: File | undefined) => void
}) {
  const t = useT()
  return (
    <div className="flex min-w-0 flex-col items-center gap-1 rounded-md border border-border p-2">
      {s.url ? (
        <button type="button" onClick={onZoom} className="cursor-zoom-in rounded" aria-label={t('sprites.slotOpen', { name: s.name })}>
          <img src={s.url} alt={t('sprites.alt', { name: s.name })} loading="lazy" decoding="async" className="size-16 rounded object-cover" />
        </button>
      ) : (
        <div className="flex size-16 items-center justify-center rounded bg-muted text-caption text-muted-foreground">{t('sprites.slotEmpty')}</div>
      )}
      <span className="flex w-full min-w-0 items-center gap-1 text-caption">
        <button type="button" className="min-w-0 flex-1 truncate text-left hover:text-cta max-md:min-h-8" title={t('sprites.slotDefault')} onClick={onDefault}>
          {s.name}
        </button>
        {isDefault && <Badge variant="secondary" className="text-caption">{t('sprites.defBadge')}</Badge>}
        <button type="button" className="text-muted-foreground hover:text-destructive max-md:p-2" aria-label={t('sprites.slotDelete', { name: s.name })} onClick={onDelete}>
          <X className="size-3" aria-hidden="true" />
        </button>
      </span>
      <label className="cursor-pointer text-caption text-cta hover:underline max-md:py-1.5 max-md:text-xs">
        {t('sprites.slotReplace')}
        <input type="file" accept="image/*" className="hidden" aria-label={t('sprites.slotReplaceAria', { name: s.name })} onChange={(ev) => { onReplace(ev.target.files?.[0]); ev.target.value = '' }} />
      </label>
    </div>
  )
}

/**
 * The card editor's Sprites tab. A card with no characters or outfits keeps the flat grid it always had; once a sprite
 * belongs to a voice or an outfit the tab groups them: one section per voice (and "Shared"), one fold per outfit, a grid per view inside it (portrait, bust, full; a picker moves a whole view group).
 * Adding files goes through the dialog (sprite-batch-dialog.tsx) and then one progress card (#169, #170).
 */
export function SpritesPanel({ c, up, cRef, layout }: { c: Character; up: (patch: Partial<Character>) => void; cRef: { current: Character }; layout?: LayoutMode }) {
    const t = useT()
  const [confirm, confirmDialog] = useConfirm()
  const [newExpression, setNewExpression] = useState('')
  const [zoom, setZoom] = useState<{ src: string; title: string } | null>(null)
  const [pending, setPending] = useState<File[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [folds, setFolds] = useState<Record<string, boolean>>({})
  const input = useRef<HTMLInputElement>(null)
  const folder = useRef<HTMLInputElement>(null)

  const voices = useMemo(() => (c.voices ?? []).filter((v) => v.name.trim()), [c.voices])
  const sets = hasSpriteSets(c.expressions)
  const worn = low(c.outfit ?? '') || DEFAULT_OUTFIT

  // who a file name can name: the card itself (its name), and each voice
  const owners = useMemo<SpriteOwner[]>(() => [{ label: c.name, key: '' }, ...voices.map((v) => ({ label: v.name, key: v.name }))], [c.name, voices])
  const choices = useMemo<SpriteChoice[]>(() => [{ key: '', label: t('spriteDlg.cardItself') }, ...voices.map((v) => ({ key: v.name, label: v.name }))], [voices, t])
  const outfitNames = useMemo(() => [...new Set(c.expressions.map(outfitName))], [c.expressions])

  const choose = (list: FileList | File[] | null) => {
    const all = Array.from(list ?? [])
    if (!all.length) return
    const images = all.filter((f) => f.type.startsWith('image/') || IMAGE_NAME.test(f.name))
    if (images.length < all.length) toast.warning(t('sprites.notImages', { n: all.length - images.length }))
    // a stable order: "later wins" and "keep both" mean the same thing every time
    images.sort((a, b) => droppedPath(a).localeCompare(droppedPath(b), undefined, { numeric: true }))
    if (images.length) setPending(images)
  }

  /** Stores the planned files one by one under the progress card, then puts them on the card in one edit. */
  const addBatch = async ({ plan, files }: SpriteBatchResult) => {
    setPending(null)
    const items = plan.adds.map((a) => ({ file: files[a.id]!, name: a.name, character: a.character, outfit: a.outfit, view: a.view }))
    if (!items.length) return
    setBusy(true)
    const job = beginImport(t('sprites.job'), items.length)
    const stored: { name: string; character: string; outfit: string; view: string; url: string }[] = []
    let summary: string | undefined
    try {
      for (const it of items) {
        if (job.cancelled()) break
        job.start(it.file.name)
        try {
          stored.push({ name: it.name, character: it.character, outfit: it.outfit, view: it.view, url: await storeSprite(it.file) })
          job.finish()
        } catch (e) {
          job.finish(false, String((e as Error)?.message ?? e))
        }
      }
      let replaced = 0
      if (stored.length) {
        job.step(t('sprites.saving'))
        // merged into the card as it is NOW: the user may have edited other things while the files were stored
        const merged = mergeSprites(cRef.current.expressions, stored)
        replaced = merged.replaced
        up({ expressions: await moveOldSprites(merged.list as Sprite[]) })
      }
      const parts = [job.cancelled() ? t('sprites.sumStopped', { added: stored.length, total: items.length }) : stored.length ? t('sprites.sumDone', { added: stored.length }) : t('sprites.sumNone')]
      if (replaced) parts.push(t('sprites.sumReplaced', { n: replaced }))
      summary = `${parts.join(', ')}.${stored.length ? ` ${t('sprites.sumSave')}` : ''}`
    } catch (e) {
      toast.error(String((e as Error)?.message ?? e))
    } finally {
      job.end(summary)
      setBusy(false)
    }
  }

  const replaceOne = async (s: Sprite, file: File | undefined) => {
    if (!file) return
    try {
      const url = await storeSprite(file)
      const key = spriteKey(s)
      up({ expressions: await moveOldSprites(cRef.current.expressions.map((e) => (spriteKey(e) === key ? { ...e, url } : e))) })
    } catch (e) { toast.error(String((e as Error).message ?? e)) }
  }

  const removeWhere = (drop: (e: Sprite) => boolean) => {
    const rest = c.expressions.filter((e) => !drop(e))
    const lostDefault = !rest.some((e) => e.name === c.defaultExpression)
    const outfitGone = !!c.outfit && !rest.some((e) => low(outfitName(e)) === low(c.outfit!))
    up({
      expressions: rest,
      ...(lostDefault && c.expressions.some((e) => e.name === c.defaultExpression) ? { defaultExpression: rest[0]?.name ?? undefined } : {}),
      ...(outfitGone ? { outfit: undefined } : {}),
    } as Partial<Character>)
  }

  const addSlot = () => {
    const name = newExpression.trim()
    if (!name || c.expressions.some((e) => spriteKey(e) === spriteKey({ name }))) return
    up({ expressions: [...c.expressions, { name, url: null }] })
    setNewExpression('')
  }

  const cell = (s: Sprite) => (
    <SpriteCell
      key={spriteKey(s)}
      s={s}
      isDefault={c.defaultExpression === s.name}
      onZoom={() => setZoom({ src: s.url!, title: `${c.name}: ${[s.character, s.outfit, viewOf(s) && t(`sprites.view.${viewOf(s)}` as 'sprites.view.none'), s.name].filter(Boolean).join(' · ')}` })}
      onDefault={() => up({ defaultExpression: s.name })}
      onDelete={() => removeWhere((e) => spriteKey(e) === spriteKey(s))}
      onReplace={(file) => { void replaceOne(s, file) }}
    />
  )

  // sections for the grouped view: [voice or shared] → [outfit] → sprites
  const sections = useMemo(() => {
    const byChar = new Map<string, Sprite[]>()
    for (const s of c.expressions) {
      const k = s.character?.trim() ?? ''
      byChar.set(k, [...(byChar.get(k) ?? []), s])
    }
    const known = new Set(voices.map((v) => low(v.name)))
    const keys: { key: string; label: string; note?: string; list: Sprite[] }[] = []
    const sharedList = byChar.get('') ?? []
    if (sharedList.length || !voices.length) keys.push({ key: '', label: voices.length ? t('sprites.shared') : '', note: voices.length ? t('sprites.sharedHint') : undefined, list: sharedList })
    for (const v of voices) {
      const own = [...byChar.entries()].filter(([k]) => low(k) === low(v.name)).flatMap(([, l]) => l)
      keys.push({ key: v.name, label: v.name, list: own })
    }
    for (const [k, l] of byChar) if (k && !known.has(low(k))) keys.push({ key: k, label: k, note: t('sprites.notAVoice'), list: l })
    return keys.map((s) => {
      const outfits = new Map<string, Sprite[]>()
      for (const e of s.list) outfits.set(outfitName(e), [...(outfits.get(outfitName(e)) ?? []), e])
      return { ...s, outfits: [...outfits.entries()] }
    })
  }, [c.expressions, voices, t])

  const deleteOutfit = async (character: string, outfit: string, n: number) => {
    const ok = await confirm({ title: t('sprites.deleteOutfitAsk', { outfit }), description: t('sprites.deleteOutfitBody', { n }), actionLabel: t('sprites.delete') })
    if (ok) removeWhere((e) => low(e.character ?? '') === low(character) && low(outfitName(e)) === low(outfit))
  }

  const foldKey = (character: string, outfit: string) => `${character}\u0001${outfit}`

  /** Gives every sprite of one (character, outfit, view) group another view; refused when a slot would be taken twice. */
  const setView = (character: string, outfit: string, from: SpriteView | '', to: string) => {
    const inGroup = (e: Sprite) => low(e.character ?? '') === low(character) && low(outfitName(e)) === low(outfit) && viewOf(e) === from
    const moved = (e: Sprite): Sprite => {
      const { view: _v, ...rest } = e
      return viewOf({ view: to }) ? { ...rest, view: viewOf({ view: to }) } : rest
    }
    const others = new Set(c.expressions.filter((e) => !inGroup(e)).map(spriteKey))
    if (c.expressions.some((e) => inGroup(e) && others.has(spriteKey(moved(e))))) { toast.warning(t('sprites.viewClash')); return }
    up({ expressions: c.expressions.map((e) => (inGroup(e) ? moved(e) : e)) })
  }

  /** One outfit's sprites, a grid per view with a picker that moves the whole group to another view. */
  const viewBlocks = (character: string, outfit: string, list: Sprite[]) => {
    const views = viewsIn(list)
    return views.map((v) => {
      const group = list.filter((e) => viewOf(e) === v)
      return (
        <div key={v || 'none'} className="flex flex-col gap-1.5" data-testid="sprite-view">
          <div className="flex flex-wrap items-center gap-2">
            {(views.length > 1 || v) && <h4 className="text-xs font-medium text-muted-foreground">{t(`sprites.view.${v || 'none'}` as 'sprites.view.none')}</h4>}
            <Select value={v} onValueChange={(to) => setView(character, outfit, v, to ?? '')}>
              <SelectTrigger size="sm" className="text-xs max-md:data-[size=sm]:h-10" aria-label={t('sprites.viewSetAria', { n: group.length })} title={t('sprites.viewSetAria', { n: group.length })} data-testid="sprite-view-set"><SelectValue /></SelectTrigger>
              <SelectContent wide>
                <SelectItem value="">{t('sprites.view.none')}</SelectItem>
                {SPRITE_VIEWS.map((o) => <SelectItem key={o} value={o}>{t(`sprites.view.${o}`)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">{group.map(cell)}</div>
        </div>
      )
    })
  }

  return (
    <div
      className={`flex flex-col gap-3 rounded-md ${dragging ? 'ring-2 ring-cta/60 ring-offset-2 ring-offset-background' : ''}`}
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDragging(true) } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false) }}
      onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); setDragging(false); if (!busy) void filesOfDrop(e.dataTransfer).then(choose, (err) => toast.error(String((err as Error)?.message ?? err))) } }}
      data-testid="sprites-panel"
    >
      <TabBlocks mode={layout} items={[
        { id: 'add', label: t('sprites.addSlot'), content: (<div className="flex flex-col gap-3">
      <p className="text-xs text-muted-foreground">{t('sprites.intro')}</p>
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1">
          <Label className="text-xs" htmlFor="new-expression">{t('sprites.addSlot')}</Label>
          <Input
            id="new-expression"
            list="standard-expressions"
            value={newExpression}
            onChange={(e) => setNewExpression(e.target.value.replace(/[^a-zA-Z0-9-_ ]/g, ''))}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSlot() } }}
            placeholder={t('u.spritesPanel.placeholderJoy')}
            className="h-8 w-36 text-xs max-md:h-10"
            aria-label={t('sprites.addSlotName')}
          />
          <datalist id="standard-expressions">
            {STANDARD_EXPRESSIONS.map((e) => <option key={e} value={e} />)}
          </datalist>
        </div>
        <Button variant="outline" size="sm" className="h-8 text-xs max-md:h-10" disabled={!newExpression.trim()} onClick={addSlot}>
          <Plus className="size-3.5" aria-hidden="true" /> {t('sprites.addSlotBtn')}
        </Button>
        <input ref={input} type="file" accept="image/*" multiple className="hidden" data-testid="sprite-files" onChange={(e) => { choose(e.target.files); e.target.value = '' }} />
        <input ref={(el) => { folder.current = el; el?.setAttribute('webkitdirectory', '') }} type="file" multiple className="hidden" data-testid="sprite-folder" onChange={(e) => { choose(e.target.files); e.target.value = '' }} />
        <Button variant="outline" size="sm" className="ml-auto h-8 text-xs max-md:hidden" disabled={busy} onClick={() => folder.current?.click()}>
          <FolderOpen className="size-3.5" aria-hidden="true" /> {t('sprites.addFolder')}
        </Button>
        <Button variant="outline" size="sm" className="h-8 text-xs max-md:ml-auto max-md:h-10" disabled={busy} onClick={() => input.current?.click()}>
          <UploadSimple className="size-3.5" aria-hidden="true" /> {busy ? `${t('sprites.job')}…` : t('sprites.addPack')}
        </Button>
      </div>

        </div>) },
        c.expressions.length === 0 && { id: 'empty', label: t('u.spritesPanel.noSpritesYet'), content: (
        <div className="flex flex-col items-start gap-2 rounded-md border border-dashed border-border p-4 text-xs text-muted-foreground">
          <p>{t('sprites.empty')}</p>
          <Button variant="outline" size="sm" className="max-md:h-10" disabled={busy} onClick={() => input.current?.click()}>
            <UploadSimple className="size-4" aria-hidden="true" /> {t('sprites.addPack')}
          </Button>
        </div>
        ) },
        !sets && c.expressions.length > 0 && { id: 'all', label: t('u.spritesPanel.sprites'), content: <div className="flex flex-col gap-2">{viewBlocks('', DEFAULT_OUTFIT, c.expressions)}</div> },
        ...(sets ? sections.map((sec) => ({ id: 'set:' + (sec.key || '__shared__'), label: sec.label || t('sprites.cardItself'), content: (
        <section className="flex flex-col gap-2" aria-label={sec.label || t('sprites.cardItself')} data-testid="sprite-section">
          {sec.label && (
            <header className="flex flex-wrap items-baseline gap-x-2 border-b border-border pb-1">
              <h3 className="text-sm font-medium">{sec.label}</h3>
              <span className="text-caption text-muted-foreground">{t('sprites.count', { n: sec.list.length })}</span>
              {sec.note && <span className="min-w-0 text-caption text-muted-foreground">{sec.note}</span>}
            </header>
          )}
          {sec.list.length === 0 && <p className="text-xs text-muted-foreground">{t('sprites.emptyCharacter', { name: sec.label })}</p>}
          {sec.outfits.map(([outfit, list]) => {
            const fk = foldKey(sec.key, outfit)
            const isWorn = low(outfit) === worn
            const open = folds[fk] ?? (isWorn || sec.outfits.length === 1)
            return (
              <div key={outfit} className="rounded-md border border-border" data-testid="sprite-outfit">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-2 py-1">
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setFolds((f) => ({ ...f, [fk]: !open }))}
                    className="flex min-w-0 flex-1 items-center gap-1.5 py-1 text-left text-xs font-medium max-md:min-h-10"
                  >
                    {open ? <CaretDown className="size-4 shrink-0" aria-hidden="true" /> : <CaretRight className="size-4 shrink-0" aria-hidden="true" />}
                    <span className="min-w-0 truncate">{outfit === DEFAULT_OUTFIT ? t('sprites.outfitDefault') : outfit}</span>
                    <span className="shrink-0 font-normal text-muted-foreground">{t('sprites.count', { n: list.length })}</span>
                    {isWorn && <Badge variant="secondary" className="shrink-0 text-caption">{t('sprites.worn')}</Badge>}
                  </button>
                  {!isWorn && (
                    <Button variant="ghost" size="sm" className="h-7 text-caption max-md:h-10" onClick={() => up({ outfit: low(outfit) === DEFAULT_OUTFIT ? undefined : outfit })}>
                      {t('sprites.wear')}
                    </Button>
                  )}
                  <Button variant="ghost" size="sm" className="h-7 text-caption text-muted-foreground hover:text-destructive max-md:h-10" onClick={() => { void deleteOutfit(sec.key, outfit, list.length) }}>
                    <Trash className="size-3.5" aria-hidden="true" /> {t('sprites.deleteOutfit')}
                  </Button>
                </div>
                {open && <div className="flex flex-col gap-2 border-t border-border p-2">{viewBlocks(sec.key, outfit, list)}</div>}
              </div>
            )
          })}
        </section>
        ) })) : []),
      ]} />

      <SpriteBatchDialog
        files={pending}
        owners={owners}
        choices={choices}
        existing={c.expressions as SpriteLike[]}
        outfits={outfitNames}
        onCancel={() => setPending(null)}
        onConfirm={(r) => { void addBatch(r) }}
      />
      <ImageViewer src={zoom?.src ?? null} title={zoom?.title ?? ''} onClose={() => setZoom(null)} />
      {confirmDialog}
    </div>
  )
}
