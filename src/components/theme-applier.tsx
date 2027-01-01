
import { useEffect } from 'react'
import { useApp } from '@/lib/store'
import { paletteVars } from '@/lib/look/palette'
import { useLookPreview } from '@/lib/look/preview'
import { hexLuminance } from '@/lib/utils'
import type { AppSettings } from '@/lib/types'

/**
 * Applies the active theme preset, UI scale, and custom CSS to the DOM.
 * The preset is the single source of truth — its palette overrides the base
 * design tokens as inline CSS vars on <html>, and its brightness drives the
 * light/dark class (there is no separate mode control in the UI).
 */
/** Built-in prose fonts. */
export const PROSE_FONTS: { id: AppSettings['proseFont']; label: string; stack: string }[] = [
  { id: 'noto-serif', label: 'Noto Serif', stack: '"Noto Serif", Georgia, serif' },
  { id: 'noto', label: 'Noto Sans', stack: '"Noto Sans Variable", "Noto Sans", sans-serif' },
  { id: 'system', label: 'System', stack: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' },
  { id: 'inter', label: 'Inter', stack: '"Inter Variable", Inter, sans-serif' },
  { id: 'georgia', label: 'Georgia (serif)', stack: 'Georgia, "Times New Roman", serif' },
  { id: 'times', label: 'Times New Roman', stack: '"Times New Roman", Times, serif' },
  { id: 'verdana', label: 'Verdana', stack: 'Verdana, Geneva, sans-serif' },
  { id: 'jetbrains', label: 'JetBrains Mono', stack: '"JetBrains Mono Variable", "JetBrains Mono", monospace' },
]

export function ThemeApplier() {
  const themeMode = useApp((s) => s.settings.themeMode)
  const activeThemeId = useApp((s) => s.settings.activeThemeId)
  const customCss = useApp((s) => s.settings.customCss)
  const uiScale = useApp((s) => s.settings.uiScale)
  const avatarScale = useApp((s) => s.settings.avatarScale)
  const reducedMotion = useApp((s) => s.settings.reducedMotion)
  const quoteStyle = useApp((s) => s.settings.quoteStyle)
  const proseFont = useApp((s) => s.settings.proseFont)
  const fontScale = useApp((s) => s.settings.fontScale)
  const lineSpacing = useApp((s) => s.settings.lineSpacing)
  const paragraphSpacing = useApp((s) => s.settings.paragraphSpacing)
  /** Per-user override; empty string falls back to the active theme's quote color. */
  const quoteColor = useApp((s) => s.settings.quoteColor)
  const italicsColor = useApp((s) => s.settings.italicsColor)
  const themes = useApp((s) => s.themes)
  const updateSettings = useApp((s) => s.updateSettings)
  /** a theme being tried in "Change with Molfar": drawn instead of the active one, never saved from here */
  const preview = useLookPreview((s) => s.theme)

  // Quote emphasis (plain / bold / glow / underline) is a class on <html> so
  // the rule lives in CSS and stays overridable from the Custom CSS editor.
  useEffect(() => {
    const root = document.documentElement
    const all = ['quotes-default', 'quotes-bold', 'quotes-glow', 'quotes-underline']
    root.classList.remove(...all)
    root.classList.add(`quotes-${quoteStyle}`)
    return () => root.classList.remove(...all)
  }, [quoteStyle])

  // dark/light mode class; a previewed theme brings its own side without touching the saved one
  const mode = preview ? (hexLuminance(preview.colors.chatBg) < 0.5 ? 'dark' : 'light') : themeMode
  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('dark', mode === 'dark')
    root.classList.toggle('light', mode === 'light')
  }, [mode])

  // theme preset -> CSS variable overrides
  useEffect(() => {
    const root = document.documentElement
    const theme = themes.find((t) => t.id === activeThemeId)
    const colors = preview?.colors ?? theme?.colors
    if (!colors) return
    const vars = paletteVars(colors, preview?.own ?? { quoteColor, italicsColor })
    for (const [key, value] of Object.entries(vars)) {
      if (value) root.style.setProperty(key, value)
      else root.style.removeProperty(key)
    }
    return () => Object.keys(vars).forEach((k) => root.style.removeProperty(k))
  }, [activeThemeId, themes, themeMode, quoteColor, italicsColor, preview])

  // ui scale + reduced motion
  useEffect(() => {
    const root = document.documentElement
    root.style.fontSize = uiScale === 100 ? '' : `${uiScale}%`
    root.style.setProperty('--avatar-scale', String(avatarScale / 100))
    root.style.setProperty('scroll-behavior', reducedMotion ? 'auto' : '')
  }, [uiScale, reducedMotion])

  // The preset IS the mode: a light palette (Daylight) implies light mode,
  // a dark one implies dark. settings.themeMode is kept in sync as a derived
  // value for consumers (toaster theme, palette action) — there is no
  // separate mode control anywhere in the UI.
  useEffect(() => {
    const theme = themes.find((t) => t.id === activeThemeId)
    const dark = theme ? hexLuminance(theme.colors.chatBg) < 0.5 : themeMode === 'dark'
    const derived = dark ? 'dark' : 'light'
    if (derived !== themeMode) updateSettings({ themeMode: derived })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeThemeId, themes])

  // prose font (chat text) + scale — CSS vars consumed by .mes_text
  useEffect(() => {
    const root = document.documentElement
    const stack = PROSE_FONTS.find((f) => f.id === proseFont)?.stack
    // unknown id: clear the override so .mes_text falls back to inherit —
    // an empty-string var would also fall back, but only by accident
    if (stack) root.style.setProperty('--prose-font', stack)
    else root.style.removeProperty('--prose-font')
    root.style.setProperty('--prose-scale', String(fontScale / 100))
    root.style.setProperty('--prose-line-height', String(lineSpacing / 100))
    root.style.setProperty('--prose-para-gap', `${paragraphSpacing}px`)
  }, [proseFont, fontScale, lineSpacing, paragraphSpacing])

  // custom css injection
  useEffect(() => {
    let el = document.getElementById('tapestry-custom-css') as HTMLStyleElement | null
    if (!customCss.trim()) {
      el?.remove()
      return
    }
    if (!el) {
      el = document.createElement('style')
      el.id = 'tapestry-custom-css'
      document.head.appendChild(el)
    }
    el.textContent = customCss
    return () => el?.remove()
  }, [customCss])

  return null
}
