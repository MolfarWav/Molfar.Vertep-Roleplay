// Where a card sends its scenario in the prompt (`studio.scenarioPlace`). Absent = the preset's Scenario section decides.
// The engine plugin reads it in `scenarioPlaceOf` (plugins/engine/plugin.js): the same positions and defaults.

export const SCENARIO_POSITIONS = ['before-system', 'after-system', 'in-chat'] as const
export type ScenarioPosition = (typeof SCENARIO_POSITIONS)[number]
export interface ScenarioPlace { position: ScenarioPosition; depth: number; role: 'system' | 'user' | 'assistant' }

export const SCENARIO_DEPTH = 4

export function cleanScenarioPlace(v: unknown): ScenarioPlace | undefined {
  const p = v && typeof v === 'object' ? (v as Record<string, unknown>) : null
  const position = SCENARIO_POSITIONS.find((x) => x === p?.position)
  if (!p || !position) return undefined
  const depth = Number(p.depth)
  return {
    position,
    depth: p.depth != null && Number.isFinite(depth) ? Math.min(100, Math.max(0, Math.floor(depth))) : SCENARIO_DEPTH,
    role: p.role === 'user' || p.role === 'assistant' ? p.role : 'system',
  }
}
