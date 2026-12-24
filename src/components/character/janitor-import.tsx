// "Import from JanitorAI": the site sends the character to Vertep as if Vertep were the user's AI model (its own API
// proxy setting), so nothing here reads the site. The engine opens the address (GET/POST/DELETE /card-catch); this
// window shows what to paste there, waits, and lets the user check the card before it is written.

import { useCallback, useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { ArrowLineUp, ArrowSquareOut, CircleNotch, Copy, ImageSquare, Plus, Trash, WarningCircle } from '@phosphor-icons/react'
import { toast } from 'sonner'
import { KeyChips } from '@/components/lore/key-chips'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useT } from '@/hooks/use-t'
import { importCardFiles } from '@/lib/card-import'
import { ApiError, fileToDataUrl, j } from '@/lib/engine'
import { isJanitorLink, janitorCard, nameFromLink, newLore, readJanitorPrompt, suggestKeys, userMentions, type JanitorDraft, type LoreDraft, type PromptMessage } from '@/lib/janitor-card'
import { addKeys } from '@/lib/lore-entry'
import { askMolfar, canAskMolfar } from '@/lib/shell-bridge'
import { useApp } from '@/lib/store'
import { estimateTokens, formatTokens } from '@/lib/tokens'
import { copyText } from '@/lib/utils'

/** The engine's CatchState (src/card-catch.ts there). */
interface CatchState {
  status: 'off' | 'starting' | 'waiting' | 'no-tunnel' | 'failed'
  url?: string
  key?: string
  /** The address works only in a browser on the computer where the engine runs. */
  local?: boolean
  error?: string
  caught?: { seq: number; at: number; messages: PromptMessage[] }
}

const INSTALL_PAGE = 'https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/'
const installCommand = (): string => {
  const p = navigator.userAgent
  if (/Windows/i.test(p)) return 'winget install --id Cloudflare.cloudflared'
  return /Mac/i.test(p) ? 'brew install cloudflared' : ''
}
/** The browser runs on the engine's own computer: the site's page can reach it with no tunnel. */
const SAME_COMPUTER = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)
const FIELDS = ['description', 'scenario', 'exampleDialogue', 'firstMessage'] as const

function CopyRow({ label, value }: { label: string; value: string }) {
  const t = useT()
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className="w-24 shrink-0 text-xs text-muted-foreground">{label}</span>
      <code className="min-w-0 flex-1 truncate rounded-md border bg-muted/40 px-2 py-1.5 text-xs" title={value}>{value}</code>
      <Button variant="outline" size="icon-sm" className="max-md:size-10" aria-label={t('janitor.copy', { what: label })} title={t('janitor.copy', { what: label })}
        onClick={() => void copyText(value).then((ok) => { if (ok) toast.success(t('janitor.copied', { what: label })); else toast.error(t('janitor.copyFailed')) })}>
        <Copy className="size-4" aria-hidden="true" />
      </Button>
    </div>
  )
}

const Step = ({ n, children }: { n: number; children: ReactNode }) => (
  <li className="flex gap-3">
    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold" aria-hidden="true">{n}</span>
    <div className="flex min-w-0 flex-1 flex-col gap-2 pt-0.5">{children}</div>
  </li>
)

/** The entries that came with the message: what each says, and the words that will wake it up in Vertep. */
function LoreList({ list, names, onChange }: { list: LoreDraft[]; names: string[]; onChange: (list: LoreDraft[]) => void }) {
  const t = useT()
  const set = (i: number, p: Partial<LoreDraft>) => onChange(list.map((e, n) => (n === i ? { ...e, ...p } : e)))
  const offers = list.map((e) => suggestKeys(e.content, names).filter((k) => addKeys(e.keys, [k]).length > e.keys.length))
  const icon = 'max-md:size-10'
  return (
    <section className="flex min-w-0 flex-col gap-2" aria-labelledby="janitor-lore-title" data-testid="janitor-lore">
      <h3 id="janitor-lore-title" className="text-sm font-medium">{t('janitor.lorebook')} <span className="font-normal text-muted-foreground">{t('janitor.loreCount', { n: list.length })}</span></h3>
      <p className="text-xs text-muted-foreground">{t(list.length ? 'janitor.loreHint' : 'janitor.loreEmpty')}</p>
      {list.map((e, i) => (
        <div key={i} className="flex min-w-0 flex-col gap-2 rounded-lg border p-2">
          <div className="flex items-start gap-1">
            <div className="min-w-0 flex-1">
              <KeyChips keys={e.keys} onChange={(keys) => set(i, { keys })} label={t('janitor.loreKeys', { n: i + 1 })} placeholder={t('janitor.loreAlways')} />
            </div>
            {i > 0 && (
              <Button variant="ghost" size="icon-sm" className={icon} aria-label={t('janitor.loreJoin')} title={t('janitor.loreJoin')}
                onClick={() => onChange(list.flatMap((x, n) => (n === i ? [] : n === i - 1 ? [{ keys: addKeys(x.keys, e.keys), content: `${x.content}\n\n${e.content}` }] : [x])))}>
                <ArrowLineUp className="size-4" aria-hidden="true" />
              </Button>
            )}
            <Button variant="ghost" size="icon-sm" className={icon} aria-label={t('janitor.loreRemove')} title={t('janitor.loreRemove')} onClick={() => onChange(list.filter((_, n) => n !== i))}>
              <Trash className="size-4" aria-hidden="true" />
            </Button>
          </div>
          {offers[i]!.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              {t('janitor.loreOffer')}
              {offers[i]!.map((k) => (
                <Button key={k} variant="outline" size="xs" className="max-md:h-10" onClick={() => set(i, { keys: addKeys(e.keys, [k]) })}>
                  <Plus className="size-3" aria-hidden="true" />{k}
                </Button>
              ))}
            </div>
          )}
          <Textarea value={e.content} rows={3} aria-label={t('janitor.loreText', { n: i + 1 })} className="field-sizing-fixed text-xs" onChange={(x) => set(i, { content: x.target.value })} />
        </div>
      ))}
    </section>
  )
}

