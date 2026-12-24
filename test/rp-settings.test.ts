import { describe, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { strToU8, zipSync } from 'fflate'
import { backupSummary } from '../src/lib/backup-summary'
import { defaultSettings, seedThemes } from '../src/lib/seed'
import { CONTROL_SECTIONS, LOOK_EXTRA, SEARCH_ITEMS, SETTINGS_SECTIONS, searchSettings, settingsPlace } from '../src/lib/settings-index'
import { translationTarget } from '../src/lib/translation-target'

const read = (p: string) => readFileSync(join(import.meta.dir, '..', p), 'utf8')

describe('settings search (RPB-05)', () => {
  it('every section has an entry and every control is findable by its own name', () => {
    for (const s of SETTINGS_SECTIONS) expect(SEARCH_ITEMS.some((i) => i.section === s.id && i.row === ''), s.id).toBe(true)
    for (const s of CONTROL_SECTIONS) for (const c of s.controls) expect(SEARCH_ITEMS.some((i) => i.section === s.id && i.row === c.key), String(c.key)).toBe(true)
  })

  it('an old section name opens the part of Appearance it became', () => {
    expect(SETTINGS_SECTIONS.map((s) => s.id)).toEqual(['appearance', 'chat', 'streaming', 'studio-import', 'data', 'guide'])
    expect(settingsPlace('themes')).toEqual({ section: 'appearance', row: 'theme' })
    expect(settingsPlace('custom-css')).toEqual({ section: 'appearance', row: 'css-editor' })
    expect(settingsPlace('data', 'data-save')).toEqual({ section: 'data', row: 'data-save' })
    for (const row of LOOK_EXTRA) expect(SEARCH_ITEMS.some((i) => i.section === 'appearance' && i.row === row), row).toBe(true)
  })

  it('a control in no group would not be shown', () => {
    for (const s of CONTROL_SECTIONS) {
      const grouped = (s.groups ?? []).flatMap((g) => g.keys)
      expect([...grouped].sort(), s.id).toEqual(s.controls.map((c) => c.key).sort())
    }
  })

  it('finds by synonyms in both languages, whatever the interface language is', () => {
    for (const lang of ['en', 'uk'] as const) {
      for (const q of ['backup', 'копія', 'reset', 'скинути', 'theme', 'тема', 'темна', 'dark', 'voice', 'голос', 'delete', 'мова', 'шрифт', 'перевірка']) {
        expect(searchSettings(q, lang).length, `${lang}: ${q}`).toBeGreaterThan(0)
      }
    }
    expect(searchSettings('копія', 'uk').some((i) => i.row === 'data-save')).toBe(true)
    expect(searchSettings('reset', 'en').some((i) => i.row === 'data-reset')).toBe(true)
    expect(searchSettings('reset', 'en').some((i) => i.section === 'studio-import')).toBe(false)
    expect(searchSettings('zzzz', 'en')).toEqual([])
  })

  it('every row a hit can mark exists in the screens', () => {
    const screens = ['views/settings-view', 'settings/look-page', 'settings/custom-css-section', 'settings/prose-colors-section', 'guide/guide-settings']
      .map((f) => read(`src/components/${f}.tsx`)).join('\n')
    const controls = new Set(CONTROL_SECTIONS.flatMap((s) => s.controls.map((c) => String(c.key))))
    for (const { row } of SEARCH_ITEMS) {
      if (!row || controls.has(row)) continue
      const ok = screens.includes(`data-set="${row}"`) || screens.includes(`'data-set': '${row}'`) || (row.startsWith('import-') && screens.includes(`id: "${row.slice(7)}"`)) || screens.includes(`id="${row}"`)
      expect(ok, row).toBe(true)
    }
  })
})

describe('what stands under messages (RPB-07)', () => {
  const HIDDEN = ['showTokens', 'showCache', 'showModelIcons', 'showGenTimer'] as const
  const shipped = JSON.parse(read('data/settings.json')).ui as Record<string, unknown>

  it('a new install shows only time and price', () => {
    const fresh = { ...defaultSettings(), ...shipped } as unknown as Record<string, unknown>
    for (const k of HIDDEN) expect(fresh[k], k).toBe(false)
    expect(fresh.showTimestamps).toBe(true)
    expect(fresh.showCost).toBe(true)
  })

  // data/ is never part of an update, and a stored profile is laid over the seed
  it('a stored profile without these keys keeps the old look', () => {
    const stored = { translation: { provider: 'llm' } }
    const merged = { ...defaultSettings(), ...stored } as unknown as Record<string, unknown>
    for (const k of HIDDEN) expect(merged[k], k).toBe(true)
  })
})

describe('translation language (RPB-17)', () => {
  const of = (language: string, targetLanguage: string) => translationTarget({ language, translation: { targetLanguage } })

  it('follows the interface until the player picks one', () => {
    expect(of('uk', '')).toBe('Ukrainian')
    expect(of('en', '')).toBe('English')
    expect(defaultSettings().translation.targetLanguage).toBe('')
    expect(JSON.parse(read('data/settings.json')).ui.translation.targetLanguage).toBeUndefined()
  })

  it('a stored language stays, the old default too: someone may read in it', () => {
    expect(of('uk', 'German')).toBe('German')
    expect(of('uk', 'English')).toBe('English')
    expect(of('uk', 'Spanish')).toBe('Spanish')
  })
})

describe('what a backup holds (RPB-14)', () => {
  const zip = (files: Record<string, string>) => zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])))

  it('reads the date and the counts of this app’s copy', () => {
    const got = backupSummary(zip({
      'settings.json': JSON.stringify({ app: 'studio', exportedAt: '2026-01-02T10:00:00.000Z' }),
      'characters/a.json': '{}', 'characters/b.json': '{}', 'chats/a/1.jsonl': '', 'chats/a/1.meta.json': '{}',
    }))
    expect(got).toEqual({ app: true, date: '2026-01-02T10:00:00.000Z', characters: 2, chats: 1 })
  })

  it('another app’s zip has no date and replaces no settings; a broken file reads as null', () => {
    expect(backupSummary(zip({ 'data/u/characters/a.png': 'x', 'data/u/group chats/1.jsonl': '' }))).toEqual({ app: false, date: null, characters: 1, chats: 1 })
    expect(backupSummary(strToU8('not a zip'))).toBeNull()
  })
})

describe('accent text on light themes (RPB-39)', () => {
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  const lum = (c: number[]) => {
    const [r, g, b] = c.map((v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 }) as [number, number, number]
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const ratio = (a: number[], b: number[]) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number]; return (hi + 0.05) / (lo + 0.05) }
  const css = read('src/globals.css')
  const [light, dark] = [...css.matchAll(/--primary-ink-shade:\s*(\d+)%/g)].map((m) => Number(m[1]) / 100) as [number, number]

  it('links reach 4.5:1 on every surface of the light theme', () => {
    const theme = seedThemes.find((t) => t.id === 'theme_daylight')!.colors
    const ink = rgb(theme.accent).map((v) => Math.round(v * (1 - light)))
    const hover = rgb(theme.userTint).map((v, i) => Math.round(v + (rgb(theme.mainText)[i]! - v) * 0.1))
    for (const bg of [rgb(theme.chatBg), rgb(theme.uiBg), rgb(theme.userTint), hover]) {
      expect(ratio(ink, bg)).toBeGreaterThanOrEqual(4.5)
    }
    expect(css).toContain('--text-color-primary: color-mix(in srgb, var(--primary), black var(--primary-ink-shade))')
  })

  it('dark themes keep the accent as it is', () => expect(dark).toBe(0))
})
