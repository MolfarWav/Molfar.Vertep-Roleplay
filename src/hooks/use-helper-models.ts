// The fields every helper's model chain reads (GitHub #509), fetched once and resolved by `src/lib/helper-models.ts`.
// A plugin that is not installed answers 404: its helper is left out. `refreshKey` re-reads after a field is saved.

import { useEffect, useMemo, useState } from 'react'
import { ApiError, j } from '@/lib/engine'
import { EMPTY_INPUTS, resolveHelperModels, type HelperId, type HelperModelInputs, type HelperRow } from '@/lib/helper-models'
import { useApp } from '@/lib/store'

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

/** One GET: the fields it gave, or null when the plugin is missing (404); any other failure throws. */
async function get<T>(path: string): Promise<T | null> {
  try {
    return await j<T>(path)
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null
    throw e
  }
}

export interface HelperModelsState {
  rows: HelperRow[]
  loading: boolean
  failed: boolean
}

/** Each helper's plugin; without it the helper has no row. */
const PLUGIN_OF: Partial<Record<HelperId, keyof Missing>> = {
  sensor: 'dashboard', soul: 'dashboard', cardTasks: 'profile', worldPlay: 'world', worldBuild: 'world', meanwhile: 'meanwhile',
  direction: 'direction', library: 'litopys', letters: 'letters', agents: 'agents',
}
type Missing = { dashboard: boolean; profile: boolean; world: boolean; meanwhile: boolean; direction: boolean; litopys: boolean; letters: boolean; agents: boolean }

/** `chatModel`: the model of the chat the helpers are shown for, when there is one (the Models page has none).
 *  `override`: a field the screen is editing and has not saved yet, so its line shows what Save will do. */
export function useHelperModels(chatModel = '', refreshKey = 0, override?: Partial<HelperModelInputs>): HelperModelsState {
  const appDefault = useApp((s) => str(s.model))
  const cardTasks = useApp((s) => str(s.settings.cardTasks?.model))
  const helper = useApp((s) => str(s.settings.helperModel))
  const [fields, setFields] = useState<Partial<HelperModelInputs> | null>(null)
  const [missing, setMissing] = useState<Missing | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    setFailed(false)
    void (async () => {
      try {
        const [dash, world, mw, dir, lit, letters, agents] = await Promise.all([
          get<{ sensorModel?: unknown }>('/dashboard/config'),
          get<{ model?: unknown; buildModel?: unknown }>('/world/config'),
          get<{ config?: { model?: unknown } }>('/meanwhile/config'),
          get<{ config?: { model?: unknown } }>('/direction/config'),
          get<{ model?: unknown }>('/litopys/config'),
          get<{ config?: { model?: unknown } }>('/letters'),
          get<{ model?: unknown }>('/agents/config'),
        ])
        if (!alive) return
        setFields({
          sensor: str(dash?.sensorModel),
          worldPlay: str(world?.model),
          worldBuild: str(world?.buildModel),
          meanwhile: str(mw?.config?.model),
          direction: str(dir?.config?.model),
          library: str(lit?.model),
          letters: str(letters?.config?.model),
          agents: str(agents?.model),
        })
        // the Profile plugin has no config route of its own: Card tasks are in the app's settings
        setMissing({ dashboard: !dash, profile: false, world: !world, meanwhile: !mw, direction: !dir, litopys: !lit, letters: !letters, agents: !agents })
      } catch {
        if (alive) setFailed(true)
      }
    })()
    return () => { alive = false }
  }, [refreshKey])

  const rows = useMemo(() => {
    if (!fields || !missing) return []
    const inputs: HelperModelInputs = { ...EMPTY_INPUTS, ...fields, appDefault, cardTasks, helper, chat: chatModel.trim(), ...override }
    return resolveHelperModels(inputs).filter((r) => {
      const plugin = PLUGIN_OF[r.id]
      return !plugin || !missing[plugin]
    })
  }, [fields, missing, appDefault, cardTasks, helper, chatModel, override?.sensor])

  return { rows, loading: !fields && !failed, failed }
}
