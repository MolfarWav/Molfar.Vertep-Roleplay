// Home before the first chat: one character and one filled button, three quieter ways below, and, while nothing can
// answer, one request on top: connect a model (then that is the filled button). lib/home-layout.ts says who sees it.

import { useEffect, useRef, type ReactNode } from 'react'
import { ArrowSquareIn, ChatCircle, PencilSimple, PlugsConnected, Plus, Storefront } from '@phosphor-icons/react'
import type { Icon as PhosphorIcon } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { TONES, type ToneName } from '@/components/ui/tone'
import { useApp } from '@/lib/store'
import { useT } from '@/hooks/use-t'
import { cn, DEFAULT_AVATAR } from '@/lib/utils'
import { importCardFiles } from '@/lib/card-import'
import { fetchModels } from '@/lib/engine'
import type { HomeBlockId } from '@/lib/home-layout'
import { READY_CHARACTER, firstCharacter } from '@/lib/home-first'
import { taglineOf } from '@/components/home/block-library'

const MODEL_CHECK_MS = 5000

/** Models are connected in the shell, outside this app: look again on return and every few seconds until there is one. */
function useModelWatch(active: boolean): void {
  const hydrate = useApp((s) => s.hydrate)
  useEffect(() => {
    if (!active) return
    let busy = false
    const look = () => {
      if (busy || document.visibilityState === 'hidden') return
      busy = true
      void fetchModels()
        .then((r) => (r.models.length > 0 ? hydrate() : undefined))
        .catch(() => undefined)
        .finally(() => { busy = false })
    }
    const timer = setInterval(look, MODEL_CHECK_MS)
    window.addEventListener('focus', look)
    return () => { clearInterval(timer); window.removeEventListener('focus', look) }
  }, [active, hydrate])
}

/** One of the quieter ways to a first character. */
function Way({ tone, icon: Icon, title, hint, onClick }: { tone: ToneName; icon: PhosphorIcon; title: string; hint: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-16 w-full items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 text-left transition-colors hover:border-primary hover:bg-accent">
      <span className={cn('grid size-10 shrink-0 place-items-center rounded-lg border', TONES[tone].fill, TONES[tone].ink)}>
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block text-body font-semibold">{title}</span>
        <span className="block text-caption text-muted-foreground">{hint}</span>
      </span>
    </button>
  )
}

