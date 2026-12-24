// Home: a bento of blocks (docs/UI-CATALOG.md 7.5, 8). The order, the widths and the hidden blocks are the user's
// (Customize), kept in the settings; lib/home-layout.ts has the rules. Continue is the page's one filled button.

import { useEffect, useMemo, useState } from 'react'
import { Cpu, Flag, Gear, Globe, Lightbulb, Newspaper, PencilSimple, Star, Storefront, Tray } from '@phosphor-icons/react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { useApp } from '@/lib/store'
import { useT } from '@/hooks/use-t'
import type { MsgKey } from '@/lib/i18n'
import { cn, shortModel } from '@/lib/utils'
import { canOpenModelSettings, openModelSettings } from '@/lib/shell-bridge'
import { replyRef } from '@/lib/reply-model'
import { SectionPage } from '@/components/shell/section-page'
import {
  SPAN_CLASS, cycleSize, hideBlock, hiddenBlocks, isFirstHome, moveBlock, seenLayout, settleHomeLayout, startHomeLayout, resetHomeLayout, restoreBlock, setMarketSuggest,
  shownBlocks, sizeOf, sanitizeHomeLayout, type HomeBlockId, type HomeLayout,
} from '@/lib/home-layout'
import { useMarketSuggest } from '@/lib/home-market'
import { ContinueBlock } from '@/components/home/block-continue'
import { LibraryBlock } from '@/components/home/block-library'
import { MarketBlock } from '@/components/home/block-market'
import { WorldBlock } from '@/components/home/block-world'
import { WaitingBlock } from '@/components/home/block-waiting'
import { QuestsBlock, useRecentQuests } from '@/components/home/block-quests'
import { FavouritesBlock } from '@/components/home/block-favourites'
import { NewsBlock } from '@/components/home/block-news'
import { HelpBlock } from '@/components/home/block-help'
import { useInboxRows } from '@/components/shell/inbox'
import { AddBlocks, FirstHome, type AddItem } from '@/components/home/first-home'
import { EditBar, CustomizePanel } from '@/components/home/home-edit'
import { PHONE_ACTION, WithMolfarButton } from '@/components/home/home-actions'

/** The name a block goes by in the tray and on its tools. */
const BLOCK_NAME: Record<HomeBlockId, MsgKey> = {
  continue: 'home.pickUp',
  library: 'home.library',
  market: 'home.market',
  world: 'home.createWorld',
  waiting: 'inbox.title',
  quests: 'home.quests',
  favourites: 'home.favourites',
  news: 'guide.whatsNew',
  help: 'home.help',
}

/** The blocks a new account's page offers under the grid, with the tone and icon each has in its own heading. */
const ADDABLE: Pick<AddItem, 'id' | 'tone' | 'icon'>[] = [
  { id: 'market', tone: 'amber', icon: Storefront },
  { id: 'world', tone: 'teal', icon: Globe },
  { id: 'favourites', tone: 'violet', icon: Star },
  { id: 'waiting', tone: 'sky', icon: Tray },
  { id: 'quests', tone: 'pink', icon: Flag },
  { id: 'news', tone: 'emerald', icon: Newspaper },
  { id: 'help', tone: 'slate', icon: Lightbulb },
]

