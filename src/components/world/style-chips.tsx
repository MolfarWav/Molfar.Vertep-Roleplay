// The quick styles for drawn backgrounds: a chip adds its words to a style field. Under "Make a set" and under "Look of the pictures".
import { Button } from '@/components/ui/button'
import { useT } from '@/hooks/use-t'
import type { MsgKey } from '@/lib/i18n'
import { STYLE_CHIPS } from '@/lib/world-backgrounds'

export function StyleChips({ onAdd }: { onAdd: (words: string) => void }) {
  const t = useT()
  return (
    <div className="flex flex-wrap gap-2" data-testid="style-chips">
      {STYLE_CHIPS.map((chip) => (
        <Button key={chip.id} type="button" variant="outline" size="sm" className="max-md:h-10" onClick={() => onAdd(chip.words)}>
          {t(`world.bg.style.${chip.id}` as MsgKey)}
        </Button>
      ))}
    </div>
  )
}
