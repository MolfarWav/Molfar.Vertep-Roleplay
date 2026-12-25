/**
 * Colours mean one thing (docs/UI-CATALOG.md 2.4): `cta` is what acts and what is picked, `primary` is the brand only
 * (red in Vertep): the rail, ornaments, a "you are here" dot. A picked chip or tile in `primary` looks like an error there.
 */
import { expect, it } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

const SRC = join(import.meta.dir, '..', 'src')
/** The brand's places, and how many lines there may use `primary`. A new line anywhere else takes `cta`. */
const BRAND: Record<string, number> = {
  'components/chat/direction-sheet.tsx': 1,
  'components/chat/group-member-bar.tsx': 1,
  'components/chat/place-map-board.tsx': 4,
  'components/create/creator-parts.tsx': 1,
  'components/home/block-continue.tsx': 1,
  'components/library/litopys-view.tsx': 1,
  'components/markdown.tsx': 1,
  'components/persona/persona-hero.tsx': 2,
  'components/shell/app-shell.tsx': 2,
  'components/shell/backstage-chip.tsx': 2,
  'components/shell/desktop-windows.tsx': 1,
  'components/shell/inbox.tsx': 1,
  'components/shell/mobile-tab-bar.tsx': 2,
  'components/ui/avatar.tsx': 1,
  'components/ui/switch.tsx': 1,
  'components/views/extensions-view.tsx': 1,
  'components/views/presets-view.tsx': 1,
  'components/views/quickreplies-view.tsx': 1,
}
const USE = /(?<![\w-])(?:border|border-l|bg|ring|text|accent|fill|stroke|from|to)-primary(?!-foreground)(?![\w-])|var\(--primary\)/

function walk(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) walk(join(dir, e.name), out)
    else if (e.name.endsWith('.tsx')) out.push(join(dir, e.name))
  }
  return out
}

it('primary is the brand only; what acts or is picked takes cta', () => {
  const over: string[] = []
  for (const file of walk(SRC)) {
    const name = relative(SRC, file).replaceAll('\\', '/')
    const lines = readFileSync(file, 'utf8').split('\n').flatMap((l, i) => (USE.test(l) ? [i + 1] : []))
    if (lines.length > (BRAND[name] ?? 0)) over.push(`${name}: lines ${lines.join(', ')} (allowed ${BRAND[name] ?? 0})`)
  }
  expect(over, 'use cta (picked: border-cta bg-cta/15 text-foreground)').toEqual([])
})
