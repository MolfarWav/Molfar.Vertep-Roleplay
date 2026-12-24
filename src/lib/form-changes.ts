// What a settings form changed, one setting at a time, for the save bar's list (the Dashboard's settings). Settings may
// be grouped one level deep: "injection.maxTokens". Pure.

type Rec = Record<string, unknown>
const isObj = (v: unknown): v is Rec => !!v && typeof v === 'object' && !Array.isArray(v)
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

export interface FormChange { path: string; before: unknown; after: unknown }

export function formChanges(base: object, form: object): FormChange[] {
  const [b, f] = [base as Rec, form as Rec]
  return Object.keys(f).flatMap((k): FormChange[] => {
    const [was, now] = [b[k], f[k]]
    if (same(was, now)) return []
    if (!isObj(was) || !isObj(now)) return [{ path: k, before: was, after: now }]
    return [...new Set([...Object.keys(was), ...Object.keys(now)])].filter((x) => !same(was[x], now[x])).map((x) => ({ path: `${k}.${x}`, before: was[x], after: now[x] }))
  })
}

/** The form with one setting back to what `base` has. */
export function putBack<T extends object>(base: T, form: T, path: string): T {
  const dot = path.indexOf('.')
  const [b, f] = [base as Rec, form as Rec]
  if (dot < 0) return { ...f, [path]: b[path] } as T
  const [k, x] = [path.slice(0, dot), path.slice(dot + 1)]
  return { ...f, [k]: { ...(f[k] as Rec), [x]: (b[k] as Rec | undefined)?.[x] } } as T
}
