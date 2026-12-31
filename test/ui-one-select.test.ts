/**
 * One select in the whole app (Molfar.Vertep#659): a drop-down is `Select` from src/components/ui/select.tsx. A native
 * <select> draws the system's own list, in the system's colours, beside the app's. `<option>` stays: a <datalist> needs it.
 */
import { describe, expect, it } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

/** Files that may hold a native select, each with the reason. Empty on purpose: add one only when `Select` cannot do the job. */
const ALLOWED: Record<string, string> = {}

const ROOT = join(import.meta.dir, '..')
const SRC = join(ROOT, 'src')
const NATIVE = /<select[\s>]/

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) walk(path, out)
    else if (entry.name.endsWith('.tsx')) out.push(path)
  }
  return out
}

const found = walk(SRC).filter((file) => NATIVE.test(readFileSync(file, 'utf8'))).map((file) => relative(ROOT, file).replaceAll('\\', '/'))

describe('one select', () => {
  it('no native <select> in src/ outside the allow list', () => {
    expect(found.filter((file) => !(file in ALLOWED)), 'use Select from @/components/ui/select (`wide` on SelectContent for long rows)').toEqual([])
  })

  it('the allow list names only files that still need it', () => {
    expect(Object.keys(ALLOWED).filter((file) => !found.includes(file))).toEqual([])
  })
})
