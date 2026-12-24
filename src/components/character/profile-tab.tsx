import { useState } from 'react'
import { toast } from 'sonner'
import { Plus, Trash, Warning } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { Character } from '@/lib/types'
import {
  type Profile,
  castOf,
  isBlankProfile,
  personName,
  profileName,
  profileOf,
  profileOutOfDate,
  applyProfile,
  startProfile,
  adoptHandEdits,
  acceptDraft,
  acceptFill,
} from '@/lib/profile'
import { ProfileForm } from '@/components/profile/profile-form'
import { CardModelPanel } from '@/components/character/card-model-panel'
import type { CardTasksState } from '@/components/character/use-card-tasks'
import { ReadPictureDialog } from '@/components/profile/read-picture-dialog'
import { ProfileActions, ProfileIntro } from '@/components/profile/profile-actions'
import { ProfileDraftPanel, StructureButton, hasPortrait, useFillEmpty, useProfileDraft, useVisionModel } from '@/components/character/structure-draft'
import { shortModel } from '@/lib/utils'
import { TabBlocks } from '@/components/ui/tab-blocks'
import type { LayoutMode } from '@/components/ui/layout-grid'
import { useUk } from '@/components/ui/layout-grid'
import { useCardGrowth, useProfileSummary } from '@/components/profile/profile-summary'

