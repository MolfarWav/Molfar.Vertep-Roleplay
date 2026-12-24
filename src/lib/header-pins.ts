/** Header buttons that were a second door to a place, by the key of the one that stays: a pin saved under one still works. */
const MERGED: Record<string, string> = { 'edit:fired': 'lore', 'edit:library': 'record', 'edit:world': 'world' }

export function migratePins(raw: unknown[], limit: number): string[] {
  const keys = raw.filter((s): s is string => typeof s === 'string').map((s) => MERGED[s] ?? s)
  return [...new Set(keys)].slice(0, limit)
}
