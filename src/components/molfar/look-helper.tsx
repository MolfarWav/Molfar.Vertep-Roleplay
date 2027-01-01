// "Change with Molfar": the look of this chat, a layout on this device, or a new colour theme, asked for in words or
// picked from ready examples (#630). What comes back is only ever a list of known changes (lib/look/pack.js); it is
// drawn over the live screen and kept by one press. Closing, Escape and Cancel leave everything as it was.
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowCounterClockwise, ArrowRight, ArrowUUpLeft, CheckCircle, Eye, EyeSlash, Question, Warning } from '@phosphor-icons/react'
import { toast } from 'sonner'
import { PIN_BLOCKS, STRIP_LAYOUT, type DashPin } from '@/components/dashboard/dash-pins'
import { HelperDialog } from '@/components/molfar/helper-dialog'
import { PROSE_FONTS } from '@/components/theme-applier'
import { Button } from '@/components/ui/button'
import { InfoTip } from '@/components/ui/info-tip'
import { Input } from '@/components/ui/input'
import { Segmented } from '@/components/ui/setting-row'
import { useT } from '@/hooks/use-t'
import type { MsgKey } from '@/lib/i18n'
import { useLayoutVersion } from '@/lib/layout-history'
import { loadLayout } from '@/lib/layout-store'
import { useHelperRun, type HelperFail } from '@/lib/molfar/helper-run'
import { fetchLookModel, proposeLook } from '@/lib/look/api'
import { capsOf, scopesOf, type LookContext } from '@/lib/look/capabilities'
import { keepChat, keepLayout, keepReset, keepTheme, resetRows, takeBack, type Applied } from '@/lib/look/commit'
import { examplesFor, isBareHide } from '@/lib/look/examples'
import type { LookProposal, LookScope } from '@/lib/look/ops'
import { LK_NAME_MAX, LK_REQUEST_MAX, LK_SIZES } from '@/lib/look/pack.js'
import { clearPreview, showPreview, useLookPlaces } from '@/lib/look/preview'
import { readable, reviewOf, type Review, type ReviewRow } from '@/lib/look/review'
import { replyRef } from '@/lib/reply-model'
import { useApp } from '@/lib/store'
import { cn } from '@/lib/utils'

/** The chat on the screen now, '' when another page is. */
export const useOpenChatId = () => useApp((s) => (s.view === 'chat' ? s.activeChatId ?? '' : ''))

type Answer =
  | { kind: 'review'; review: Review; cannot?: string }
  | { kind: 'same' }
  | { kind: 'undone' }
  | { kind: 'question'; question: string; choices: { label: string; pick: () => void }[] }
  | { kind: 'scope'; scope: LookScope }
  | { kind: 'unsupported'; reason: string }
  | { kind: 'failed'; code: HelperFail; detail?: string }

const STRIP = STRIP_LAYOUT
/** The last change kept in this session: opening the window again still offers to take it back. */
let lastKept: Applied | null = null

export function LookHelper({ open, onOpenChange, start, view, chatId }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** the place offered first */
  start: LookScope
  /** the layout it was opened from; in a chat, the Dashboard strip when it is on the screen */
  view?: string
  /** the open chat, '' = none */
  chatId: string
}) {
  // mounted only while open: every opening starts clean, and closing it takes the preview and the running call away
  return open ? <LookWindow key={chatId + '|' + (view ?? '')} onClose={() => onOpenChange(false)} start={start} view={view} chatId={chatId} /> : null
}

