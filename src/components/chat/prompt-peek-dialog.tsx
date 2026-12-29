
import { useEffect, useState } from 'react'
import { CircleNotch } from '@phosphor-icons/react'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useT } from '@/hooks/use-t'
import { promptPreview } from '@/lib/engine'
import { useWorldLive } from '@/lib/world'
import { MarkedPre, PromptSourcesPanel } from '@/components/chat/prompt-sources'
import { blockStates, cacheBoundary, partStates, type CacheState } from '@/lib/cache-boundary'
import { estimateTokens, formatTokens } from '@/lib/tokens'
import { cn } from '@/lib/utils'

type Preview = Awaited<ReturnType<typeof promptPreview>>

/** The block's place against the cache cut: words, not only a colour. */
function CacheTag({ state, within }: { state: CacheState; within: number }) {
  const t = useT()
  const text = state === 'cached' ? t('peek.cache.cached') : state === 'partial' ? t('peek.cache.endsIn', { n: Math.round(within * 100) }) : t('peek.cache.full')
  return (
    <span
      className={cn(
        'rounded px-1.5 text-caption font-medium',
        state === 'cached' && 'bg-teal-500/15 text-teal-700 dark:text-teal-300',
        state === 'partial' && 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
        state === 'new' && 'bg-muted text-muted-foreground',
      )}
      data-testid="cache-tag"
    >
      {text}
    </span>
  )
}

/**
 * The REAL assembled prompt for a chat, straight from the engine's preview
 * route — macros expanded, world info / summary / depth injections spliced,
 * exactly what the next generation would send. Every block renders its exact
 * text, fully expanded.
 */
