import { useId, useState, type ReactNode } from 'react'
import { CaretRight, Copy, DotsThreeVertical, FolderSimple, Trash, Warning, X } from '@phosphor-icons/react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Segmented } from '@/components/ui/setting-row'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { TONES } from '@/components/ui/tone'
import { EntryFolds } from '@/components/lore/entry-folds'
import { MoveToFolderDialog } from '@/components/lore/folder-dialogs'
import { KeyChips } from '@/components/lore/key-chips'
import { CHANGED_BOX, ChangedFields, ChangedWord } from '@/components/character/changed'
import { sameValue } from '@/lib/card-draft'
import { cn } from '@/lib/utils'
import { useT } from '@/hooks/use-t'
import { APPEARANCE_HINT_KEY, APPEARANCE_KEY, APPEARANCES, appearanceOf, statusOf, type Appearance } from '@/lib/lore-entry'
import { estimateTokens, formatTokens } from '@/lib/tokens'
import type { LoreEntry } from '@/lib/types'
import { needsKeys } from '@/lib/lore-filters'
import { folderOf, type FolderInfo } from '@/lib/lore-folders'

/** The surrounding dialog owns focus, back and Escape. Edits go to the book's draft; its save bar stands below. */
export function EntryEditor({ entry: e, before, footer, folders, onChange, onDelete, onDuplicate, onCopyToBook, onClose }: {
  entry: LoreEntry
  /** the entry as it is saved; none = a new one */
  before?: LoreEntry
  /** the book's save bar */
  footer: ReactNode
  /** the book's folders, for the Folder row */
  folders: FolderInfo[]
  onChange: (p: Partial<LoreEntry>) => void
  onDelete: () => void
  onDuplicate: () => void
  onCopyToBook: () => void
  onClose: () => void
}) {
  const t = useT()
  const ids = useId()
  const appearance: Appearance = appearanceOf(e.status)
  const [moving, setMoving] = useState(false)
  const folder = folderOf(e)
  const changed = new Set(before ? (['title', 'content', 'keys'] as const).filter((k) => !sameValue(before[k], e[k])) : [])

  return (
    <ChangedFields.Provider value={changed}>
    <div data-testid="entry-panel" className="flex h-full min-h-0 min-w-0 flex-col bg-background @container">
      <header className="flex items-center gap-2 border-b border-border px-4 py-3">
        <Input
          value={e.title}
          onChange={(ev) => onChange({ title: ev.target.value })}
          aria-label={t('lore.ed.title')}
          className={cn('h-9 min-w-0 flex-1 text-body font-medium max-md:h-10', changed.has('title') && CHANGED_BOX)}
        />
        <Switch tone="cta" checked={e.enabled} onCheckedChange={(v) => onChange({ enabled: v })} aria-label={t('lore.entry.enable', { title: e.title })} />
        <DropdownMenu>
          <DropdownMenuTrigger render={
            <Button variant="ghost" size="icon" className="max-md:size-10" aria-label={t('lore.ed.menu')} title={t('lore.ed.menu')}>
              <DotsThreeVertical className="size-4" aria-hidden="true" />
            </Button>
          } />
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={onCopyToBook}>
              <Copy className="size-4" aria-hidden="true" />{t('lore.ed.copyToBook')}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onDuplicate}>
              <Copy className="size-4" aria-hidden="true" />{t('lore.ed.duplicate')}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={onDelete}>
              <Trash className="size-4" aria-hidden="true" />{t('lore.ed.deleteEntry')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button variant="ghost" size="icon" className="max-md:size-10" onClick={onClose} aria-label={t('lore.ed.close')} title={t('lore.ed.close')}>
          <X className="size-4" aria-hidden="true" />
        </Button>
      </header>

      {/* narrow: one column that scrolls; wide (the panel is 48rem or more): the content on the left, the rest on the right, each scrolling by itself */}
      <div className="flex min-h-0 flex-1 touch-pan-y flex-col overflow-y-auto overscroll-contain @3xl:flex-row @3xl:overflow-hidden">
        <section className="flex flex-col gap-1.5 px-4 pt-4 @3xl:min-h-0 @3xl:min-w-0 @3xl:flex-1 @3xl:pb-4">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor={`${ids}-content`}>{t('lore.ed.content')}<ChangedWord id="content" /></Label>
            <Badge variant="outline" className="text-caption font-normal">{t('lore.header.tokens', { n: formatTokens(estimateTokens(e.content)) })}</Badge>
          </div>
          <Textarea
            id={`${ids}-content`}
            value={e.content}
            rows={6}
            onChange={(ev) => onChange({ content: ev.target.value })}
            className={cn('min-h-32 max-h-[55dvh] overflow-y-auto text-body @3xl:max-h-none @3xl:min-h-0 @3xl:flex-1 @3xl:resize-none @3xl:[field-sizing:fixed] @3xl:text-base @3xl:leading-relaxed', changed.has('content') && CHANGED_BOX)}
          />
        </section>

        <div className="flex flex-col gap-5 px-4 py-4 @3xl:w-[22rem] @3xl:shrink-0 @3xl:overflow-y-auto @3xl:overscroll-contain @3xl:border-l @3xl:border-border @3xl:pt-4">

        <section className="flex flex-col gap-1.5">
          <span id={`${ids}-appears`} className="text-body font-medium">{t('lore.ed.appears')}</span>
          <Segmented
            label={t('lore.ed.appears')}
            value={appearance}
            options={APPEARANCES.map((a) => ({ id: a, label: t(APPEARANCE_KEY[a]), className: 'flex-auto justify-center px-1' }))}
            onChange={(a) => onChange({ status: statusOf(a) })}
            className="flex w-full flex-wrap"
          />
          <p className="text-caption text-muted-foreground">{t(APPEARANCE_HINT_KEY[appearance])}</p>
        </section>

        <section className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor={`${ids}-keys`}>{t('lore.ed.keys')}<ChangedWord id="keys" /></Label>
            <label className="flex min-h-10 items-center gap-2 text-caption text-muted-foreground md:min-h-8">
              <Switch tone="cta" checked={e.keysRegex} onCheckedChange={(v) => onChange({ keysRegex: v })} aria-label={t('lore.ed.regex')} />
              {t('lore.ed.regex')}
            </label>
          </div>
          <KeyChips
            id={`${ids}-keys`}
            keys={e.keys}
            onChange={(keys) => onChange({ keys })}
            label={t('lore.ed.keys')}
            placeholder={t('lore.ed.keysPlaceholder')}
          />
          <p className="text-caption text-muted-foreground">{t('lore.ed.keysHint')}</p>
          {needsKeys(e) && (
            <p className={`flex items-center gap-1 text-caption ${TONES.amber.ink}`}>
              <Warning className="size-3.5 shrink-0" aria-hidden="true" />
              {t('lore.ed.noKeysWarn')}
            </p>
          )}
        </section>

        <section className="flex flex-col gap-1.5">
          <span id={`${ids}-folder`} className="text-body font-medium">{t('lore.folder.label')}</span>
          <Button
            variant="outline"
            className="h-9 w-full justify-start gap-2 max-md:h-10"
            aria-labelledby={`${ids}-folder`}
            aria-haspopup="dialog"
            data-testid="entry-folder"
            onClick={() => setMoving(true)}
          >
            <FolderSimple className="size-4 shrink-0 text-muted-foreground" weight={folder ? 'fill' : 'regular'} aria-hidden="true" />
            <span className={`min-w-0 flex-1 truncate text-left ${folder ? '' : 'text-muted-foreground'}`}>{folder || t('lore.folder.none')}</span>
            <CaretRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </Button>
          <p className="text-caption text-muted-foreground">{t('lore.folder.hint')}</p>
        </section>

        <EntryFolds entry={e} onChange={onChange} />
        </div>
      </div>
      {footer}
      <MoveToFolderDialog
        open={moving}
        onOpenChange={setMoving}
        title={t('lore.folder.moveOne', { title: e.title })}
        folders={folders}
        current={folder}
        onPick={(name) => onChange({ folder: name || undefined })}
      />
    </div>
    </ChangedFields.Provider>
  )
}
