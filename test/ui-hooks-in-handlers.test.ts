/**
 * A React hook runs only while a component renders. A plain function that calls one and is itself called from a click throws
 * "Invalid hook call" and does nothing: the model settings did not open that way in 4.229.0 (Molfar.Vertep#750). Neither the
 * typecheck nor a build sees it. This walks the top-level functions of src/ whose name is neither a component's nor a hook's.
 */
import { describe, expect, it } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

const ROOT = join(import.meta.dir, '..')

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) walk(path, out)
    else if (/\.tsx?$/.test(entry.name)) out.push(path)
  }
  return out
}

/** `name: hook` for each plain top-level `function name(…) { … }` that calls a hook. Its body ends at the first `}` in column 0. */
export function hooksInPlainFunctions(source: string): string[] {
  const text = source.replace(/\r\n/g, '\n')
  const found: string[] = []
  for (const m of text.matchAll(/^(?:export )?(?:default )?(?:async )?function (\w+)/gm)) {
    const name = m[1]!
    if (/^[A-Z]/.test(name) || /^use[A-Z]/.test(name)) continue
    const from = m.index + m[0].length
    const end = text.indexOf('\n}', from)
    const hook = /(?<![\w.'"`])(use[A-Z]\w*)\(/.exec(text.slice(from, end < 0 ? undefined : end))
    if (hook) found.push(`${name}: ${hook[1]}`)
  }
  return found
}

describe('hooks stay in components and hooks', () => {
  it('finds a hook in a plain function, and leaves components, hooks and store reads alone', () => {
    expect(hooksInPlainFunctions("export function open(): void {\n  const t = useT()\n}\n")).toEqual(['open: useT'])
    expect(hooksInPlainFunctions("function Row() {\n  const t = useT()\n}\nexport function useRow() {\n  return useT()\n}\nfunction read() {\n  return useApp.getState()\n}\n")).toEqual([])
  })

  it('no plain function in src/ calls a hook', () => {
    const bad = walk(join(ROOT, 'src')).flatMap((file) => hooksInPlainFunctions(readFileSync(file, 'utf8')).map((x) => `${relative(ROOT, file).replaceAll('\\', '/')} ${x}`))
    expect(bad).toEqual([])
  })
})
