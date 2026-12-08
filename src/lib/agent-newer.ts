/**
 * An installed agent that came from one of the app's recipes stays at its old version until it is installed again, and an
 * app update does not do that (Molfar.Vertep#566). This says when the app carries a newer one.
 */
import type { CanvasFile } from '@/canvas-kit/graph'
import { AGENT_RECIPES } from '@/lib/forge-recipes'

const parts = (v: string) => v.split('.').map((x) => Number.parseInt(x, 10) || 0)

/** Is version `a` above `b`? "2.10.0" is above "2.9.1". */
export function versionAbove(a: string, b: string): boolean {
  const x = parts(a)
  const y = parts(b)
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0)
    if (d) return d > 0
  }
  return false
}

/**
 * The recipe that is newer than this installed agent, or null. The author must match too: a user's own agent that happens
 * to carry a recipe's id is never offered to be overwritten.
 */
export function newerRecipe(agent: { id: string; author?: string; version?: string }): { file: CanvasFile; version: string } | null {
  if (!agent.version) return null
  for (const file of AGENT_RECIPES) {
    const a = file.agent as { id?: string; author?: string; version?: string } | undefined
    if (a?.id !== agent.id || (a.author ?? '') !== (agent.author ?? '') || !a.version) continue
    return versionAbove(a.version, agent.version) ? { file, version: a.version } : null
  }
  return null
}
