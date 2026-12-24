import { useMemo, useState } from 'react'
import { ArrowLeft, ArrowRight, X } from '@phosphor-icons/react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Field, FieldLabel } from '@/components/ui/field'
import { CharacterPicker, NoCharacters } from '@/components/chat/character-picker'
import { useT } from '@/hooks/use-t'
import { useApp } from '@/lib/store'
import { autoGroupName, moveInOrder, soloCharacters } from '@/lib/group-picker'

/**
 * New group, step one: a wide picker (full screen on a phone). Search, All / Favourites / Recent, tag chips and a sort narrow the
 * grid; the chosen members sit in a tray on top in speaking order (the order of the group's `memberIds`). "Next" makes the group
 * and opens its editor, where the first chat is started.
 */
export function CreateGroupDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT()
  const characters = useApp((s) => s.characters)
  const createGroup = useApp((s) => s.createGroup)
  const openCard = useApp((s) => s.openCard)

  const [name, setName] = useState('')
  const [chosen, setChosen] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  const solo = useMemo(() => soloCharacters(characters), [characters])
  const byId = useMemo(() => new Map(solo.map((c) => [c.id, c])), [solo])
  const members = chosen.map((id) => byId.get(id)).filter((c): c is NonNullable<typeof c> => !!c)
  const ready = members.length >= 2
  const toggle = (id: string) => setChosen((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))

  const reset = () => { setName(''); setChosen([]) }
  const close = (o: boolean) => {
    onOpenChange(o)
    if (!o) reset()
  }

  const next = () => {
    if (!ready || busy) return
    const title = name.trim() || autoGroupName(members)
    setBusy(true)
    void createGroup(title, chosen)
      .then((gid) => {
        onOpenChange(false)
        reset()
        openCard(gid)
      })
      .catch((e: unknown) => toast.error(String((e as Error).message ?? e)))
      .finally(() => setBusy(false))
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent
        className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[960px] max-md:top-0 max-md:left-0 max-md:h-dvh max-md:max-h-dvh max-md:w-full max-md:max-w-none max-md:translate-x-0 max-md:translate-y-0 max-md:rounded-none max-md:ring-0"
        data-testid="group-picker-dialog"
      >
        <DialogHeader className="px-4 pt-4 pr-12 pb-2">
          <DialogTitle>{t('grp.new.title')}</DialogTitle>
          <DialogDescription>{t('grp.new.desc')}</DialogDescription>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-3">
          {solo.length < 2 ? (
            <NoCharacters title={t('grp.new.fewTitle')} hint={t('grp.new.fewHint')} onLeave={() => close(false)} />
          ) : (<>
            <Field>
              <FieldLabel htmlFor="group-name">{t('grp.new.name')}</FieldLabel>
              <Input id="group-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('grp.new.namePlaceholder')} />
            </Field>

            <div data-testid="group-picker-tray">
              <p className="mb-1.5 text-xs font-medium">
                {t('grp.new.members')} <span className="font-normal text-muted-foreground">({chosen.length})</span>
              </p>
              {members.length === 0 ? (
                <p className="min-h-8 text-xs text-muted-foreground">{t('grp.new.trayEmpty')}</p>
              ) : (
                <>
                  <ol className="flex flex-wrap gap-1.5">
                    {members.map((c, i) => (
                      <li key={c.id} className="flex items-center gap-1 rounded-full border border-border bg-muted/50 py-0.5 pr-0.5 pl-1.5 text-xs" data-testid="group-picker-chip">
                        <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-cta text-caption font-semibold text-cta-foreground tabular-nums">{i + 1}</span>
                        <span className="max-w-32 truncate">{c.name}</span>
                        <button type="button" disabled={i === 0} aria-label={t('grp.new.earlier', { name: c.name })} onClick={() => setChosen((cur) => moveInOrder(cur, c.id, -1))} className="flex size-7 items-center justify-center rounded-full hover:bg-accent disabled:opacity-30 max-md:size-10">
                          <ArrowLeft className="size-3.5" aria-hidden="true" />
                        </button>
                        <button type="button" disabled={i === members.length - 1} aria-label={t('grp.new.later', { name: c.name })} onClick={() => setChosen((cur) => moveInOrder(cur, c.id, 1))} className="flex size-7 items-center justify-center rounded-full hover:bg-accent disabled:opacity-30 max-md:size-10">
                          <ArrowRight className="size-3.5" aria-hidden="true" />
                        </button>
                        <button type="button" aria-label={t('grp.new.remove', { name: c.name })} onClick={() => toggle(c.id)} className="flex size-7 items-center justify-center rounded-full hover:bg-accent max-md:size-10">
                          <X className="size-3.5" aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ol>
                  <p className="mt-1 text-xs text-muted-foreground">{t('grp.new.orderHint')}</p>
                </>
              )}
            </div>

            <CharacterPicker characters={solo} chosen={chosen} onPick={toggle} />
        </>)}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border bg-popover px-4 py-3">
          <Button variant="outline" onClick={() => close(false)} className="max-md:h-10">{t('grp.new.cancel')}</Button>
          {solo.length >= 2 && <Button onClick={next} disabled={!ready || busy} className="h-9 px-4 max-md:h-10" data-testid="group-picker-next">
            {ready ? t('grp.new.next', { n: members.length }) : t('grp.new.needTwo')}
          </Button>}
        </div>
      </DialogContent>
    </Dialog>
  )
}