function LookWindow({ onClose, start, view: from, chatId }: { onClose: () => void; start: LookScope; view?: string; chatId: string }) {
  const t = useT()
  const settings = useApp((s) => s.settings)
  const themes = useApp((s) => s.themes)
  const chat = useApp((s) => (chatId ? s.chats.find((c) => c.id === chatId) : undefined))
  const card = useApp((s) => s.characters.find((c) => c.id === chat?.characterId))
  const models = useApp((s) => s.models)
  const places = useLookPlaces()
  const layoutVersion = useLayoutVersion()
  const run = useHelperRun()

  const view = from ?? STRIP
  // below this width the strip is in the page but not on the screen (dash-mount.tsx)
  const narrow = typeof window !== 'undefined' && !window.matchMedia('(min-width: 1024px)').matches
  const items = view === STRIP && narrow ? undefined : places.layouts[view]
  const theme = themes.find((x) => x.id === settings.activeThemeId) ?? themes[0]!
  const ctx: LookContext = useMemo(() => ({
    settings, theme,
    ...(chat && !chat.archived ? { chat: { look: chat.look ?? null, blocks: Object.keys(places.blocks).filter((id) => places.blocks[id]! > 0 && !(narrow && id.startsWith('strip-'))) } } : {}),
    ...(items?.length ? { layout: { view, state: loadLayout(view), ids: items.map((i) => i.id) } } : {}),
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [settings, theme, chat, places, items, view, layoutVersion, narrow])
  const scopes = scopesOf(ctx)
  const [wanted, setWanted] = useState<LookScope>(start)
  const scope = scopes.includes(wanted) ? wanted : scopes[0]!
  const caps = capsOf(ctx, scope)!

  const [request, setRequest] = useState('')
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [name, setName] = useState('')
  const [old, setOld] = useState(false)
  const [saving, setSaving] = useState(false)
  const [kept, setShown] = useState(() => (lastKept && (lastKept.scope === 'chat' ? lastKept.chatId === chatId : lastKept.scope === 'layout' ? lastKept.view === view : true) ? lastKept : null))
  const setKept = (a: Applied | null) => { if (a) lastKept = a; setShown(a) }
  const [model, setModel] = useState<string | null>(null)
  useEffect(() => { let on = true; void fetchLookModel().then((m) => { if (on) setModel(m) }); return () => { on = false } }, [])

  // ── the preview: drawn from memory, gone with the window ──
  const review = answer?.kind === 'review' ? answer.review : null
  useEffect(() => {
    if (!review || old) return clearPreview()
    if (review.proposal.scope === 'chat') showPreview({ chat: { id: chatId, look: review.chat ?? null } })
    else if (review.proposal.scope === 'layout') showPreview({ layout: { view, state: review.layout! } })
    else showPreview({ theme: review.theme! })
  }, [review, old, chatId, view])
  useEffect(() => clearPreview, [])

  // the newest state for an answer that comes back seconds later
  const latest = useRef({ ctx, themes })
  latest.current = { ctx, themes }

  const label = (id: string) => (scope === 'layout' ? items?.find((i) => i.id === id)?.label : undefined) ?? t(id.startsWith('strip-') ? PIN_BLOCKS[id.slice(6) as DashPin][0] : `look.block.${id}` as MsgKey)
  const look = (proposal: LookProposal, cannot?: string) => {
    const r = reviewOf(latest.current.ctx, proposal, latest.current.themes)
    setKept(null)
    setOld(false)
    if (!r) return setAnswer({ kind: 'failed', code: 'format' })
    setWanted(proposal.scope)
    if (!r.rows.length) return setAnswer(cannot ? { kind: 'unsupported', reason: cannot } : { kind: 'same' })
    setName((n) => (proposal.scope === 'newTheme' ? proposal.name ?? (n || t('look.theme.mine')) : n))
    setAnswer({ kind: 'review', review: r, cannot })
  }

  const shownBlocks = caps.blocks.filter((b) => !b.hidden)
  const askWhich = () => {
    setKept(null)
    setAnswer({ kind: 'question', question: t('look.which'), choices: shownBlocks.map((b) => ({ label: label(b.id), pick: () => look({ version: 1, scope, changes: [{ op: 'hide', block: b.id }] }) })) })
  }
  const ask = async (words: string, where: LookScope = scope) => {
    const c = capsOf(latest.current.ctx, where)
    if (!c) return
    if (isBareHide(words) && c.blocks.some((b) => !b.hidden) && where === scope) return askWhich()
    setWanted(where)
    setAnswer(null)
    setKept(null)
    const r = await run.ask((signal) => proposeLook(words, c, signal))
    if (!r) return
    if (r.ok && r.model) setModel(r.model)
    if (!r.ok) return setAnswer({ kind: 'failed', code: r.code, detail: r.detail })
    const v = r.value
    if (v.kind === 'proposal') look(v.proposal, v.cannot)
    else if (v.kind === 'question') setAnswer({ kind: 'question', question: v.question, choices: v.choices.map((x) => ({ label: x, pick: () => void ask(`${words.slice(0, LK_REQUEST_MAX - 90)} (${x})`, where) })) })
    else setAnswer(v.kind === 'scope' ? { kind: 'scope', scope: v.scope } : { kind: 'unsupported', reason: v.reason })
  }

  const moveTo = (next: LookScope) => {
    run.stop()
    setWanted(next)
    setKept(null)
    // the same wish in the new place, when that place can take it
    const r = review ? reviewOf(ctx, { version: 1, scope: next, changes: review.proposal.changes }, themes) : null
    setOld(false)
    if (r?.rows.length) { setName((n) => n || t('look.theme.mine')); setAnswer({ kind: 'review', review: r }) } else setAnswer(null)
  }

  const done = (a: Applied | null) => {
    setSaving(false)
    if (!a) return void (scope === 'layout' && toast.error(t('look.notSaved')))
    setAnswer(null)
    setKept(a)
  }
  const keep = async () => {
    if (!review) return
    setSaving(true)
    if (scope === 'chat') done(await keepChat(chatId, review.diff))
    else if (scope === 'layout') done(keepLayout(view, ctx.layout!.ids, review.diff))
    else done(await keepTheme(review.theme!, name.trim() || t('look.theme.mine'), review.before))
  }
  const ids = ctx.layout?.ids ?? []
  const reset = async () => { setSaving(true); done(await keepReset(scope, chatId, view, ids)) }
  const undo = async () => {
    if (!kept) return
    setSaving(true)
    const ok = await takeBack(kept)
    setSaving(false)
    if (ok) { lastKept = null; setKept(null); setAnswer({ kind: 'undone' }) } else if (kept.scope === 'layout') toast.error(t('look.notSaved'))
  }
  const canReset = resetRows(scope, chatId, view, ids).length > 0
  const hidden = caps.blocks.filter((b) => b.hidden)

  const ref = model === null ? null : replyRef(model, models)
  const info = models.find((m) => m.ref === ref)
  const where = info?.location === 'local' ? t('look.model.local') : info?.location === 'remote' ? t('look.model.remote') : ''
  const quick = examplesFor(Object.fromEntries(scopes.map((s) => [s, capsOf(ctx, s)!])), capsOf(ctx, 'newTheme')!.colors.chatBg || '#000000')
  const cardTalk = scope === 'chat' && !!card?.colors?.dialogue && !!review?.rows.some((r) => r.kind === 'color' && r.what === 'quotes')
  const css = scope !== 'layout' && !!review && !!(settings.customCss.trim() || chat?.css?.trim() || (chat && card?.css?.trim()))

  return (
    <HelperDialog
      open
      onOpenChange={(o) => { if (!o) onClose() }}
      testId="look-helper"
      answerKey={answer ?? kept}
      title={t('look.title')}
      hint={t('look.hint')}
      returnFocus={() => [...document.querySelectorAll<HTMLElement>('[data-look-return]')].find((el) => el.offsetParent !== null) ?? null}
      scope={
        <div className="flex flex-col gap-1.5">
          <span className="text-body font-medium">{t('look.where')}</span>
          {scopes.length === 1 ? <span className="text-body">{t(`look.scope.${scope}`)}</span> : <Segmented label={t('look.where')} value={scope} onChange={moveTo} className="w-full [&>button]:flex-1 [&>button]:px-1.5 [&>button]:whitespace-normal"
            options={scopes.map((s) => ({ id: s, label: t(`look.scope.${s}`) }))} />}
          <p className="text-caption text-muted-foreground">{t(`look.scope.${scope}.hint`)}</p>
        </div>
      }
      request={{
        label: t('look.ask'), placeholder: t(`look.ask.${scope}`), value: request, max: LK_REQUEST_MAX, onChange: setRequest,
        onAsk: () => void ask(request), busy: run.busy, onStop: run.stop,
        blocked: model !== null && !ref ? t('look.model.none') : '',
        note: (
          <span className="flex min-w-0 items-start gap-1" data-testid="look-model">
            <span className="min-w-0 flex-1 wrap-anywhere">{ref ? t('look.model.by', { model: info?.id ?? ref }) : t('look.model.helper')}{where && ` · ${where}`} · {t('look.model.cost')}</span>
            <InfoTip label={t('look.sent.label')}>{t('look.sent')}</InfoTip>
          </span>
        ),
      }}
      quick={!review && !run.busy && (
        <div className="flex flex-col gap-1.5">
          <span className="text-caption text-muted-foreground">{t('look.quick')}</span>
          <div className="flex flex-wrap gap-1.5">
            {quick.map((e) => (
              <Button key={e.id} variant="outline" size="sm" className="max-md:h-10" data-testid={'look-quick-' + e.id} onClick={() => look({ ...e.proposal, ...(e.proposal.name ? { name: t('look.theme.forest') } : {}) })}>{t(`look.quick.${e.id}`)}</Button>
            ))}
            {shownBlocks.length > 0 && <Button variant="outline" size="sm" className="max-md:h-10" data-testid="look-quick-block" onClick={askWhich}>{t('look.quick.block')}</Button>}
          </div>
        </div>
      )}
      footer={(review || kept || canReset) && (
        <div className="flex flex-wrap items-center gap-2">
          {review && <>
            <Button size="lg" className="min-w-40 flex-1" disabled={saving} onClick={() => void keep()} data-testid="look-apply">{t(`look.keep.${scope}`)}</Button>
            <Button variant="outline" size="lg" onClick={onClose}>{t('look.cancel')}</Button>
          </>}
          {kept && <>
            <Button variant="outline" className="max-md:h-10" disabled={saving} onClick={() => void undo()} data-testid="look-undo"><ArrowUUpLeft aria-hidden="true" />{t('look.undo')}</Button>
            <Button variant="tonal" className="max-md:h-10" onClick={onClose}>{t('look.done')}</Button>
          </>}
          {!review && canReset && <Button variant="ghost" className="max-md:h-10" disabled={saving} onClick={() => void reset()} data-testid="look-reset"><ArrowCounterClockwise aria-hidden="true" />{t(`look.reset.${scope}`)}</Button>}
        </div>
      )}
    >
      {kept && (
        <p className="flex items-start gap-2 text-body" data-testid="look-kept">
          <CheckCircle className="mt-0.5 size-4 shrink-0 text-emerald-700 dark:text-emerald-300" weight="fill" aria-hidden="true" />
          <span>{kept.scope === 'newTheme' && kept.name ? t('look.kept.theme', { name: kept.name }) : t('look.kept')}{kept.skipped > 0 && ` ${t('look.skipped', { n: kept.skipped })}`}</span>
        </p>
      )}
      {answer?.kind === 'same' && <p className="text-body">{t('look.same')}</p>}
      {answer?.kind === 'undone' && <p className="text-body">{t('look.undone')}</p>}
      {answer?.kind === 'unsupported' && <p className="flex items-start gap-2 text-body" data-testid="look-cannot"><Warning className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" /><span>{t('look.cannot')} {answer.reason}</span></p>}
      {answer?.kind === 'failed' && (
        <div className="flex flex-col items-start gap-2" data-testid="look-failed">
          <p className="flex items-start gap-2 text-body"><Warning className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" /><span>{t(`look.fail.${answer.code}`)} {t('look.fail.kept')}</span></p>
          {answer.detail && answer.code !== 'format' && <p className="text-caption wrap-anywhere text-muted-foreground">{answer.detail}</p>}
          {answer.code !== 'no-model' && request.trim() && <Button variant="outline" size="sm" className="max-md:h-10" onClick={() => void ask(request)}>{t('look.retry')}</Button>}
        </div>
      )}
      {answer?.kind === 'scope' && (
        <div className="flex flex-col items-start gap-2">
          <p className="text-body">{t('look.otherScope', { name: t(`look.scope.${answer.scope}`) })}</p>
          <Button variant="tonal" size="sm" className="max-md:h-10" onClick={() => void ask(request, answer.scope)}>{t('look.otherScope.go')}</Button>
        </div>
      )}
      {answer?.kind === 'question' && (
        <div className="flex flex-col gap-2" role="group" aria-label={answer.question} data-testid="look-question">
          <p className="flex items-start gap-2 text-body"><Question className="mt-0.5 size-4 shrink-0 text-cta" aria-hidden="true" />{answer.question}</p>
          <div className="flex flex-wrap gap-1.5">
            {answer.choices.map((c) => <Button key={c.label} variant="outline" size="sm" className="h-auto min-h-8 max-w-full text-left whitespace-normal max-md:min-h-10" onClick={c.pick}>{c.label}</Button>)}
          </div>
        </div>
      )}
      {answer?.kind === 'review' && review && (
        <section aria-label={t('look.review')} className="flex flex-col gap-2" data-testid="look-review">
          <div className="flex items-center gap-2">
            <h3 className="min-w-0 flex-1 text-body font-semibold">{t('look.review')}</h3>
            <Button variant="ghost" size="sm" className="max-md:h-10" aria-pressed={old} onClick={() => setOld(!old)} data-testid="look-before">{old ? <EyeSlash aria-hidden="true" /> : <Eye aria-hidden="true" />}{t(old ? 'look.showNew' : 'look.showOld')}</Button>
          </div>
          {review.proposal.scope === 'newTheme' && (
            <label className="flex flex-col gap-1 text-body">{t('look.theme.name')}
              <Input value={name} maxLength={LK_NAME_MAX} onChange={(e) => setName(e.target.value)} className="h-9 max-md:h-10" />
            </label>
          )}
          <ul className="flex flex-col divide-y divide-border rounded-xl border border-border bg-card">
            {review.rows.map((r, i) => <Row key={i} row={r} label={label} />)}
          </ul>
          {review.weak && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-caption">
              <span className="min-w-0 flex-1 basis-40">{t('look.weak')}</span>
              <Button variant="outline" size="sm" className="max-md:h-10" onClick={() => look(readable(ctx, review, themes), answer.cannot)} data-testid="look-fix">{t('look.fix')}</Button>
            </div>
          )}
          {answer.cannot && <p className="text-caption text-muted-foreground">{t('look.cannot')} {answer.cannot}</p>}
          {review.ownOff.length > 0 && <p className="text-caption text-muted-foreground">{t('look.ownOff', { what: review.ownOff.map((id) => t(`look.token.${id}`)).join(', ') })}</p>}
          {cardTalk && <p className="text-caption text-muted-foreground">{t('look.cardTalk')}</p>}
          {css && <p className="text-caption text-muted-foreground">{t('look.css')}</p>}
        </section>
      )}
      {!review && hidden.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-border px-3 py-2 text-caption" data-testid="look-hidden">
          <span className="min-w-0 flex-1 basis-32 text-muted-foreground">{t(scope === 'chat' ? 'look.hidden.here' : 'look.hidden.device', { n: hidden.length })}: {hidden.map((b) => label(b.id)).join(', ')}</span>
          <Button variant="outline" size="sm" className="max-md:h-10" onClick={() => look({ version: 1, scope, changes: hidden.map((b) => ({ op: 'show', block: b.id })) })}>{t('look.hidden.restore')}</Button>
        </div>
      )}
    </HelperDialog>
  )
}

const Swatch = ({ color }: { color?: string }) => color
  ? <span className="inline-flex items-center gap-1"><span aria-hidden="true" className="size-4 shrink-0 rounded border border-border" style={{ backgroundColor: color }} /><span className="font-mono">{color}</span></span>
  : <span>—</span>

function Row({ row, label }: { row: ReviewRow; label: (id: string) => string }) {
  const t = useT()
  const name = row.kind === 'color' ? t(`look.token.${row.what}`) : row.kind === 'size' ? t(`look.size.${row.what}` as MsgKey) : row.kind === 'font' ? t('look.font') : row.kind === 'order' ? t('look.order') : label(row.what)
  const arrow = <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" role="img" aria-label={t('look.becomes')} />
  const unit = row.kind === 'size' ? LK_SIZES[row.what as keyof typeof LK_SIZES].unit : ''
  const weak = row.kind === 'color' && row.contrast && !row.contrast.ok
  return (
    <li className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2 text-caption" data-look-row={row.kind}>
      <span className="min-w-0 flex-1 basis-28 text-body">{name}</span>
      <span className="flex flex-wrap items-center gap-1.5 tabular-nums">
        {row.kind === 'color' && (row.before === row.after ? <Swatch color={row.after} /> : <><Swatch color={row.before} />{arrow}<Swatch color={row.after} /></>)}
        {row.kind === 'size' && <>{row.before}{unit}{arrow}<b>{row.after}{unit}</b></>}
        {row.kind === 'font' && <>{PROSE_FONTS.find((f) => f.id === row.before)?.label}{arrow}<b>{PROSE_FONTS.find((f) => f.id === row.after)?.label}</b></>}
        {row.kind === 'hidden' && <>{t(row.after ? 'look.shown' : 'look.hidden')}{arrow}<b>{t(row.after ? 'look.hidden' : 'look.shown')}</b></>}
        {row.kind === 'folded' && <>{t(row.after ? 'look.unfolded' : 'look.folded')}{arrow}<b>{t(row.after ? 'look.folded' : 'look.unfolded')}</b></>}
        {row.kind === 'order' && <b className="wrap-anywhere">{row.after.map(label).join(', ')}</b>}
      </span>
      {row.kind === 'color' && row.contrast && (
        <span className={cn('flex w-full items-center gap-1', weak ? 'text-amber-700 dark:text-amber-300' : 'text-muted-foreground')}>
          {weak && <Warning className="size-3.5 shrink-0" weight="fill" aria-hidden="true" />}
          {t(weak ? 'look.contrast.weak' : 'look.contrast.ok', { n: row.contrast.ratio.toFixed(1), on: t(`look.token.${row.contrast.on}`) })}
        </span>
      )}
    </li>
  )
}
