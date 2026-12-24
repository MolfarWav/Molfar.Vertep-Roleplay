// Everything the card editor can do with the card besides chatting, in one popup of tiles: a coloured icon, a name and a
// line saying what it does. Translate and Export open a second page inside the same popup (they have choices to make).

import { useState, type ReactNode } from 'react'
import {
  ArrowLeft, ClipboardText, ClockCounterClockwise, Copy, Export, FileCode, FileZip, Gauge, Image as ImageIcon, Layout, SquaresFour, Translate, Trash,
} from '@phosphor-icons/react'
import { toast } from 'sonner'
import { TranslateForm, useCardTranslate } from '@/components/character/translate-menu'
import { CardKindMenu } from '@/components/dashboard/card-kind'
import { ActionTile } from '@/components/ui/action-tile'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Switch } from '@/components/ui/switch'
import { useT } from '@/hooks/use-t'
import { markProfileSections, setMarkProfileSections } from '@/lib/export-prefs'
import { profileOf } from '@/lib/profile'
import type { Character } from '@/lib/types'
import { cn, copyText } from '@/lib/utils'

export type ExportKind = 'png' | 'charx' | 'json'
type Page = 'all' | 'translate' | 'export'

export function CardActions({ c, dirty, onVersions, onTokens, onDuplicate, onExport, onLayout, onDelete }: {
  c: Character
  /** unsaved changes: a translation works on the saved card, so it waits */
  dirty: boolean
  onVersions: () => void
  onTokens: () => void
  onDuplicate: () => void
  onExport: (kind: ExportKind) => void
  onLayout: () => void
  onDelete: () => void
}) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [page, setPage] = useState<Page>('all')
  // a choice kept between exports, offered only for a card with a profile (#105)
  const [marks, setMarks] = useState(markProfileSections)
  const tr = useCardTranslate(c)
  const close = () => setOpen(false)
  const act = (fn: () => void) => () => { close(); fn() }
  const copyId = () => {
    close()
    void copyText(c.id).then((ok) => (ok ? toast.success(t('editor.idCopied', { id: c.id })) : toast.error(t('msg.copyFailed'))))
  }
  const sub = (title: string, body: ReactNode) => (
    <div className="flex flex-col gap-3 p-1">
      <button type="button" onClick={() => setPage('all')} className="flex h-9 items-center gap-2 self-start rounded-md pr-3 text-sm font-semibold hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:h-10" aria-label={t('ca.back')}>
        <ArrowLeft className="ml-1 size-4" aria-hidden="true" />{title}
      </button>
      {body}
    </div>
  )
  return (
    <>
      <Popover open={open} onOpenChange={(o) => { setOpen(o); if (o) { setPage('all'); setMarks(markProfileSections()) } }}>
        <PopoverTrigger render={
          <Button variant="outline" className="h-11 shrink-0 gap-2 max-md:size-11 max-md:p-0" aria-label={t('ca.title')} data-testid="card-actions">
            <SquaresFour className="size-5" weight="fill" aria-hidden="true" /><span className="max-md:hidden">{t('ca.title')}</span>
          </Button>
        } />
        <PopoverContent align="end" className={cn('max-h-[min(38rem,80dvh)] max-w-[calc(100vw-1rem)] overflow-y-auto p-2', page === 'all' ? 'w-[30rem]' : 'w-80')} data-testid="card-actions-popup">
          {page === 'translate' ? sub(t('tr.button'), <TranslateForm tr={tr} blocked={dirty} onDone={close} />)
            : page === 'export' ? sub(t('editor.exportShort'), (
              <div className="flex flex-col gap-1">
                <ActionTile icon={ImageIcon} tone="teal" label={t('ce.exp.png')} hint={t('ce.exp.pngHint')} onClick={act(() => onExport('png'))} />
                <ActionTile icon={FileZip} tone="violet" label={t('ce.exp.charx')} hint={t('ce.exp.charxHint')} onClick={act(() => onExport('charx'))} />
                <ActionTile icon={FileCode} tone="sky" label={t('ce.exp.json')} hint={t('ce.exp.jsonHint')} onClick={act(() => onExport('json'))} />
                {!!profileOf(c) && (
                  <label className="mt-1 flex items-start justify-between gap-3 border-t border-border p-2 pt-3">
                    <span className="min-w-0">
                      <span className="block text-sm font-medium">{t('ex.markSections')}</span>
                      <span className="block text-xs text-muted-foreground">{t('ex.markSectionsTip')}</span>
                    </span>
                    <Switch checked={marks} onCheckedChange={(v) => { setMarks(v); setMarkProfileSections(v) }} aria-label={t('ex.markSections')} />
                  </label>
                )}
              </div>
            )) : (
              <>
                {!c.isGroup && (
                  <div className="flex items-center justify-between gap-2 border-b border-border px-2 pb-2 text-sm md:hidden">
                    {t('ca.kind')}<CardKindMenu c={c} />
                  </div>
                )}
                <div className="grid grid-cols-2 gap-1">
                  {!c.isGroup && <ActionTile icon={Translate} tone="sky" label={t('tr.button')} hint={t('ca.translateHint')} onClick={() => setPage('translate')} />}
                  <ActionTile icon={ClockCounterClockwise} tone="violet" label={t('editor.versionsShort')} hint={t('ca.versionsHint')} onClick={act(onVersions)} />
                  <ActionTile icon={Gauge} tone="amber" label={t('ce.tokenReport')} hint={t('ca.tokensHint')} onClick={act(onTokens)} />
                  {!c.isGroup && <ActionTile icon={Copy} tone="emerald" label={t('editor.duplicateShort')} hint={t('ca.duplicateHint')} onClick={act(onDuplicate)} />}
                  {!c.isGroup && <ActionTile icon={Export} tone="teal" label={t('editor.exportShort')} hint={t('ca.exportHint')} onClick={() => setPage('export')} />}
                  <ActionTile icon={ClipboardText} tone="slate" label={t('ca.copyId')} hint={t('ca.copyIdHint')} onClick={copyId} />
                  <ActionTile icon={Layout} tone="pink" label={t('ca.layout')} hint={t('ca.layoutHint')} onClick={act(onLayout)} />
                  <ActionTile icon={Trash} tone="neutral" danger label={t('ca.delete')} hint={t('ca.deleteHint')} onClick={act(onDelete)} />
                </div>
              </>
            )}
        </PopoverContent>
      </Popover>
      {tr.confirmDialog}
    </>
  )
}