/** Home: the blocks in the user's order, Customize to move, resize and hide them. */
export function HomeView() {
  const t = useT()
  const model = useApp((s) => s.model)
  const models = useApp((s) => s.models)
  const ref = replyRef(model, models)
  const modelName = ref ? shortModel(ref) : null
  // with no default chosen the engine takes the first model offered
  const modelLabel = !modelName ? t('model.connect') : model ? modelName : t('model.auto', { name: modelName })
  const navigate = useApp((s) => s.navigate)
  const updateSettings = useApp((s) => s.updateSettings)
  const stored = useApp((s) => s.settings.homeLayout)
  const saved: HomeLayout = useMemo(() => sanitizeHomeLayout(stored), [stored])
  // no chat yet: the first steps instead of the blocks (the owner's variant A, #715)
  const hydrated = useApp((s) => s.hydrated)
  const chatCount = useApp((s) => s.chats.length)
  const first = hydrated && isFirstHome(chatCount, stored)
  useEffect(() => {
    if (first && !stored) updateSettings({ homeLayout: startHomeLayout() })
  }, [first, stored, updateSettings])
  // a new account's page: blocks come by themselves once they have something to show
  const start = saved.start === true && !first
  const { total: waiting } = useInboxRows()
  const { total: quests } = useRecentQuests(start)
  const favourites = useApp((s) => s.characters.some((c) => c.favorite && !c.isGroup))
  const filled = useMemo(() => {
    const ids: HomeBlockId[] = []
    if (waiting > 0) ids.push('waiting')
    if (quests > 0) ids.push('quests')
    if (favourites) ids.push('favourites')
    return ids
  }, [waiting, quests, favourites])
  const layout = useMemo(() => seenLayout(saved, filled), [saved, filled])
  const [editing, setEditing] = useState(false)
  const market = useMarketSuggest(layout.marketSuggest !== false && !(layout.start && layout.hidden.includes('market')))
  const shown = shownBlocks(layout, market.card !== null)
  const write = (next: HomeLayout) => updateSettings({ homeLayout: next })

  // 0.9.2: models are chosen and set up in the shell's Settings
  const connect = () => {
    const hint = () => toast.info('Models are set up in the main Settings, under Connections.')
    if (!canOpenModelSettings()) { hint(); return }
    void openModelSettings(model).catch(hint)
  }

  if (first) {
    return (
      <SectionPage
        section="home"
        flowActions
        actions={ref ? (
          <Button variant="outline" className="max-md:h-11" title={modelLabel} onClick={connect}>
            <Cpu className="text-emerald-700 dark:text-emerald-300" aria-hidden="true" /> {t('home.first.modelReady')}
          </Button>
        ) : null}
      >
        <ScrollArea className="min-h-0 flex-1">
          <div className="px-4 py-4 md:px-8 md:py-6">
            <FirstHome hasModel={ref !== null} onConnect={connect} />
          </div>
        </ScrollArea>
      </SectionPage>
    )
  }

  const actions = (
    <>
      <button
        type="button"
        onClick={connect}
        className="block max-w-[9rem] truncate rounded-lg border border-border bg-secondary px-2.5 py-1 font-mono text-caption text-muted-foreground transition-colors hover:text-foreground max-md:h-10 sm:max-w-[16rem]"
        aria-label={`${t('nav.connections')}: ${modelLabel}`}
      >
        {modelLabel}
      </button>
      {/* phones: the three actions make one row of their own, each with its caption */}
      <div className="contents max-md:flex max-md:basis-full max-md:gap-2">
      {/* the Roleplay settings page has no rail item (docs/UI-CATALOG.md 8.2): this is its door until the shell's Settings lists it */}
      <Button variant="ghost" className={cn('gap-1.5', PHONE_ACTION)} data-guide="home.settings" title={t('nav.settings')} onClick={() => navigate('settings')}>
        <Gear aria-hidden="true" /> <span>{t('nav.settings')}</span>
      </Button>
      <WithMolfarButton />
      {!editing && (
        <Button variant="outline" className={cn('gap-1.5', PHONE_ACTION)} data-guide="home.customize" aria-expanded={editing} onClick={() => { if (layout.start) write(settleHomeLayout(saved, filled)); setEditing(true) }}>
          <PencilSimple aria-hidden="true" /> {t('home.customize')}
        </Button>
      )}
      </div>
    </>
  )

  const hidden = hiddenBlocks(layout).map((id) => ({ id, name: t(BLOCK_NAME[id]) }))

  const renderBlock = (id: HomeBlockId) => {
    switch (id) {
      case 'continue': return <ContinueBlock />
      case 'library': return <LibraryBlock />
      case 'market': return market.card ? <MarketBlock card={market.card} another={market.another} /> : null
      case 'world': return <WorldBlock />
      case 'waiting': return <WaitingBlock />
      case 'quests': return <QuestsBlock />
      case 'favourites': return <FavouritesBlock />
      case 'news': return <NewsBlock />
      case 'help': return <HelpBlock />
    }
  }

  return (
    <SectionPage section="home" actions={actions} flowActions>
      <ScrollArea className="min-h-0 flex-1">
        <div className="flex flex-col gap-6 px-4 py-4 md:px-8 md:py-6">
          {editing && (
            <CustomizePanel
              hidden={hidden}
              marketSuggest={layout.marketSuggest !== false}
              onRestore={(id) => write(restoreBlock(layout, id as HomeBlockId))}
              onMarketSuggest={(on) => write(setMarketSuggest(layout, on))}
              onReset={() => write(resetHomeLayout(layout))}
              onDone={() => setEditing(false)}
            />
          )}
          <div className="grid grid-flow-dense grid-cols-1 gap-4 md:grid-cols-12">
            {shown.map((id, i) => {
              const size = sizeOf(layout, id)
              return (
                <div key={id} className={cn('flex min-w-0 flex-col gap-2', SPAN_CLASS[size])}>
                  {editing && (
                    <EditBar
                      name={t(BLOCK_NAME[id])}
                      canEarlier={i > 0}
                      canLater={i < shown.length - 1}
                      size={size}
                      onEarlier={() => write(moveBlock(layout, id, -1))}
                      onLater={() => write(moveBlock(layout, id, 1))}
                      onSize={() => write(cycleSize(layout, id))}
                      onHide={() => write(hideBlock(layout, id))}
                    />
                  )}
                  {renderBlock(id)}
                </div>
              )
            })}
          </div>
          {start && !editing && (
            <AddBlocks
              items={ADDABLE.filter((b) => layout.hidden.includes(b.id)).map((b) => ({ ...b, name: t(BLOCK_NAME[b.id]) }))}
              onAdd={(id) => write(restoreBlock(saved, id))}
            />
          )}
        </div>
      </ScrollArea>
    </SectionPage>
  )
}