export function ProfileTab({ c, up, tasks, onOpenRelations, onOpenMemory, layout }: { c: Character; up: (patch: Partial<Character>) => void; tasks: CardTasksState; onOpenRelations?: () => void; /** opens the card's Memory tab, from the Summary */ onOpenMemory?: () => void; layout?: LayoutMode }) {
  const uk = useUk()
  const p = profileOf(c)
  const [adoptMsg, setAdoptMsg] = useState<string | null>(null)
  // the working text goes with the request, so a proposal reads what is on screen, not only what was saved
  const draft = useProfileDraft({ characterId: c.id }, (d) => {
    if (d.kind === 'fill') {
      up(acceptFill(c, d))
      toast.success(profileOf(c)?.free
        ? (d.replace ? 'Appearance updated from the picture. Free write is on, so Description and Personality are unchanged.' : 'Empty fields filled. Free write is on, so Description and Personality are unchanged.')
        : (d.replace ? 'Appearance updated from the picture. The old text is in Versions.' : 'Empty fields filled. The old text is in Versions.'))
    } else {
      up(acceptDraft(c, d))
      toast.success(profileOf(c)?.free ? 'Profile filled. The old text is in Versions. Free write is now off.' : 'Profile filled. The old text is in Versions.')
    }
  }, (kind) => ({
    card: { name: c.name, description: c.description, personality: c.personality, scenario: c.scenario, mes_example: c.exampleDialogue },
    ...tasks.requestFor(kind, `${c.description}\n${c.personality}`),
  }))
  const vision = useVisionModel(tasks)
  // which character of the card the form shows: 0 the profile itself, n the cast's n-th
  const [sel, setSel] = useState(0)
  const cast = p ? castOf(p) : []
  const at = sel > cast.length ? 0 : sel
  const current = p ? (at === 0 ? p : cast[at - 1]!) : null
  // another character is found in the text by the name typed in Identity; without one there is nothing to look for
  const member = current && at > 0 && personName(current) ? { index: at, name: personName(current) } : undefined
  const cardText = `${c.description}\n${c.personality}`
  const fill = useFillEmpty(draft, current, c.avatar, vision, tasks, cardText, member)
  const [readOpen, setReadOpen] = useState(false)
  const [reading, setReading] = useState(false)
  const [writing, setWriting] = useState<string | null>(null)
  const summaryArgs = { c, p, shown: current, at, member, tasks, up, blocked: !!draft.busy || fill.busy || reading, model: tasks.resolved.model ? shortModel(tasks.resolved.model) : '', onOpenMemory, growth: useCardGrowth(c.id, !!p), writing, setWriting }
  const summary = useProfileSummary(summaryArgs)
  const intimacy = useProfileSummary({ ...summaryArgs, kind: 'intimacy' })
  const structureButton = <StructureButton busy={draft.busy === 'structure'} disabled={!!draft.busy} progress={draft.progress} onClick={() => void draft.runStructure()} />
  const modelPanel = <CardModelPanel tasks={tasks} c={c} vision={vision} hasPortrait={hasPortrait(c.avatar)} />
  const textModel = tasks.resolved.model ? shortModel(tasks.resolved.model) : ''
  const draftPanel = draft.draft && (
    <ProfileDraftPanel draft={draft.draft} before={c} prev={p} mode="character" free={!!p?.free} onAccept={draft.accept} onDiscard={draft.drop} />
  )

  if (!p) {
    return (
      <div className="flex flex-col gap-4">
        <TabBlocks mode={layout} items={[
          { id: 'models', label: uk ? 'Моделі' : 'Models', content: modelPanel },
          { id: 'start', label: uk ? 'Почати профіль' : 'Start a profile', content: (<div className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">
          {uk ? 'Профіль ділить картку на поля: хто це, вигляд, характер, минуле. Опис і характер він пише сам, а теперішній текст лишається в нотатках.' : 'A profile splits the card into fields (identity, looks, personality, background). It writes Description and Personality for you; the text they hold now is kept as notes.'}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" className="w-fit" onClick={() => up(applyProfile(c, startProfile(c)))}>{uk ? 'Почати профіль' : 'Start a profile'}</Button>
          {structureButton}
        </div>
        <p className="text-xs text-muted-foreground">{uk ? '«Структурувати» просить модель розкласти текст по полях. Ви побачите результат, перш ніж щось зміниться.' : 'Structure it asks the model to sort the text into the fields; you see the result before anything changes.'}</p>
        {draftPanel}
          </div>) },
        ]} />
      </div>
    )
  }

  const save = (next: Profile) => up(applyProfile(c, next))
  const shown = current!
  const saveShown = (next: Profile) => (at === 0 ? save(next) : save({ ...p, cast: cast.map((m, i) => (i === at - 1 ? next : m)) }))
  const addCharacter = () => {
    save({ ...p, cast: [...cast, {}] })
    setSel(cast.length + 1)
  }
  const removeShown = () => {
    if (at === 0) return
    const before = p
    const gone = profileName(shown, at)
    save({ ...p, cast: cast.filter((_, i) => i !== at - 1) })
    setSel(at - 1)
    toast(`${gone} removed from the profile.`, { action: { label: 'Undo', onClick: () => { save(before); setSel(at) } } })
  }
  // Structure it splits the card's whole text and writes the characters it finds: with a cast that already holds
  // something it would replace the cast, so it is offered while the other characters are still blank.
  // Fill empty works on any character (another one is found in the text by name); Read from picture on the first.
  const structurable = cast.every(isBlankProfile)
  const fillable = at === 0 || !!member

  return (
    <div className="flex flex-col gap-4">
      <ProfileForm
        layout={layout}
        before={[
          { id: 'intro', label: uk ? 'Про профіль' : 'About the profile', content: <ProfileIntro mode="character" free={!!p.free} onFree={(v) => save({ ...p, free: v })} /> },
          { id: 'models', label: uk ? 'Моделі' : 'Models', content: modelPanel },
          { id: 'actions', label: uk ? 'Дії' : 'Actions', content: (<div className="flex flex-col gap-4">
      <ProfileActions
        textModel={textModel}
        vision={vision}
        hasPortrait={hasPortrait(c.avatar)}
        busy={!!draft.busy || fill.busy || reading || !!summary?.busy || !!intimacy?.busy}
        structure={structurable ? { run: () => void draft.runStructure(), busy: draft.busy === 'structure', progress: draft.progress } : undefined}
        fill={fillable ? { run: () => fill.run(), busy: fill.busy, member: at > 0 } : undefined}
        read={at === 0 ? { open: () => setReadOpen(true), busy: reading } : undefined}
      />
      {!fillable && <p className="text-xs text-muted-foreground">Type this character's first name in Identity, then Fill empty finds them in the text by that name.</p>}
      {!structurable && <p className="text-xs text-muted-foreground">Structure it is off while the other characters have fields filled: it would replace them.</p>}

          </div>) },
          { id: 'people', label: uk ? 'Персонажі картки' : 'Characters', content: (
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Characters in this profile">
          {[p, ...cast].map((m, i) => (
            <button
              // biome-ignore lint/suspicious/noArrayIndexKey: members have no id; the place is the identity
              key={i}
              type="button"
              aria-pressed={i === at}
              onClick={() => setSel(i)}
              className={cn(
                'max-w-48 truncate border px-2.5 py-1 text-xs transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
                i === at ? 'border-primary bg-primary/15' : 'border-border hover:bg-muted',
              )}
            >
              {profileName(m, i)}
            </button>
          ))}
          <Button variant="ghost" size="sm" onClick={addCharacter}>
            <Plus aria-hidden="true" />Add character
          </Button>
          {at > 0 && (
            <Button variant="ghost" size="sm" className="text-destructive" onClick={removeShown}>
              <Trash aria-hidden="true" />Remove {profileName(shown, at)}
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          {cast.length
            ? 'Each character gets its own part in Description and Personality, under its name. Notes stay shared and come last.'
            : 'The first name is this card\'s own character. A narrator card can describe several: Add character, and each gets its own part of the text.'}
        </p>
      </div>
          ) },
          (!!draft.draft || (!p.free && profileOutOfDate(c))) && { id: 'review', label: uk ? 'Перевірити' : 'To review', content: (<div className="flex flex-col gap-4">
      {draftPanel}

      {!p.free && profileOutOfDate(c) && (
        <div className="flex flex-col gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3">
          <div className="flex items-start gap-2">
            <Warning className="size-4 shrink-0 text-amber-500" aria-hidden="true" />
            <p className="text-sm">Description or Personality were edited by hand after the profile wrote them.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                const a = adoptHandEdits(p, c)
                if (a) {
                  save(a)
                  setAdoptMsg(null)
                } else {
                  setAdoptMsg("Your edit changed the profile's own lines; use Free write or rewrite from the profile.")
                }
              }}
            >
              Keep my additions
            </Button>
            <Button variant="outline" size="sm" onClick={() => save(p)}>Rewrite from profile</Button>
            <Button variant="outline" size="sm" onClick={() => save({ ...p, free: true })}>Free write</Button>
          </div>
          {adoptMsg && <p className="text-xs text-amber-700 dark:text-amber-300">{adoptMsg}</p>}
        </div>
      )}

          </div>) },
        ]}
        key={at}
        p={shown}
        save={saveShown}
        mode="character"
        onOpenRelations={onOpenRelations}
        summary={{ summary, intimacy }}
        fill={fillable ? { busy: fill.busy || !!draft.busy, run: fill.run, ...(at === 0 ? { readPicture: { busy: reading, open: () => setReadOpen(true) } } : {}) } : undefined}
      />
      <ReadPictureDialog
        open={readOpen}
        onOpenChange={setReadOpen}
        profile={p}
        avatar={c.avatar}
        vision={vision}
        busy={reading}
        onRead={(fields, image, model, replace) => {
          setReading(true)
          // the call runs on the picture model: its limits, not the card model's
          void draft.runFillSteps([{ fields, image, model, replace, limits: tasks.requestForModel('fill', cardText, vision.reader) }]).finally(() => setReading(false))
        }}
      />
    </div>
  )
}
