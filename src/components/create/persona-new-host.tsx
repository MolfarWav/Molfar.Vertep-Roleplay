import { PersonaNewDialog } from '@/components/persona/persona-new-dialog'
import { addPersonaRecords } from '@/lib/persona-records'
import { useApp } from '@/lib/store'

/** The New persona popup, mounted app-wide (#629) like New character: Create, the persona gallery and anything else open
 *  it with `newPersonaOpen`, so starting a persona no longer goes through the gallery. A persona made here opens on its
 *  page in the persona section. */
export function PersonaNewHost() {
  const open = useApp((s) => s.newPersonaOpen)
  const startTag = useApp((s) => s.newPersonaTag)
  const setOpen = (o: boolean) => useApp.setState(o ? { newPersonaOpen: true } : { newPersonaOpen: false, newPersonaTag: null })
  const show = (id: string) => useApp.getState().focusPersona(id)
  return (
    <PersonaNewDialog
      open={open}
      onOpenChange={setOpen}
      startTag={startTag}
      onBlank={() => show(useApp.getState().addPersona(startTag ? { tags: [startTag] } : undefined))}
      onCreated={show}
      onImportRecords={async (records) => {
        const { added, lastId } = await addPersonaRecords(records)
        if (lastId) show(lastId)
        return added
      }}
    />
  )
}