export function FirstHome({ hasModel, onConnect }: { hasModel: boolean; onConnect: () => void }) {
  const t = useT()
  const characters = useApp((s) => s.characters)
  const startChatAndOpen = useApp((s) => s.startChatAndOpen)
  const navigate = useApp((s) => s.navigate)
  const hydrate = useApp((s) => s.hydrate)
  const importRef = useRef<HTMLInputElement>(null)
  const connectRef = useRef<HTMLButtonElement>(null)
  useModelWatch(!hasModel)

  const card = firstCharacter(characters)
  const ready = card?.id === READY_CHARACTER
  // the start-up list may leave the portrait out: ask for it, and hold its place meanwhile
  const wantAvatars = useApp((s) => s.wantAvatars)
  const lazyId = card?.avatarLazy ? card.id : null
  useEffect(() => { if (lazyId) wantAvatars([lazyId]) }, [lazyId, wantAvatars])
  const create = () => useApp.setState({ newCharacterOpen: true })

  return (
    <div className="flex flex-col gap-4" data-testid="home-first">
      {!hasModel && (
        <section aria-label={t('home.first.needModel')} className={cn('flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3', TONES.amber.fill)}>
          <PlugsConnected className={cn('size-6 shrink-0', TONES.amber.ink)} aria-hidden="true" />
          <div className="min-w-0 flex-1 basis-64">
            <p className="text-body font-semibold">{t('home.first.needModel')}</p>
            <p className="text-caption text-muted-foreground">{t('home.first.needModelHint')}</p>
          </div>
          <Button ref={connectRef} size="lg" className="max-md:h-11 max-md:w-full" onClick={onConnect}>
            <PlugsConnected aria-hidden="true" /> {t('home.first.connect')}
          </Button>
        </section>
      )}

      <section
        aria-label={card ? card.name : t('home.emptyTitle')}
        className="flex flex-col gap-4 rounded-2xl border border-border bg-linear-to-r from-emerald-500/20 to-card to-70% p-4 md:flex-row md:items-center md:gap-8 md:p-8"
      >
        {card && (card.avatarLazy
          ? <span aria-hidden="true" className="block aspect-[3/4] w-32 shrink-0 animate-pulse rounded-xl bg-muted md:w-52" />
          : <img src={card.avatar || DEFAULT_AVATAR} alt="" aria-hidden="true" className="aspect-[3/4] w-32 shrink-0 rounded-xl border border-border object-cover md:w-52" />
        )}
        <div className="min-w-0 flex-1">
          {card && <p className="mb-1.5 text-caption text-muted-foreground">{t('home.first.inLibrary')}</p>}
          <h2 className="font-heading text-display leading-tight">{!card ? t('home.emptyTitle') : ready ? t('home.first.readyTitle') : card.name}</h2>
          <p className="mt-2 mb-5 line-clamp-4 max-w-xl text-body">{!card ? t('home.emptyText') : ready ? t('home.first.readyText') : taglineOf(card)}</p>
          {!card ? (
            <Button size="lg" variant={hasModel ? 'default' : 'outline'} className="max-md:h-11 max-md:w-full" onClick={create}>
              <Plus aria-hidden="true" /> {t('home.newCharacter')}
            </Button>
          ) : hasModel ? (
            <Button size="lg" className="max-md:h-11 max-md:w-full" data-testid="home-first-start" onClick={() => void startChatAndOpen(card.id)}>
              <ChatCircle weight="fill" aria-hidden="true" /> {t('home.startChat')}
            </Button>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              {/* not `disabled`: a press leads to what is missing */}
              <Button size="lg" variant="outline" className="opacity-70 max-md:h-11 max-md:w-full" data-testid="home-first-start" aria-describedby="home-first-why" onClick={() => connectRef.current?.focus()}>
                <ChatCircle aria-hidden="true" /> {t('home.startChat')}
              </Button>
              <span id="home-first-why" className="text-caption text-muted-foreground">{t('home.first.needModel')}</span>
            </div>
          )}
        </div>
      </section>

      <h3 className="mt-2 font-heading text-title">{t('home.first.other')}</h3>
      <div className="grid gap-3 md:grid-cols-3">
        <Way tone="sky" icon={ArrowSquareIn} title={t('home.importCard')} hint={t('home.first.importHint')} onClick={() => importRef.current?.click()} />
        <Way tone="amber" icon={Storefront} title={t('home.first.market')} hint={t('home.first.marketHint')} onClick={() => navigate('marketplace')} />
        <Way tone="violet" icon={PencilSimple} title={t('home.first.create')} hint={t('home.first.createHint')} onClick={create} />
      </div>
      <input
        ref={importRef}
        type="file"
        accept=".png,.json"
        multiple
        className="hidden"
        aria-label={t('home.importCard')}
        onChange={(e) => { void importCardFiles(e.target.files, hydrate); e.target.value = '' }}
      />
    </div>
  )
}

export interface AddItem { id: HomeBlockId; name: string; tone: ToneName; icon: PhosphorIcon }

/** After the first chat: the blocks not on Home yet, one press each. A block with something to show comes by itself. */
export function AddBlocks({ items, onAdd }: { items: AddItem[]; onAdd: (id: HomeBlockId) => void }): ReactNode {
  const t = useT()
  if (items.length === 0) return null
  return (
    <section aria-label={t('home.first.add')} data-testid="home-add">
      <h3 className="font-heading text-title">{t('home.first.add')}</h3>
      <p className="mt-1 mb-3 text-caption text-muted-foreground">{t('home.first.addHint')}</p>
      <ul className="flex flex-wrap gap-2">
        {items.map(({ id, name, tone, icon: Icon }) => (
          <li key={id}>
            <Button variant="outline" className="max-md:h-11" onClick={() => onAdd(id)}>
              <Icon className={TONES[tone].ink} aria-hidden="true" /> {name} <Plus aria-hidden="true" />
            </Button>
          </li>
        ))}
      </ul>
    </section>
  )
}
