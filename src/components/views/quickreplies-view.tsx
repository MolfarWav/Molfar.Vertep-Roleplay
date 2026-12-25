import { useState } from 'react'

import { Plus, Trash, Lightning } from '@phosphor-icons/react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { InfoTip } from '@/components/ui/info-tip'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Switch } from '@/components/ui/switch'
import { Checkbox } from '@/components/ui/checkbox'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Pager, clampPage } from '@/components/ui/pager'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useApp } from '@/lib/store'
import { SectionPage, PaneTitle } from '@/components/shell/section-page'
import { uid } from '@/lib/tokens'
import { useConfirm } from '@/components/ui/confirm'
import { useT } from '@/hooks/use-t'
import type { QuickReply, QuickReplySet } from '@/lib/types'

const EVENTS = ['onStartup', 'onUser', 'onAi', 'onChatChange'] as const

export function QuickRepliesView() {
  const qrSets = useApp((s) => s.qrSets)
  const [confirm, confirmDialog] = useConfirm()
  const updateQRSet = useApp((s) => s.updateQRSet)
  const addQRSet = useApp((s) => s.addQRSet)
  const deleteQRSet = useApp((s) => s.deleteQRSet)
  const t = useT()

  const undo = (message: string, run: () => void) => toast.success(message, { action: { label: t('sc.undo'), onClick: run } })
  const newSet = () => { addQRSet(); toast.success(t('sc.setCreated')) }
  const removeReply = (set: QuickReplySet, reply: QuickReply) => {
    const at = set.replies.findIndex((x) => x.id === reply.id)
    updateQRSet(set.id, { replies: set.replies.filter((x) => x.id !== reply.id) })
    undo(t('sc.deleted', { name: reply.label }), () => {
      const now = useApp.getState().qrSets.find((q) => q.id === set.id)
      if (!now || now.replies.some((x) => x.id === reply.id)) return
      updateQRSet(set.id, { replies: [...now.replies.slice(0, at), reply, ...now.replies.slice(at)] })
    })
  }
  const removeSet = (set: QuickReplySet) => {
    const at = useApp.getState().qrSets.findIndex((q) => q.id === set.id)
    deleteQRSet(set.id)
    undo(t('sc.deleted', { name: set.name }), () => {
      const now = useApp.getState().qrSets
      if (now.some((q) => q.id === set.id)) return
      useApp.setState({ qrSets: [...now.slice(0, at), set, ...now.slice(at)] })
      updateQRSet(set.id, {}) // marks the library as edited, so it is saved and not overwritten by a reload
    })
  }

  // shortcut sets accumulate; page the editor list (each set is a big card)
  const QR_PAGE = 10
  const [qrPage, setQrPage] = useState(0)
  const pagedSets = qrSets.slice(clampPage(qrPage, qrSets.length, QR_PAGE) * QR_PAGE, (clampPage(qrPage, qrSets.length, QR_PAGE) + 1) * QR_PAGE)

  return (
    <SectionPage section="quickreplies" count={qrSets.length}>
    <div className="flex h-full min-h-0 flex-col">
      {/* header scrolls WITH the sets (mobile keyboard room) */}
      <ScrollArea className="min-h-0 flex-1">
      <header className="flex items-center gap-2 border-b border-border px-4 py-2.5">
        <PaneTitle section="quickreplies" count={t('sc.count', { n: qrSets.length })} icon={<Lightning className="size-4 text-primary" aria-hidden="true" />} />
        <Button data-guide="shortcuts.new" size="sm" className="ml-auto" onClick={newSet}>
          <Plus className="size-4" aria-hidden="true" />{t('sc.newSet')}
        </Button>
      </header>
        <div className="mx-auto flex max-w-3xl flex-col gap-4 p-4">
          {qrSets.length === 0 && (
            <Empty className="border" data-testid="qr-empty">
              <EmptyHeader>
                <EmptyMedia variant="icon"><Lightning aria-hidden="true" /></EmptyMedia>
                <EmptyTitle>{t('sc.emptyTitle')}</EmptyTitle>
                <EmptyDescription>{t('sc.emptyDesc')}</EmptyDescription>
              </EmptyHeader>
              <Button size="sm" onClick={newSet}>
                <Plus className="size-4" aria-hidden="true" />{t('sc.newSet')}
              </Button>
            </Empty>
          )}
          {pagedSets.map((set) => (
            <section key={set.id} className="flex flex-col gap-2 rounded-lg border border-border p-3">
              <div className="flex items-center gap-2">
                <Input value={set.name} onChange={(e) => updateQRSet(set.id, { name: e.target.value })} className="h-8 w-48 text-sm font-medium" aria-label={t('sc.setName')} />
                <label className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
                  <Switch checked={set.enabled} onCheckedChange={(v) => updateQRSet(set.id, { enabled: v })} aria-label={t('sc.showIn') + ': ' + set.name} />
                  {t('sc.showIn')}
                </label>
                <Button
                  variant="ghost" size="sm" className="size-7 p-0 text-destructive max-md:size-10"
                  onClick={() => void confirm({
                    title: t('sc.deleteSetQ', { name: set.name }),
                    description: t('sc.deleteSetHint'),
                  }).then((yes) => { if (yes) removeSet(set) })}
                  aria-label={t('sc.delete', { name: set.name })}
                >
                  <Trash className="size-3.5" aria-hidden="true" />
                </Button>
              </div>
              <ul className="flex flex-col gap-1.5">
                {set.replies.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-2 rounded-md border border-border px-2 py-1.5">
                    <input
                      type="color"
                      value={r.color}
                      onChange={(e) => updateQRSet(set.id, { replies: set.replies.map((x) => x.id === r.id ? { ...x, color: e.target.value } : x) })}
                      aria-label={t('sc.color')}
                      className="size-6 cursor-pointer self-end rounded border-0 bg-transparent p-0 max-md:size-10"
                    />
                    <label className="flex flex-col gap-0.5 text-caption text-muted-foreground">
                      {t('sc.label')}
                    <Input
                      value={r.label}
                      placeholder={t('sc.labelExample')}
                      onChange={(e) => updateQRSet(set.id, { replies: set.replies.map((x) => x.id === r.id ? { ...x, label: e.target.value } : x) })}
                      className="h-7 w-36 text-xs text-foreground max-md:h-10"
                    />
                    </label>
                    <label className="flex min-w-40 flex-1 flex-col gap-0.5 text-caption text-muted-foreground">
                      {t('sc.message')}
                    <Input
                      value={r.message}
                      placeholder={t('sc.messageExample')}
                      onChange={(e) => updateQRSet(set.id, { replies: set.replies.map((x) => x.id === r.id ? { ...x, message: e.target.value } : x) })}
                      className="h-7 text-xs text-foreground max-md:h-10"
                    />
                    </label>
                    <Select value={r.mode} onValueChange={(v) => updateQRSet(set.id, { replies: set.replies.map((x) => x.id === r.id ? { ...x, mode: v as never } : x) })}>
                      <SelectTrigger className="h-7 w-44 self-end text-xs max-md:h-10" aria-label={t('sc.mode')}><SelectValue>{r.mode === 'send' ? t('sc.send') : t('sc.insert')}</SelectValue></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="send">{t('sc.send')}</SelectItem>
                        <SelectItem value="insert">{t('sc.insert')}</SelectItem>
                      </SelectContent>
                    </Select>
                    <Button
                      variant="ghost" size="sm" className="size-7 self-end p-0 text-destructive max-md:size-10"
                      onClick={() => removeReply(set, r)}
                      aria-label={t('sc.delete', { name: r.label })}
                    >
                      <Trash className="size-3.5" aria-hidden="true" />
                    </Button>
                    <div className="flex w-full flex-wrap items-center gap-3 pl-8 text-caption text-muted-foreground">
                      <span>{t('sc.auto')}</span>
                      {EVENTS.map((k) => (
                        <label key={k} className="flex items-center gap-1 max-md:min-h-10">
                          <Checkbox
                            checked={r.autoExecute[k]}
                            onCheckedChange={(v) => updateQRSet(set.id, { replies: set.replies.map((x) => x.id === r.id ? { ...x, autoExecute: { ...x.autoExecute, [k]: !!v } } : x) })}
                            aria-label={`${r.label}: ${t(`sc.ev.${k}`)}`}
                          />
                          {t(`sc.ev.${k}`)}
                        </label>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
              <Button
                variant="outline" size="sm" className="w-fit text-xs"
                onClick={() => updateQRSet(set.id, { replies: [...set.replies, { id: uid('qr'), label: t('sc.newReply'), message: '', color: '#7fb8d9', mode: 'send', autoExecute: { onStartup: false, onUser: false, onAi: false, onChatChange: false } }] })}
              >
                <Plus className="size-3.5" aria-hidden="true" />{t('sc.addReply')}
              </Button>
            </section>
          ))}
          <Pager total={qrSets.length} page={clampPage(qrPage, qrSets.length, QR_PAGE)} pageSize={QR_PAGE} onPage={setQrPage} />
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <p>{t('sc.autoHint')}</p>
            <InfoTip label={t('sc.autoMore')}>
              <p>{t('sc.autoEvents')}</p>
              <p>{t('sc.autoSlash')}</p>
            </InfoTip>
          </div>
        </div>
      </ScrollArea>
    {confirmDialog}
    </div>
    </SectionPage>
  )
}
