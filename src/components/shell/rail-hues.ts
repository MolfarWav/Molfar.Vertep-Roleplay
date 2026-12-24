// One hue per rail item (docs/UI-CATALOG.md 8.2), so a glance at the icon tells the section. The colour tints the icon
// only; the label stays neutral and the icon shapes differ, so colour is never the only cue. Plain Tailwind classes,
// written out in full so the class scanner finds them.

export type RailHue = 'sky' | 'rose' | 'violet' | 'cyan' | 'amber' | 'fuchsia' | 'emerald' | 'orange' | 'indigo' | 'lime' | 'blue' | 'yellow' | 'teal' | 'red' | 'pink' | 'zinc'

export const RAIL_HUES: Record<RailHue, string> = {
  sky: 'text-sky-600 dark:text-sky-400',
  rose: 'text-rose-600 dark:text-rose-400',
  violet: 'text-violet-600 dark:text-violet-400',
  cyan: 'text-cyan-600 dark:text-cyan-400',
  amber: 'text-amber-600 dark:text-amber-400',
  fuchsia: 'text-fuchsia-600 dark:text-fuchsia-400',
  emerald: 'text-emerald-600 dark:text-emerald-400',
  orange: 'text-orange-600 dark:text-orange-400',
  indigo: 'text-indigo-600 dark:text-indigo-400',
  lime: 'text-lime-600 dark:text-lime-400',
  blue: 'text-blue-600 dark:text-blue-400',
  yellow: 'text-yellow-600 dark:text-yellow-400',
  teal: 'text-teal-600 dark:text-teal-400',
  red: 'text-red-600 dark:text-red-400',
  pink: 'text-pink-600 dark:text-pink-400',
  zinc: 'text-zinc-500 dark:text-zinc-400',
}

/** A tile in the section's hue: a soft fill and border, for the phone's "All sections" sheet. */
export const RAIL_TILES: Record<RailHue, string> = {
  sky: 'border-sky-500/40 bg-sky-500/10',
  rose: 'border-rose-500/40 bg-rose-500/10',
  violet: 'border-violet-500/40 bg-violet-500/10',
  cyan: 'border-cyan-500/40 bg-cyan-500/10',
  amber: 'border-amber-500/40 bg-amber-500/10',
  fuchsia: 'border-fuchsia-500/40 bg-fuchsia-500/10',
  emerald: 'border-emerald-500/40 bg-emerald-500/10',
  orange: 'border-orange-500/40 bg-orange-500/10',
  indigo: 'border-indigo-500/40 bg-indigo-500/10',
  lime: 'border-lime-500/40 bg-lime-500/10',
  blue: 'border-blue-500/40 bg-blue-500/10',
  yellow: 'border-yellow-500/40 bg-yellow-500/10',
  teal: 'border-teal-500/40 bg-teal-500/10',
  red: 'border-red-500/40 bg-red-500/10',
  pink: 'border-pink-500/40 bg-pink-500/10',
  zinc: 'border-zinc-500/40 bg-zinc-500/10',
}
