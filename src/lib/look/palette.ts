// From a theme's colours to the values the page is painted with (#630). One function for the renderer
// (components/theme-applier.tsx) and for the preview and the contrast check of "Change with Molfar", so they agree. Pure.
import type { ThemePreset } from '@/lib/types'
import { legibleFill } from '@/lib/utils'
import type { LookColors, LookTokenId } from './ops'

/** The two colours a user may set over any theme (Appearance > More); '' = the theme's. */
export interface OwnColors { quoteColor: string; italicsColor: string }

/** Blend two hex colors; t=0 is a, t=1 is b. */
export function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16)
  const pb = parseInt(b.slice(1), 16)
  const ch = (shift: number) => {
    const va = (pa >> shift) & 0xff
    const vb = (pb >> shift) & 0xff
    return Math.round(va + (vb - va) * t)
  }
  return `#${[16, 8, 0].map((s) => ch(s).toString(16).padStart(2, '0')).join('')}`
}

/** Every CSS variable a theme sets; null = it leaves the variable alone (headings without a colour of their own). */
export function paletteVars(c: ThemePreset['colors'], own: OwnColors): Record<string, string | null> {
  return {
    '--background': c.chatBg,
    '--foreground': c.mainText,
    '--card': c.uiBg,
    '--card-foreground': c.mainText,
    '--popover': c.uiBg,
    '--popover-foreground': c.mainText,
    '--primary': c.accent,
    '--ring': c.accent,
    '--secondary': c.userTint,
    '--muted': c.charTint,
    '--border': c.borders,
    '--input': c.borders,
    // Foreground COUNTERPARTS are derived from the palette itself, never left
    // at the base-theme value: the base pair is only correct for its own mode,
    // and a dark palette applied over the light base produced dark-on-dark
    // hovers (menu items) and unreadable muted text. Deriving keeps every
    // pair consistent for ANY preset, including user-authored ones.
    '--primary-foreground': c.chatBg,
    // second accent: absent on a preset = the accent, so older themes look as before
    // the page colour is its text: a light accent on a light page is darkened until it reads (4.5:1)
    '--cta': legibleFill(c.cta || c.accent, c.chatBg),
    '--cta-foreground': c.chatBg,
    '--secondary-foreground': c.mainText,
    '--muted-foreground': mix(c.mainText, c.chatBg, 0.35),
    // accent needs to be visible against the card it hovers on (userTint is
    // often nearly identical to uiBg): nudge it toward the text color
    '--accent': mix(c.userTint, c.mainText, 0.1),
    '--accent-foreground': c.mainText,
    // Roleplay prose colors: *actions* and "spoken dialogue".
    '--tap-italics': own.italicsColor || c.italics,
    '--tap-quotes': own.quoteColor || c.quotes,
    '--tap-main-text': c.mainText,
    // Optional per-level heading colors: presets without them keep
    // inherited heading colors, so existing themes render unchanged.
    '--tap-h1': c.heading1 || null,
    '--tap-h2': c.heading2 || null,
    '--tap-h3': c.heading3 || null,
  }
}

/** The colours in force by token: the theme's, with the user's own dialogue and narration colours over them. */
export function colorsInForce(c: ThemePreset['colors'], own: OwnColors): LookColors {
  const hex = (v: string | undefined) => (v && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : undefined)
  return {
    mainText: hex(c.mainText), quotes: hex(own.quoteColor) ?? hex(c.quotes), italics: hex(own.italicsColor) ?? hex(c.italics),
    heading1: hex(c.heading1), heading2: hex(c.heading2), heading3: hex(c.heading3), chatBg: hex(c.chatBg), uiBg: hex(c.uiBg),
    userTint: hex(c.userTint), charTint: hex(c.charTint), borders: hex(c.borders), accent: hex(c.accent), cta: hex(c.cta) ?? hex(c.accent),
  }
}

const CHAT_VAR: Partial<Record<LookTokenId, string>> = {
  mainText: '--tap-main-text', quotes: '--tap-quotes', italics: '--tap-italics', heading1: '--tap-h1', heading2: '--tap-h2', heading3: '--tap-h3',
}
/** The variables one chat's own colours set on that chat's root. */
export const chatColorVars = (colors: LookColors | undefined): Record<string, string> =>
  Object.fromEntries(Object.entries(colors ?? {}).flatMap(([id, v]) => (CHAT_VAR[id as LookTokenId] && v ? [[CHAT_VAR[id as LookTokenId]!, v]] : [])))
