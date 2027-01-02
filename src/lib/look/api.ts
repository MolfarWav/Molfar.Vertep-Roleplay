// The look helper's one call to a model (plugins/look POST /look/propose) and which model that is. What is sent is built
// here and nowhere else: the request in words and the list of what can be changed, with its current values.
import { ApiError, j } from '@/lib/engine'
import type { HelperAnswer } from '@/lib/molfar/helper-run'
import { LK_REQUEST_MAX, LK_TASK } from './pack.js'
import type { LookCaps, LookReply } from './ops'

export const lookBody = (request: string, caps: LookCaps) => ({ task: LK_TASK, request: request.trim().slice(0, LK_REQUEST_MAX), caps })

export async function proposeLook(request: string, caps: LookCaps, signal: AbortSignal): Promise<HelperAnswer<LookReply>> {
  try {
    const r = await j<{ ok?: boolean; reply?: LookReply; model?: string; code?: string; error?: string }>('/look/propose', { method: 'POST', body: JSON.stringify(lookBody(request, caps)), signal })
    if (r?.ok && r.reply) return { ok: true, value: r.reply, model: r.model ?? '' }
    const code = r?.code === 'no-model' || r?.code === 'format' ? r.code : 'model'
    return { ok: false, code, ...(r?.error ? { detail: r.error } : {}) }
  } catch (e) {
    return { ok: false, code: 'network', detail: e instanceof ApiError || e instanceof Error ? e.message : String(e) }
  }
}

/** The ref of the model that would answer, '' = none is chosen (the first one offered answers, as in a chat); null = could not ask. */
export async function fetchLookModel(): Promise<string | null> {
  try { return (await j<{ model?: string }>('/look/model')).model ?? '' } catch { return null }
}
