
import { List } from '@phosphor-icons/react'
import { useApp } from '@/lib/store'
import { cn } from '@/lib/utils'
import { useT } from '@/hooks/use-t'
import { PHONE_MORE_TILES, PHONE_TABS } from '@/components/shell/sections'
import { useAllSections } from '@/components/shell/all-sections-sheet'
import { RAIL_HUES } from '@/components/shell/rail-hues'
import { NeedsYouBadge } from '@/components/shell/needs-you-badge'
import { useInboxBadge } from '@/components/shell/inbox'

// the sections keep their rail hue on the phone too: the icon is tinted, the label stays neutral
const primaryTabs = PHONE_TABS
const moreItems = PHONE_MORE_TILES

export function MobileTabBar() {
  const view = useApp((s) => s.view)
  const navigate = useApp((s) => s.navigate)
  const t = useT()
  const moreActive = moreItems.some((i) => i.key === view)
  // #55: the inbox and the Library sit under More on phones, so More carries the total
  const { total: waiting, failures } = useInboxBadge()

  return (
    <>
      <nav
        aria-label={t('u.mobileTabBar.primary')}
        className="flex shrink-0 items-stretch border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {primaryTabs.map((item) => {
          const active = view === item.key || (item.key === 'chats' && view === 'chat')
          return (
            <button
              key={item.key}
              type="button"
              data-guide={`nav.${item.key}`}
              onClick={() => navigate(item.key)}
              aria-label={t(item.labelKey)}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 border-t-[3px] font-heading text-[12px]',
                active ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground',
              )}
            >
              <item.icon className={cn('size-5', RAIL_HUES[item.hue])} aria-hidden="true" />
              {t(item.labelKey)}
            </button>
          )
        })}
        <button
          type="button"
          onClick={() => useAllSections.getState().setOpen(true)}
          aria-label={waiting > 0 ? `${t('nav.moreSections')}, ${t('attn.waiting', { n: waiting })}` : t('nav.moreSections')}
          className={cn(
            'flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 border-t-[3px] font-heading text-[12px]',
            moreActive ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground',
          )}
        >
          <span className="relative inline-flex">
            <List className={cn('size-5', moreActive ? 'text-cta' : RAIL_HUES.zinc)} aria-hidden="true" />
            <NeedsYouBadge count={waiting} dot failed={failures > 0} />
          </span>
          {t('nav.more')}
        </button>
      </nav>

    </>
  )
}