export function PromptPeekDialog({
  open, onOpenChange, chatId, userText, messageId, title, cache,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  chatId: string | null
  /** optional not-yet-sent composer text, staged as the last user turn */
  userText?: string
  /** scope the assembly to one message: the prompt as of that point */
  messageId?: string
  title?: string
  /** What the provider's cache covered on the last reply: marks where in this prompt the cache ends (an approximation) */
  cache?: { cachedTokens: number; promptTokens: number }
}) {
  const t = useT()
  // the World DM's event is not in this preview: it joins the prompt when the reply is written
  const worldEvent = useWorldLive((s) => {
    const v = chatId ? s.views[chatId] : undefined
    return !!v && v.eventWaiting && v.settings.insert && v.settings.level !== 'off' && v.settings.level !== 'chronicler'
  })
  const [data, setData] = useState<Preview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // the source part whose marks are highlighted (index in sources.parts)
  const [active, setActive] = useState<number | null>(null)

  useEffect(() => {
    if (!open || !chatId) return
    setBusy(true)
    setError(null)
    setActive(null)
    promptPreview(chatId, { userText, messageId })
      .then(setData)
      .catch((e) => setError(String((e as Error).message ?? e)))
      .finally(() => setBusy(false))
  }, [open, chatId, userText, messageId])

  // msg: -1 = the system prompt, else the index in data.messages (what sourceSpans refer to)
  const blocks = data
    ? [
        ...(data.systemPrompt ? [{ role: 'system', content: data.systemPrompt, name: t('peek.system'), msg: -1 }] : []),
        ...data.messages.map((m, i) => ({ role: m.role, content: m.content, name: t('peek.message', { n: i + 1 }), msg: i })),
      ]
    : []
  const sized = blocks.map((b) => ({ msg: b.msg, tokens: estimateTokens(b.content), length: b.content.length }))
  const total = sized.reduce((a, b) => a + b.tokens, 0)
  const boundary = cache ? cacheBoundary(sized, cache.cachedTokens, cache.promptTokens) : null
  const states = boundary ? blockStates(sized, boundary) : null
  const sources = data?.sources?.parts.length ? data.sources : null
  const spans = data?.sourceSpans ?? []
  const partCache = boundary && sources ? partStates(sized, spans, sources.parts.length, boundary) : null
  // the block holding the first mark of the active part is the one to scroll to
  const firstBlock = active == null ? -2 : (blocks.find((b) => spans.some((s) => s.msg === b.msg && s.part === active))?.msg ?? -2)

  // Esc clears the highlight first; a second Esc closes the dialog
  useEffect(() => {
    if (active == null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      e.preventDefault()
      setActive(null)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [active])
  // the exact request envelope a generation would send from this state —
  // what the pretty blocks above are assembled from
  const rawRequest = data
    ? JSON.stringify(
        {
          model: data.model,
          ...(data.systemPrompt ? { systemPrompt: data.systemPrompt } : {}),
          messages: data.messages,
          ...(Object.keys(data.presetParams ?? {}).length ? { presetParams: data.presetParams } : {}),
          ...(data.reasoning ? { reasoning: data.reasoning } : {}),
          ...(data.thinkingBudget ? { thinkingBudget: data.thinkingBudget } : {}),
          ...(data.assistantPrefill ? { assistantPrefill: data.assistantPrefill } : {}),
          ...(data.tools?.length ? { tools: data.tools } : {}),
        },
        null,
        2,
      )
    : ''

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85dvh] flex-col sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-baseline gap-2">
            {title ?? t('u.promptPeekDialog.promptPeek')}
            {data && <span className="text-xs font-normal text-muted-foreground">{t('u.promptPeekDialog.presetLabel')} {data.presetName} · {formatTokens(total)} {t('u.promptPeekDialog.tokensUnit')} · {blocks.length} {t('u.promptPeekDialog.blocksUnit')}</span>}
          </DialogTitle>
        </DialogHeader>
        {boundary && (
          <p className="rounded-md border border-border bg-muted/30 px-2.5 py-2 text-xs text-muted-foreground" data-testid="cache-boundary-note">
            {t('u.promptPeekDialog.cacheCoversAbout')} <span className="font-medium text-foreground">{Math.round((boundary.at / boundary.total) * 100)}%</span> {t('u.promptPeekDialog.cacheCoversOf', { at: formatTokens(boundary.at), total: formatTokens(boundary.total) })}
            {t('u.promptPeekDialog.cacheLegend')}
          </p>
        )}
        {worldEvent && <p className="text-xs text-muted-foreground" data-testid="world-event-note">{t('world.promptNote')}</p>}
        <div className="min-h-0 flex-1 overflow-y-auto">
          {busy && (
            <p className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
              <CircleNotch className="size-4 animate-spin" aria-hidden="true" /> {t('u.promptPeekDialog.assembling')}
            </p>
          )}
          {error && <p className="p-4 text-sm text-destructive">{error}</p>}
          {data && !busy && (
            <div className="flex flex-col gap-2 pb-2">
              {sources && <PromptSourcesPanel sources={sources} total={total} active={active} onPick={setActive} cacheStates={partCache} />}
              {blocks.map((b, i) => (
                <div
                  key={i}
                  data-cache={states?.[i]}
                  className={cn(
                    'rounded-md border border-border px-2.5 py-2',
                    b.role === 'system' && 'bg-muted/30',
                    states?.[i] === 'cached' && 'border-l-4 border-l-teal-500',
                    states?.[i] === 'partial' && 'border-l-4 border-l-amber-500',
                    states?.[i] === 'new' && 'border-l-4 border-l-transparent',
                  )}
                >
                  <div className="mb-1 flex items-center gap-2">
                    <Badge variant={b.role === 'system' ? 'secondary' : b.role === 'user' ? 'outline' : 'outline'} className="text-caption">{b.role}</Badge>
                    <span className="text-caption text-muted-foreground">{b.name}</span>
                    {states && boundary && <CacheTag state={states[i]!} within={i === boundary.block ? boundary.within : 0} />}
                    <span className="ml-auto text-caption text-muted-foreground">{formatTokens(estimateTokens(b.content))} {t('u.promptPeekDialog.tokUnit')}</span>
                  </div>
                  <MarkedPre
                    text={b.content}
                    spans={sources ? spans.filter((s) => s.msg === b.msg) : undefined}
                    parts={sources?.parts}
                    active={active}
                    scrollToActive={b.msg === firstBlock}
                  />
                </div>
              ))}
              {rawRequest && (
                <details className="rounded-md border border-border px-2.5 py-2">
                  <summary className="cursor-pointer text-caption text-muted-foreground">{t('u.promptPeekDialog.rawRequest')}</summary>
                  <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-caption leading-relaxed text-muted-foreground">{rawRequest}</pre>
                </details>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
