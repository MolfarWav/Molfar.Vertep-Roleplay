// What the Dashboard told the model for this very reply (#706), in the reply's Generation data. The prompt peek builds the Dashboard's
// note anew from today's state; this is the text that went, kept by plugins/relations for the newest replies of a chat.

import { useEffect, useState } from 'react'
import { CaretRight } from '@phosphor-icons/react'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { useT } from '@/hooks/use-t'
import { j } from '@/lib/engine'
import { partLabel } from '@/lib/prompt-part-label'
import { estimateTokens, formatTokens } from '@/lib/tokens'

export interface SentItem { at: number; cont?: boolean; parts: { label: string; text: string }[] }

/** The kept texts, or one line that there are none. */
export function SentList({ items }: { items: SentItem[] }) {
  const t = useT()
  if (!items.length) return <p className="text-xs text-muted-foreground" data-testid="sent-none">{t('sent.none')}</p>
  return (
    <div className="flex min-w-0 flex-col gap-2">
      {items.map((item) => (
        <div key={item.at} className="flex min-w-0 flex-col gap-1">
          {item.cont && <p className="text-xs text-muted-foreground">{t('sent.cont')}</p>}
          {item.parts.map((p) => (
            <Collapsible key={p.label} className="min-w-0 border border-border">
              <CollapsibleTrigger className="group flex min-h-10 w-full items-center gap-2 px-2.5 text-left text-sm hover:bg-muted">
                <CaretRight className="size-3.5 shrink-0 transition-transform group-data-[panel-open]:rotate-90" aria-hidden="true" />
                <span className="min-w-0 flex-1 break-words">{partLabel(p.label)}</span>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">≈ {formatTokens(estimateTokens(p.text))}</span>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <pre className="max-h-80 overflow-auto border-t border-border px-2.5 py-2 font-mono text-xs leading-snug break-words whitespace-pre-wrap">{p.text}</pre>
              </CollapsibleContent>
            </Collapsible>
          ))}
        </div>
      ))}
    </div>
  )
}

/** Mounted only while the dialog is open: the read happens then. An older plugin has no such route, and the block stays out. */
export function SentNotes({ chatId, messageId, swipe }: { chatId: string; messageId: string; swipe: number }) {
  const t = useT()
  const [items, setItems] = useState<SentItem[] | null>(null)
  useEffect(() => {
    let live = true
    setItems(null)
    j<{ items?: SentItem[] }>(`/dashboard/sent?chatId=${encodeURIComponent(chatId)}&message=${encodeURIComponent(messageId)}`)
      .then((r) => { if (live) setItems(Array.isArray(r.items) ? r.items : null) })
      .catch(() => {})
    return () => { live = false }
  }, [chatId, messageId, swipe])
  if (!items) return null
  return (
    <section className="flex min-w-0 flex-col gap-1.5 border-t border-border pt-3" data-testid="sent-notes">
      <h3 className="text-sm font-medium">{t('sent.title')}</h3>
      <p className="text-xs text-muted-foreground">{t('sent.hint')}</p>
      <SentList items={items} />
    </section>
  )
}
