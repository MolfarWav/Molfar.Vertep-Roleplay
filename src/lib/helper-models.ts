// Which model each background helper runs on, and where it comes from (GitHub #509).
//
// Every helper has its own fallback chain and the chains overlap: the Dashboard's sensor model quietly runs the
// World DM, Meanwhile and the agents when their own field is empty. The Models page shows what each one runs on.
// It changes no behaviour: each plugin keeps its own copy of its chain (plugins cannot import each other), and
// `test/rp-helper-models.test.ts` checks this file against those copies on every combination of set fields. Change a
// chain in a plugin and this order with it, or that test fails.

export type HelperId = 'sensor' | 'soul' | 'cardTasks' | 'worldPlay' | 'worldBuild' | 'meanwhile' | 'direction' | 'library' | 'letters' | 'agents'

/** Where a model comes from: the helper's own field, the app-wide Card tasks field, or another helper's field. */
export type ModelSrc = 'own' | 'app' | 'helper' | 'sensor' | 'world' | 'litopys' | 'chat' | 'default' | 'none'

/** Every field a chain reads, as the app has it; '' = not set. `chat` is the model of one chat when it is known. */
export interface HelperModelInputs {
  appDefault: string
  /** the app's one model for background helpers (#570): right after a helper's own fields, before any borrowed one */
  helper: string
  chat: string
  sensor: string
  cardTasks: string
  /** the World's play model (the DM after replies) and its build model */
  worldPlay: string
  worldBuild: string
  meanwhile: string
  direction: string
  library: string
  letters: string
  /** the Agents plugin's own model; each agent may also name one per role */
  agents: string
}

export const EMPTY_INPUTS: HelperModelInputs = {
  appDefault: '', helper: '', chat: '', sensor: '', cardTasks: '', worldPlay: '', worldBuild: '', meanwhile: '', direction: '', library: '', letters: '', agents: '',
}

export interface HelperRow {
  id: HelperId
  /** a model picked for it applies to 'all' chats, or the helper follows 'chat' (one chat) */
  scope: 'all' | 'chat'
  /** the model that runs; '' with source 'chat' = the model of whichever chat it runs in, '' with 'none' = it does not run */
  model: string
  source: ModelSrc
  /** something more specific can come first: a card's own model, an agent's own role model */
  perItem: boolean
  /** the helper's fields in the order they are tried, with their value ('' = empty): for a "tried first" hint */
  chain: { source: ModelSrc; model: string }[]
}

/** What the engine accepts as a model ref: one token, no spaces. */
const isRef = (m: string): boolean => /^[^\s]{1,300}$/.test(m.trim())

/** The first set model of the list, with where it came from; a `chat` step ends the walk when the chat's model is not known (every chat has one). */
function walk(steps: { source: ModelSrc; model: string; chat?: boolean }[]): { model: string; source: ModelSrc } {
  for (const s of steps) {
    if (isRef(s.model)) return { model: s.model.trim(), source: s.source }
    if (s.chat && !s.model) return { model: '', source: 'chat' }
  }
  return { model: '', source: 'none' }
}

