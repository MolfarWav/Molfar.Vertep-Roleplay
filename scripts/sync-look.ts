/**
 * Pastes the look pack (src/lib/look/pack.js) into the plugin that asks the model (#630).
 *
 *   bun scripts/sync-look.ts          rewrite the generated block of the plugin
 *   bun scripts/sync-look.ts --check  exit 1 when a copy is out of date (the tests do the same)
 *
 * Same method as scripts/sync-creator.ts: the engine loads one file per plugin, with no imports.
 */
import fs from 'node:fs'

const root = new URL('../', import.meta.url)
const read = (rel: string) => fs.readFileSync(new URL(rel, root), 'utf8')
const lf = (s: string) => s.replace(/\r\n/g, '\n')
export const SOURCE = 'src/lib/look/pack.js'
export const PLUGINS = ['plugins/look/plugin.js']
export const BEGIN = '// ==== BEGIN GENERATED: src/lib/look/pack.js (bun scripts/sync-look.ts) ===='
export const END = '// ==== END GENERATED: look pack ===='

/** The source as one block: `export` removed, LF line endings. */
export function generatedBlock(): string {
  return [BEGIN, lf(read(SOURCE)).replace(/^export /gm, '').trimEnd(), END].join('\n')
}

/** `plugin` (LF) with its generated block replaced by `block`; null when the markers are missing. */
export function withBlock(plugin: string, block: string): string | null {
  const a = plugin.indexOf(BEGIN)
  const b = plugin.indexOf(END)
  if (a < 0 || b < a) return null
  return plugin.slice(0, a) + block + plugin.slice(b + END.length)
}

/** The plugin files whose copy differs from the source, or that have no markers. Line endings do not count. */
export function outOfDate(): string[] {
  const block = generatedBlock()
  return PLUGINS.filter((rel) => {
    const now = lf(read(rel))
    return withBlock(now, block) !== now
  })
}

if (import.meta.main) {
  const check = process.argv.includes('--check')
  const block = generatedBlock()
  let bad = 0
  for (const rel of PLUGINS) {
    const path = new URL(rel, root)
    const raw = fs.readFileSync(path, 'utf8')
    const next = withBlock(lf(raw), block)
    if (next === null) { console.error(`${rel} has no generated block markers`); bad++; continue }
    const out = raw.includes('\r\n') ? next.replace(/\n/g, '\r\n') : next
    if (out === raw) continue
    if (check) { console.error(`${rel} is out of date: run bun scripts/sync-look.ts`); bad++ } else fs.writeFileSync(path, out)
  }
  if (bad) process.exit(1)
}
