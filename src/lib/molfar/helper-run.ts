// One question to a model from a helper window (#630, made for #624 to reuse): one call at a time, a time limit, a way
// to stop it, and no late surprises. An answer that comes after Stop, after the window closed, after a newer question
// or about something that is no longer on the screen changes nothing.
import { useEffect, useRef, useState } from 'react'

export type HelperFail = 'no-model' | 'model' | 'format' | 'timeout' | 'network'
export type HelperAnswer<T> = { ok: true; value: T; model: string } | { ok: false; code: HelperFail; detail?: string }
export type HelperCall<T> = (signal: AbortSignal) => Promise<HelperAnswer<T>>

export const HELPER_TIMEOUT_MS = 120_000

/** The running side, without React: `ask` resolves to the answer, or null when it no longer matters. */
export function createHelperRun(timeoutMs = HELPER_TIMEOUT_MS) {
  let run: AbortController | null = null
  const stop = () => { run?.abort(); run = null }
  const ask = async <T>(call: HelperCall<T>): Promise<HelperAnswer<T> | null> => {
    stop()
    const mine = new AbortController()
    run = mine
    let timer: ReturnType<typeof setTimeout> | undefined
    const late = new Promise<HelperAnswer<T>>((resolve) => { timer = setTimeout(() => resolve({ ok: false, code: 'timeout' }), timeoutMs) })
    try {
      const answer = await Promise.race([
        call(mine.signal).catch((e: unknown): HelperAnswer<T> => ({ ok: false, code: 'network', detail: e instanceof Error ? e.message : String(e) })),
        late,
      ])
      if (run !== mine) return null
      if (!answer.ok && answer.code === 'timeout') mine.abort()
      return answer
    } finally {
      clearTimeout(timer)
      if (run === mine) run = null
    }
  }
  return { ask, stop }
}

/** The same for a component: `busy` while it waits; leaving the component stops the call. */
export function useHelperRun() {
  const [busy, setBusy] = useState(false)
  const run = useRef<ReturnType<typeof createHelperRun> | null>(null)
  run.current ??= createHelperRun()
  const turn = useRef(0)
  useEffect(() => () => run.current?.stop(), [])
  const stop = () => { turn.current++; run.current!.stop(); setBusy(false) }
  const ask = async <T>(call: HelperCall<T>) => {
    const mine = ++turn.current
    setBusy(true)
    const answer = await run.current!.ask(call)
    if (mine === turn.current) setBusy(false)
    return answer
  }
  return { busy, ask, stop }
}
