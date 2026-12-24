import { useState } from 'react'
import { Copy, DotsThreeVertical, Flask, Globe, Trash, Translate, Export } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { BookTranslateDialog } from '@/components/lore/book-translate-menu'
import { KIND_ICON } from '@/components/lore/lore-kind'
import { entriesKey } from '@/components/lore/lore-labels'
import { CHANGED_BOX } from '@/components/character/changed'
import { useT } from '@/hooks/use-t'
import { estimateTokens, formatTokens } from '@/lib/tokens'
import { bookUsageLabel } from '@/lib/lore-usage'
import type { Character, Lorebook } from '@/lib/types'
import { cn } from '@/lib/utils'

/**
 * The book's title row: its name (a field that looks like a title until it is touched), one line of facts, then the Global
 * switch, "Test triggers" and one "more" menu (translate, export, duplicate, delete). On a phone the tools go below.
 */
export function BookHeader({ book, changed, characters, onUpdate, onDelete, onDuplicate, onExport, onSaved, onTest }: {
  /** the book with the unsaved changes laid over it */
  book: Lorebook
  changed: ReadonlySet<string>
  characters: Character[]
  onUpdate: (p: Partial<Lorebook>) => void
  onDelete: () => void
  onDuplicate: () => void
  onExport: () => void
  /** Runs something that reads the saved book: asks first when there are unsaved changes. */
  onSaved: (label: string, run: () => void) => void
  onTest: () => void
}) {
  const t = useT()
  const [translateOpen, setTranslateOpen] = useState(false)
  const totalTokens = book.entries.reduce((a, e) => a + estimateTokens(e.content), 0)
  const use = bookUsageLabel(characters, book.id)
  return (
    <header className="flex flex-wrap items-center gap-x-2 gap-y-2 px-4 pt-3">
      <div className="min-w-0 flex-1 basis-56 max-md:basis-full">
        <Input
          value={book.name}
          onChange={(e) => onUpdate({ name: e.target.value })}
          className={cn('-ml-2 h-9 border-transparent bg-transparent px-2 font-heading text-lg! hover:border-border dark:bg-transparent', changed.has('name') && CHANGED_BOX)}
          aria-label={t('lore.book.name')}
          title={t('lore.book.name')}
        />
        <p className="truncate text-xs text-muted-foreground tabular-nums" data-testid="book-facts">
          {t(entriesKey(book.entries.length), { n: book.entries.length })} · {t('lore.header.tokens', { n: formatTokens(totalTokens) })} · {t(use.key, use.vars)}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2 max-md:w-full">
        <label data-guide="lore.global" title={t('lore.global.info')} className="inline-flex h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm">
          <Globe className={`size-4 ${KIND_ICON.global.cls}`} weight={book.globalActive ? 'fill' : 'regular'} aria-hidden="true" />
          {t('lore.global.label')}
          <Switch tone="cta" checked={book.globalActive} onCheckedChange={(v) => onUpdate({ globalActive: v })} aria-label={t('lore.global.label')} />
        </label>
        <Button data-guide="lore.test" variant="outline" className="h-10 max-md:flex-1" onClick={onTest}>
          <Flask className="size-4" aria-hidden="true" />{t('lore.testKeys')}
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger render={
            <Button variant="outline" size="icon" className="size-10" aria-label={t('lore.header.more')} title={t('lore.header.more')}>
              <DotsThreeVertical className="size-4" aria-hidden="true" />
            </Button>
          } />
          <DropdownMenuContent align="end">
            <DropdownMenuItem disabled={book.entries.length === 0} onClick={() => onSaved(t('lore.tr.button'), () => setTranslateOpen(true))}>
              <Translate className="size-4" aria-hidden="true" />{t('lore.tr.button')}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onExport}>
              <Export className="size-4" aria-hidden="true" />{t('lore.export')}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onDuplicate}>
              <Copy className="size-4" aria-hidden="true" />{t('lore.book.duplicate')}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={onDelete}>
              <Trash className="size-4" aria-hidden="true" />{t('lore.book.delete')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <BookTranslateDialog book={book} open={translateOpen} onOpenChange={setTranslateOpen} />
    </header>
  )
}
