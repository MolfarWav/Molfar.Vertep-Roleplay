// The "?" of a place: what is here in a few lines, on request. It replaces the tours that used to start by themselves over
// a menu the user had just opened for something else; the same steps can still be walked with "Show step by step".
import { useState } from 'react'
import { Compass, Question } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useT } from '@/hooks/use-t'
import { resolveLanguage } from '@/lib/i18n'
import { tipText, tourOf, tourSteps, type Place } from '@/lib/guide'
import { TIPS, TOURS } from '@/lib/guide-tips'
import { useApp } from '@/lib/store'
import type { ViewKey } from '@/lib/store'
import { cn } from '@/lib/utils'
import { GUIDE_TOUR_EVENT } from './events'
import { useOpenPlaces } from './place'

export function PlaceHelp({ place, className }: { place: Place; className?: string }) {
  const t = useT()
  const lang = resolveLanguage(useApp((s) => s.settings.language))
  const [open, setOpen] = useState(false)
  const tour = tourOf(TOURS, place)
  if (!tour) return null
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={
        <Button variant="ghost" size="icon-sm" className={cn('shrink-0 max-md:size-10', className)} data-testid="place-help"
          aria-label={t('guide.place.title')} title={t('guide.place.title')}>
          <Question aria-hidden="true" />
        </Button>
      } />
      <PopoverContent align="end" className="w-[min(22rem,calc(100vw-1.5rem))] gap-3">
        <h3 className="font-heading text-[17px] leading-tight">{t('guide.place.title')}</h3>
        <dl className="flex flex-col gap-2.5">
          {tourSteps(tour, TIPS).map((tip) => (
            <div key={tip.id}>
              <dt className="font-semibold">{tipText(tip.title, lang)}</dt>
              <dd className="text-caption leading-relaxed text-muted-foreground">{tipText(tip.body, lang)}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap gap-2">
          <Button variant="tonal" className="max-md:h-10" onClick={() => {
            setOpen(false)
            window.dispatchEvent(new CustomEvent(GUIDE_TOUR_EVENT, { detail: place }))
          }}>
            <Compass aria-hidden="true" />{t('guide.place.steps')}
          </Button>
          <Button variant="ghost" className="max-md:h-10" onClick={() => { setOpen(false); useApp.getState().setGuideHelpOpen(true) }}>
            {t('guide.place.all')}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}

const SECTION_PLACES: Partial<Record<ViewKey, Place[]>> = {
  canvas: ['canvas.prompt', 'canvas.links'],
  characters: ['characters'], groups: ['groups'], lorebooks: ['lorebooks'], presets: ['presets'], litopys: ['litopys'],
}

/** The "?" in a section's title row: only while the section shows the place it explains (an open card is not the list). */
export function SectionHelp({ section }: { section: ViewKey }) {
  const open = useOpenPlaces()
  const place = SECTION_PLACES[section]?.find((p) => open.includes(p))
  return place ? <PlaceHelp place={place} /> : null
}