const HELPERS: { id: HelperId; scope: 'all' | 'chat'; perItem: boolean; steps: (i: HelperModelInputs) => { source: ModelSrc; model: string; chat?: boolean }[] }[] = [
  // Every chain tries the helper model (#570) right after the helper's own fields, so while it is set nothing borrows the
  // sensor's or another helper's model, and while it is empty every chain is what it was.
  // Dashboard sensor: its own, else the chat's (plugins/relations `askSensor`)
  { id: 'sensor', scope: 'all', perItem: false, steps: (i) => [{ source: 'own', model: i.sensor }, { source: 'helper', model: i.helper }, { source: 'chat', model: i.chat, chat: true }, { source: 'default', model: i.appDefault }] },
  // Soul rating: the card's own, Card tasks, sensor, chat, default (plugins/relations `soulModel`)
  { id: 'soul', scope: 'all', perItem: true, steps: (i) => [{ source: 'app', model: i.cardTasks }, { source: 'helper', model: i.helper }, { source: 'sensor', model: i.sensor }, { source: 'chat', model: i.chat, chat: true }, { source: 'default', model: i.appDefault }] },
  // Structure it, Fill empty: the card's own, Card tasks, sensor, default (plugins/profile `resolveTaskModel`)
  { id: 'cardTasks', scope: 'all', perItem: true, steps: (i) => [{ source: 'app', model: i.cardTasks }, { source: 'helper', model: i.helper }, { source: 'sensor', model: i.sensor }, { source: 'default', model: i.appDefault }] },
  // World DM after replies: World, sensor, Library, chat, default (plugins/world `playModel`)
  { id: 'worldPlay', scope: 'all', perItem: false, steps: (i) => [{ source: 'own', model: i.worldPlay }, { source: 'helper', model: i.helper }, { source: 'sensor', model: i.sensor }, { source: 'litopys', model: i.library }, { source: 'chat', model: i.chat, chat: true }, { source: 'default', model: i.appDefault }] },
  // World build: World's build model, chat, default (plugins/world `buildModel`)
  { id: 'worldBuild', scope: 'all', perItem: false, steps: (i) => [{ source: 'own', model: i.worldBuild }, { source: 'helper', model: i.helper }, { source: 'chat', model: i.chat, chat: true }, { source: 'default', model: i.appDefault }] },
  // Meanwhile: its own, World, sensor, Library, chat, default (plugins/meanwhile `modelFor`)
  { id: 'meanwhile', scope: 'all', perItem: false, steps: (i) => [{ source: 'own', model: i.meanwhile }, { source: 'helper', model: i.helper }, { source: 'world', model: i.worldPlay }, { source: 'sensor', model: i.sensor }, { source: 'litopys', model: i.library }, { source: 'chat', model: i.chat, chat: true }, { source: 'default', model: i.appDefault }] },
  // Direction: its own, nothing else, not even the helper model: an empty field means it does not run (plugins/direction)
  { id: 'direction', scope: 'all', perItem: false, steps: (i) => [{ source: 'own', model: i.direction }] },
  // Library (Litopys): its own, else the chat's (plugins/litopys)
  { id: 'library', scope: 'all', perItem: false, steps: (i) => [{ source: 'own', model: i.library }, { source: 'helper', model: i.helper }, { source: 'chat', model: i.chat, chat: true }] },
  // Letters: its own, Library, default (plugins/letters `letterModelSource`)
  { id: 'letters', scope: 'all', perItem: false, steps: (i) => [{ source: 'own', model: i.letters }, { source: 'helper', model: i.helper }, { source: 'litopys', model: i.library }, { source: 'default', model: i.appDefault }] },
  // Agents: the agent's own role model, the Agents model, sensor, chat, default (plugins/agents `modelFor`)
  { id: 'agents', scope: 'all', perItem: true, steps: (i) => [{ source: 'own', model: i.agents }, { source: 'helper', model: i.helper }, { source: 'sensor', model: i.sensor }, { source: 'chat', model: i.chat, chat: true }, { source: 'default', model: i.appDefault }] },
]

/** The helper's model in force and where it comes from, for every helper, in the order the page lists them. */
export function resolveHelperModels(inputs: HelperModelInputs): HelperRow[] {
  return HELPERS.map((h) => {
    const steps = h.steps(inputs)
    const hit = walk(steps)
    return { id: h.id, scope: h.scope, perItem: h.perItem, ...hit, chain: steps.map((s) => ({ source: s.source, model: s.model.trim() })) }
  })
}

/** One helper's row. */
export function helperRow(rows: HelperRow[], id: HelperId): HelperRow | undefined {
  return rows.find((r) => r.id === id)
}

/** The helpers that run on the Dashboard's sensor model right now, because their own fields are empty. */
export function helpersOnSensor(rows: HelperRow[]): HelperId[] {
  return rows.filter((r) => r.id !== 'sensor' && r.source === 'sensor').map((r) => r.id)
}
