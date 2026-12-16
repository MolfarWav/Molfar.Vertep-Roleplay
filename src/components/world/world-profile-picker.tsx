// "DM in this chat" and the profile it runs on: replaces the six level radios of the Overview.
// A switch (off = level 'off'), a Profile select (the five built-in profiles and the player's own,
// each with its one-line description) and a button into the hub's Profiles tab.

import { useEffect } from 'react'
import { PencilSimple } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { InfoTip } from '@/components/ui/info-tip'
import { Switch } from '@/components/ui/switch'
import { useT } from '@/hooks/use-t'
import type { MsgKey } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { refreshWorldProfiles, useWorldProfiles } from '@/lib/world-profiles'
import type { WorldLevel, WorldProfile } from '@/lib/world'
import { LEVEL_ICON, LEVEL_TONE, useProfileHint, useProfileName } from './world-common'

/** The profiles a chat can pick: built-ins whose level is finished, own ones on such a base. */
export function pickableProfiles(list: WorldProfile[], ready: WorldLevel[]): WorldProfile[] {
  return list.filter((p) => ready.includes(p.base))
}

export function WorldProfilePicker({
  on,
  profileId,
  ready,
  onToggle,
  onPick,
  onEdit,
  bare = false,
  compact = false,
}: {
  on: boolean
  /** the profile in force (WorldView.profile); null when the DM is off */
  profileId: string | null
  ready: WorldLevel[]
  onToggle: (on: boolean) => void
  onPick: (id: string) => void
  onEdit: (id: string) => void
  /** only the Profile select (a new world: no chat to switch the DM on in, nothing to edit from here) */
  bare?: boolean
  compact?: boolean
}) {
  const t = useT()
  const list = useWorldProfiles((s) => s.list)
  const nameOf = useProfileName()
  const hintOf = useProfileHint()
  useEffect(() => {
    void refreshWorldProfiles()
  }, [])
  const options = list ? pickableProfiles(list, ready) : []
  const picked = options.find((p) => p.id === profileId)
  const items = Object.fromEntries(options.map((p) => [p.id, nameOf(p)]))
  return (
    <section className={cn('flex flex-col gap-3', compact && 'sm:grid sm:grid-cols-[1fr_1.4fr] sm:items-start sm:gap-5')}>
      {!bare && <div className="flex items-center justify-between gap-3">
        <span className="min-w-0 text-body font-semibold">
          {t('world.dmHere')}
          {compact && on ? (
            <InfoTip label={t('ui.info', { label: t('world.dmHere') })} className="ml-1 align-middle">
              {t('world.dmHere.on')}
              {picked && <p className="mt-2">{hintOf(picked)}</p>}
            </InfoTip>
          ) : (
            <span className="block text-caption font-normal text-muted-foreground">{on ? t('world.dmHere.on') : t('world.dmHere.off')}</span>
          )}
        </span>
        <Switch checked={on} onCheckedChange={onToggle} aria-label={t('world.dmHere')} />
      </div>}

      <div className={cn('flex flex-col gap-1.5', !on && 'opacity-60', compact && 'min-w-0 grid grid-cols-[minmax(0,1fr)_auto] items-center')}>
        <span id="world-profile-label" className={compact ? 'sr-only' : 'text-body font-semibold'}>{t('world.profile')}</span>
        <Select
          value={on && profileId ? profileId : ''}
          items={items}
          disabled={!on || !list}
          onValueChange={(v) => { if (v && v !== profileId) onPick(v) }}
        >
          <SelectTrigger aria-labelledby="world-profile-label" className="h-10 w-full text-body md:h-9" data-testid="world-profile-select">
            {/* a function child always wins over the placeholder in base-ui, so the empty and the not-yet-loaded states
                are drawn here: the trigger never renders blank */}
            <SelectValue>
              {(v: string) => {
                if (!v) {
                  const Off = LEVEL_ICON.off
                  return (
                    <span className="flex min-w-0 items-center gap-2 text-muted-foreground">
                      {!on && <Off className="size-4 shrink-0" aria-hidden="true" />}
                      <span className="truncate">{on ? t('world.profile.pick') : t('world.profile.off')}</span>
                    </span>
                  )
                }
                const p = options.find((x) => x.id === v)
                // the list may not be loaded yet (or lack the level): a built-in id still has its own name and icon
                const base: WorldLevel | null = p ? p.base : v in LEVEL_ICON ? (v as WorldLevel) : null
                const Icon = base ? LEVEL_ICON[base] : null
                return (
                  <span className="flex min-w-0 items-center gap-2">
                    {Icon && base && <Icon className={cn('size-4 shrink-0', LEVEL_TONE[base].icon)} aria-hidden="true" />}
                    <span className="truncate">{p ? nameOf(p) : base ? t(`world.level.${v}` as MsgKey) : v}</span>
                    {p && !p.builtIn && <OwnMark />}
                  </span>
                )
              }}
            </SelectValue>
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false} className="w-auto min-w-(--anchor-width) max-w-[min(26rem,calc(100vw-2rem))]">
            {options.map((p) => {
              const Icon = LEVEL_ICON[p.base]
              return (
                <SelectItem key={p.id} value={p.id} className="items-start py-1.5 max-md:min-h-11">
                  <Icon className={cn('mt-0.5 size-4 shrink-0', LEVEL_TONE[p.base].icon)} aria-hidden="true" />
                  <span className="flex min-w-0 flex-col whitespace-normal">
                    <span className="flex items-center gap-1.5 font-medium">
                      {nameOf(p)}
                      {!p.builtIn && <OwnMark />}
                    </span>
                    <span className="text-caption font-normal text-muted-foreground">{hintOf(p)}</span>
                  </span>
                </SelectItem>
              )
            })}
          </SelectContent>
        </Select>
        {on && !compact && picked && <p className="col-span-full text-caption text-muted-foreground">{hintOf(picked)}</p>}
        {!on && <p className="col-span-full text-caption text-muted-foreground">{t('world.profile.offHint')}</p>}
        {!bare && (
          <Button
            variant="outline"
            size="sm"
            className={cn('mt-1 self-start max-md:h-10', compact && 'col-start-2 row-start-1 mt-0 md:h-9')}
            aria-label={t('world.profile.edit')}
            title={t('world.profile.edit')}
            disabled={!on || !picked}
            onClick={() => picked && onEdit(picked.id)}
          >
            <PencilSimple className="size-4" aria-hidden="true" />
            <span className={compact ? 'max-md:sr-only' : undefined}>{t('world.profile.edit')}</span>
          </Button>
        )}
      </div>
    </section>
  )
}

export function OwnMark({ className }: { className?: string }) {
  const t = useT()
  return (
    <span className={cn('shrink-0 rounded-full border border-border bg-muted px-1.5 text-caption font-medium leading-4 text-muted-foreground', className)}>
      {t('world.profile.own')}
    </span>
  )
}
