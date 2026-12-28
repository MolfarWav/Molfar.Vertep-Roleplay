/**
 * Puts a built copy of src/lib/card-ops.ts into plugins/studio-cards/plugin.js (Molfar.Vertep#623).
 *
 *   bun scripts/sync-card-ops.ts          rewrite the generated block of the plugin
 *   bun scripts/sync-card-ops.ts --check  exit 1 when a source or the block changed since (the tests do the same)
 *
 * The engine loads one file per plugin, with no imports, and the source is TypeScript with imports, so the block is
 * a bundle. Its header records a hash of the sources and one of the block itself: the check does not depend on
 * which Bun version built it.
 */
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

const root = new URL('../', import.meta.url)
const read = (rel: string) => fs.readFileSync(new URL(rel, root), 'utf8').replace(/\r\n/g, '\n')
export const SOURCES = ['src/lib/card-ops.ts', 'src/lib/card-relations.ts', 'src/lib/lore-conditions.ts', 'src/lib/pair-ties.js', 'src/lib/profile.ts']
export const PLUGIN = 'plugins/studio-cards/plugin.js'
export const BEGIN = '// ==== BEGIN GENERATED: src/lib/card-ops.ts (bun scripts/sync-card-ops.ts) ===='
export const END = '// ==== END GENERATED: card-ops ===='

const hash = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 16)
const sourcesHash = () => hash(SOURCES.map(read).join('\0'))
const header = (body: string) => `// sources=${sourcesHash()} block=${hash(body)}`

export async function generatedBlock(): Promise<string> {
  const built = await Bun.build({ entrypoints: [path.join(import.meta.dir, '..', SOURCES[0]!)], format: 'esm', target: 'browser' })
  if (!built.success) throw new Error(built.logs.join('\n'))
  const text = (await built.outputs[0]!.text()).replace(/\r\n/g, '\n')
  for (const [, file] of text.matchAll(/^\/\/ (src\/\S+)$/gm)) {
    if (!SOURCES.includes(file!)) throw new Error(`${file} is bundled but not listed in SOURCES`)
  }
  const body = text.replace(/\nexport \{[\s\S]*?\};\n?/, '\n').trimEnd()
  return [BEGIN, header(body), body, END].join('\n')
}

function parts(plugin: string): { before: string; stamp: string; body: string; after: string } | null {
  const a = plugin.indexOf(BEGIN)
  const b = plugin.indexOf(END)
  if (a < 0 || b < a) return null
  const [, stamp = '', ...body] = plugin.slice(a, b).trimEnd().split('\n')
  return { before: plugin.slice(0, a), stamp, body: body.join('\n'), after: plugin.slice(b + END.length) }
}

/** Why the plugin's copy is not current, or null. */
export function outOfDate(): string | null {
  const found = parts(read(PLUGIN))
  if (!found) return `${PLUGIN} has no generated block markers`
  return found.stamp === header(found.body) ? null : `${PLUGIN} is out of date: run bun scripts/sync-card-ops.ts`
}

if (import.meta.main) {
  if (process.argv.includes('--check')) {
    const why = outOfDate()
    if (why) { console.error(why); process.exit(1) }
  } else {
    const found = parts(read(PLUGIN))
    if (!found) { console.error(`${PLUGIN} has no generated block markers`); process.exit(1) }
    fs.writeFileSync(new URL(PLUGIN, root), found.before + (await generatedBlock()) + found.after)
  }
}