export function JanitorImportDialog({ open, onOpenChange, link = '' }: { open: boolean; onOpenChange: (open: boolean) => void; link?: string }) {
  const t = useT()
  const hydrate = useApp((s) => s.hydrate)
  const openCharacterOnTab = useApp((s) => s.openCharacterOnTab)
  const [state, setState] = useState<CatchState>({ status: 'off' })
  const [asking, setAsking] = useState(false)
  const [local, setLocal] = useState(SAME_COMPUTER)
  const [draft, setDraft] = useState<JanitorDraft | null>(null)
  /** The draft as a poll sees it, and the name it arrived with (the user may change it in the field). */
  const shown = useRef<{ draft: JanitorDraft; name: string } | null>(null)
  const [avatar, setAvatar] = useState('')
  const [saving, setSaving] = useState(false)
  /** The last character already shown or saved: a poll does not bring it back. */
  const seen = useRef(0)
  const fileRef = useRef<HTMLInputElement>(null)
  const page = isJanitorLink(link) ? link.trim() : ''

  const take = useCallback((s: CatchState) => {
    setState(s)
    if (!s.caught || s.caught.seq <= seen.current) return
    // the link names the first character only
    const next = readJanitorPrompt(s.caught.messages, s.caught.seq === 1 ? nameFromLink(page) : '')
    const now = shown.current
    if (now) {
      // one more message in the same chat brings more of its lorebook; another character waits its turn
      if (next.name !== now.name) return
      seen.current = s.caught.seq
      const fresh = newLore(now.draft.lorebook, next.lorebook)
      if (fresh.length) toast.success(t('janitor.loreAdded', { n: fresh.length })); else toast(t('janitor.loreNone'))
      setDraft({ ...now.draft, lorebook: [...now.draft.lorebook, ...fresh], userName: now.draft.userName || next.userName })
      return
    }
    seen.current = s.caught.seq
    shown.current = { draft: next, name: next.name }
    setDraft(next)
    setAvatar('')
  }, [page, t])

  useEffect(() => {
    if (!draft) shown.current = null
    else if (shown.current) shown.current.draft = draft
  }, [draft])

  // the address lives as long as the window
  useEffect(() => {
    if (!open) return
    return () => {
      seen.current = 0
      setState({ status: 'off' })
      setLocal(SAME_COMPUTER)
      setDraft(null)
      setAvatar('')
      void j('/card-catch', { method: 'DELETE' }).catch(() => { /* it closes by itself */ })
    }
  }, [open])

  const polling = open && (state.status === 'starting' || state.status === 'waiting')
  useEffect(() => {
    if (!polling) return
    let alive = true
    const id = setInterval(() => {
      j<CatchState>('/card-catch').then((s) => {
        if (alive) take(s.status === 'off' ? { status: 'failed', error: t('janitor.expired') } : s)
      }).catch(() => { /* a missed poll: the next one asks again */ })
    }, 1500)
    return () => { alive = false; clearInterval(id) }
  }, [polling, take]) // eslint-disable-line react-hooks/exhaustive-deps

  const start = async (here = local) => {
    setAsking(true)
    setLocal(here)
    try {
      seen.current = 0
      take(await j<CatchState>('/card-catch', { method: 'POST', body: JSON.stringify({ local: here }) }))
    } catch (e) {
      setState({ status: 'failed', error: e instanceof ApiError && e.status === 404 ? t('janitor.oldEngine') : String((e as Error).message ?? e) })
    } finally { setAsking(false) }
  }

  const usePicture = async (file: File | undefined) => {
    if (!file) return
    try { setAvatar(await fileToDataUrl(file, 512)) } catch { toast.error(t('janitor.badPicture')) }
  }
  // on the document, not the window: when a character arrives nothing in it has the focus yet
  const wantsPicture = open && !!draft
  useEffect(() => {
    if (!wantsPicture) return
    const onPaste = (e: ClipboardEvent) => {
      const file = Array.from(e.clipboardData?.files ?? []).find((f) => f.type.startsWith('image/'))
      if (!file) return
      e.preventDefault()
      void usePicture(file)
    }
    document.addEventListener('paste', onPaste)
    return () => document.removeEventListener('paste', onPaste)
  }, [wantsPicture]) // eslint-disable-line react-hooks/exhaustive-deps

  // a picture file or a picture out of a page; text dragged between the fields is left alone
  const carriesPicture = (e: DragEvent) => !!draft && ['Files', 'text/uri-list'].some((k) => e.dataTransfer.types.includes(k))
  const onDrop = (e: DragEvent) => {
    if (!carriesPicture(e)) return
    e.preventDefault()
    const file = Array.from(e.dataTransfer.files).find((f) => f.type.startsWith('image/'))
    // dragged out of a page, some browsers hand over its address alone, and the app does not read the site
    if (file) void usePicture(file); else toast(t('janitor.dropLink'))
  }

  const save = async (next: boolean) => {
    if (!draft) return
    setSaving(true)
    try {
      const file = 'janitor.json'
      const r = await importCardFiles([new File([JSON.stringify(janitorCard(draft))], file, { type: 'application/json' })], hydrate, {
        quiet: true, ...(page && seen.current === 1 ? { source: page } : {}), ...(avatar ? { avatars: { [file]: avatar } } : {}),
      })
      const id = r.characters[0]
      if (!id) throw new Error(r.errors[0] ?? t('janitor.notSaved'))
      const name = draft.name.trim()
      toast.success(t('janitor.saved', { name }), {
        description: t('janitor.savedHint'),
        // what came is a part of the book in the site's own order: sorting it out is a job for a model
        ...(draft.lorebook.length && canAskMolfar() ? {
          duration: 20_000,
          action: { label: t('janitor.loreTidy'), onClick: () => { askMolfar(t('janitor.loreTidyMessage', { name, id })).catch((e) => toast.error(String((e as Error).message ?? e))) } },
        } : {}),
      })
      if (next) { setDraft(null); setAvatar('') } else { onOpenChange(false); openCharacterOnTab(id, 'profile') }
    } catch (e) {
      toast.error(String((e as Error).message ?? e))
    } finally { setSaving(false) }
  }

  const patch = (p: Partial<JanitorDraft>) => setDraft((d) => (d ? { ...d, ...p } : d))
  const command = installCommand()
  const live = state.status === 'waiting' && !!state.url && !!state.key

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl" onDragOver={(e) => { if (carriesPicture(e)) e.preventDefault() }} onDrop={onDrop} data-testid="janitor-import">
        <DialogHeader>
          <DialogTitle>{t('janitor.title')}</DialogTitle>
          <DialogDescription>{t(draft ? 'janitor.checkHint' : 'janitor.intro')}</DialogDescription>
        </DialogHeader>

        {!draft && state.status === 'no-tunnel' && (
          <div className="flex min-w-0 flex-col gap-3 rounded-lg border p-3">
            <p className="font-medium">{t('janitor.needTunnel')}</p>
            <p className="text-xs text-muted-foreground">{t('janitor.needTunnelHint')}</p>
            {command && <CopyRow label={t('janitor.command')} value={command} />}
            <a href={INSTALL_PAGE} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 self-start text-xs text-primary underline-offset-4 hover:underline">
              <ArrowSquareOut className="size-3.5" aria-hidden="true" />{t('janitor.installPage')}
            </a>
          </div>
        )}
        {!draft && state.status === 'failed' && (
          <p role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-destructive">
            <WarningCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{state.error}
          </p>
        )}
        {!draft && !live && (
          <div className="flex flex-col gap-3">
            {state.status !== 'no-tunnel' && <p className="text-xs text-muted-foreground">{t(local ? 'janitor.privacyLocal' : 'janitor.privacy')}</p>}
            <Button className="self-end max-md:h-11 max-md:w-full" disabled={asking || state.status === 'starting'} onClick={() => void start()}>
              {(asking || state.status === 'starting') && <CircleNotch className="size-4 animate-spin" aria-hidden="true" />}
              {t(state.status === 'starting' ? 'janitor.opening' : state.status === 'no-tunnel' || state.status === 'failed' ? 'janitor.again' : 'janitor.start')}
            </Button>
          </div>
        )}

        {!draft && live && (
          <>
            <ol className="flex min-w-0 flex-col gap-4">
              <Step n={1}>
                <p>{t('janitor.step1')}</p>
                {page && (
                  <a href={page} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 self-start text-xs text-primary underline-offset-4 hover:underline">
                    <ArrowSquareOut className="size-3.5" aria-hidden="true" />{t('janitor.openPage')}
                  </a>
                )}
              </Step>
              <Step n={2}>
                <p>{t('janitor.step2')}</p>
                <CopyRow label={t('janitor.url')} value={state.url!} />
                <CopyRow label={t('janitor.key')} value={state.key!} />
                <CopyRow label={t('janitor.model')} value="vertep" />
              </Step>
              <Step n={3}>
                <p>{t('janitor.step3')}</p>
                <p className="text-xs text-muted-foreground">{t('janitor.loreTip')}{state.local && <> {t('janitor.allowLocal')}</>}</p>
              </Step>
            </ol>
            <p aria-live="polite" className="flex items-center gap-2 rounded-lg border bg-muted/40 p-3 text-muted-foreground">
              <CircleNotch className="size-4 shrink-0 animate-spin" aria-hidden="true" />{t('janitor.waiting')}
            </p>
            {state.local && (
              <div className="flex flex-col items-start gap-1 text-xs text-muted-foreground">
                <p>{t('janitor.useTunnelHint')}</p>
                <Button variant="link" size="sm" className="h-auto p-0 text-xs max-md:min-h-11" disabled={asking} onClick={() => void start(false)}>{t('janitor.useTunnel')}</Button>
              </div>
            )}
          </>
        )}

        {draft && (
          <>
            <div className="flex gap-3">
              <button type="button" onClick={() => fileRef.current?.click()} aria-label={t('janitor.picture')}
                className="flex aspect-[3/4] w-24 shrink-0 flex-col items-center justify-center gap-1 overflow-hidden rounded-lg border border-dashed p-1 text-center text-xs text-muted-foreground hover:bg-muted">
                {avatar ? <img src={avatar} alt="" className="size-full rounded object-cover" /> : <><ImageSquare className="size-5" aria-hidden="true" />{t('janitor.picture')}</>}
              </button>
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { void usePicture(e.target.files?.[0]); e.target.value = '' }} />
              <div className="flex min-w-0 flex-1 flex-col gap-3">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="janitor-name">{t('janitor.name')}</Label>
                  <Input id="janitor-name" value={draft.name} onChange={(e) => patch({ name: e.target.value })} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="janitor-user">{t('janitor.userName')}</Label>
                  <Input id="janitor-user" value={draft.userName} onChange={(e) => patch({ userName: e.target.value })} />
                  <p className="text-xs text-muted-foreground" aria-live="polite">
                    {draft.userName.trim() ? t('janitor.userFound', { n: userMentions(draft) }) : t('janitor.userHint')}
                  </p>
                </div>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">{t('janitor.pictureHint')}</p>
            {FIELDS.map((f) => (
              <div key={f} className="flex flex-col gap-1.5">
                <Label htmlFor={`janitor-${f}`} className="justify-between">
                  {t(`janitor.${f}`)}<span className="font-normal text-muted-foreground">{t('janitor.tokens', { n: formatTokens(estimateTokens(draft[f])) })}</span>
                </Label>
                <Textarea id={`janitor-${f}`} value={draft[f]} rows={f === 'description' ? 6 : 3} className="field-sizing-fixed text-xs" onChange={(e) => patch({ [f]: e.target.value })} />
              </div>
            ))}
            <LoreList list={draft.lorebook} names={[draft.name, draft.userName]} onChange={(lorebook) => patch({ lorebook })} />
            <div className="sticky -bottom-4 -mx-4 -mb-4 flex flex-wrap justify-end gap-2 border-t bg-popover p-4">
              <Button variant="ghost" className="max-md:h-11" disabled={saving} onClick={() => { setDraft(null); setAvatar('') }}>{t('janitor.skip')}</Button>
              <Button variant="outline" className="max-md:h-11" disabled={saving || !draft.name.trim()} onClick={() => void save(true)}>{t('janitor.saveNext')}</Button>
              <Button className="max-md:h-11" disabled={saving || !draft.name.trim()} onClick={() => void save(false)}>
                {saving && <CircleNotch className="size-4 animate-spin" aria-hidden="true" />}{t('janitor.save')}
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
