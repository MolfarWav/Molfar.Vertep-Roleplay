
import { useState } from 'react'
import { Translate, CircleNotch } from '@phosphor-icons/react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useApp } from '@/lib/store'
import { translationTarget } from '@/lib/translation-target'
import { j } from '@/lib/engine'
import type { AppSettings } from '@/lib/types'
// the engine plugin's language-code table: a name without a code 400s on the http providers
import { TRANSLATE_LANGUAGES as LANGUAGES } from '@/lib/card-translate'
import { useT } from '@/hooks/use-t'
import type { MsgKey } from '@/lib/i18n'
import { languageName } from '@/lib/i18n'

const PROVIDERS: { id: AppSettings['translation']['provider']; labelKey: MsgKey; note: MsgKey }[] = [
  { id: 'llm', labelKey: 'u.translationTab.providerLlm' as const, note: 'u.translationTab.noteLlm' },
  { id: 'google', labelKey: 'u.translationTab.providerGoogle' as const, note: 'u.translationTab.noteGoogle' },
  { id: 'lingva', labelKey: 'u.translationTab.providerLingva' as const, note: 'u.translationTab.noteLingva' },
  { id: 'deepl', labelKey: 'u.translationTab.providerDeepl' as const, note: 'u.translationTab.noteDeepl' },
]
const AUTO_LABELS: Record<AppSettings['translation']['autoMode'], MsgKey> = {
  none: 'u.translationTab.autoNone' as const,
  responses: 'u.translationTab.autoResponses' as const,
  inputs: 'u.translationTab.autoInputs' as const,
  both: 'u.translationTab.autoBoth' as const,
}


export function TranslationTab() {
  const t = useT()
  const translation = useApp((s) => s.settings.translation)
  const target = useApp((s) => translationTarget(s.settings))
  const updateSettings = useApp((s) => s.updateSettings)
  const up = (patch: Partial<typeof translation>) => updateSettings({ translation: { ...translation, ...patch } })
  const [testing, setTesting] = useState(false)
  const [testOut, setTestOut] = useState('')
  const [chatBusy, setChatBusy] = useState(false)

  const runTest = async () => {
    setTesting(true)
    setTestOut('')
    try {
      const r = await j<{ text: string }>('/translate', {
        method: 'POST',
        body: JSON.stringify({
          text: 'The rain kept falling, soft as a whisper.',
          target,
          provider: translation.provider,
          deeplKey: translation.deeplKey,
        }),
      })
      setTestOut(r.text)
    } catch (e) {
      toast.error(t('u.translationTab.translationFailed'), { description: (e as Error).message })
    } finally {
      setTesting(false)
    }
  }

  // whole-chat pass over the active chat, exactly like the per-message action
  // (same route, same provider) — sequential so one provider isn't hammered
  const translateChat = async () => {
    const s = useApp.getState()
    // every message of the chat: one held by its newest messages loads the rest first (lib/chat-page.ts)
    if (s.activeChatId) await s.ensureChatMessages(s.activeChatId, { whole: true })
    const chat = useApp.getState().chats.find((c) => c.id === s.activeChatId)
    if (!chat) { toast.error(t('u.translationTab.openChatFirst')); return }
    const todo = chat.messages.filter((m) => !m.hidden && !m.translation && (m.swipes[m.activeSwipe]?.content ?? '').trim())
    if (!todo.length) { toast.info(t('u.translationTab.nothingToTranslate'), { description: t('u.translationTab.everyMessageTranslated') }); return }
    setChatBusy(true)
    const tid = toast.loading(t('u.translationTab.translating', { n: todo.length }))
    let done = 0
    let failed = 0
    try {
      for (const m of todo) {
        try {
          const r = await j<{ text: string }>('/translate', {
            method: 'POST',
            body: JSON.stringify({
              text: m.swipes[m.activeSwipe]?.content ?? '',
              target,
              provider: translation.provider,
              deeplKey: translation.deeplKey,
            }),
          })
          useApp.getState().setMessageTranslation(chat.id, m.id, r.text)
          done++
        } catch { failed++ }
      }
    } finally {
      setChatBusy(false)
      toast.dismiss(tid)
      if (failed) toast.warning(t('u.translationTab.translatedFailed', { done, failed }))
      else toast.success(t('u.translationTab.translatedMessages', { n: done }))
    }
  }

  const clearChat = async () => {
    const s = useApp.getState()
    // every message of the chat: one held by its newest messages loads the rest first (lib/chat-page.ts)
    if (s.activeChatId) await s.ensureChatMessages(s.activeChatId, { whole: true })
    const chat = useApp.getState().chats.find((c) => c.id === s.activeChatId)
    if (!chat) { toast.error(t('u.translationTab.openChatFirst')); return }
    const todo = chat.messages.filter((m) => m.translation)
    if (!todo.length) { toast.info(t('u.translationTab.noTranslationsToClear')); return }
    for (const m of todo) useApp.getState().setMessageTranslation(chat.id, m.id, null)
    toast.success(t('u.translationTab.cleared', { n: todo.length }))
  }

  const active = PROVIDERS.find((p) => p.id === translation.provider)

  return (
    <div className="flex max-w-lg flex-col gap-4">
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Translate className="size-4 shrink-0" aria-hidden="true" />
        {t('u.translationTab.inlineHint')}
      </p>
      <FieldGroup>
        <Field>
          <FieldLabel>{t('u.translationTab.provider')}</FieldLabel>
          <Select value={translation.provider || 'llm'} onValueChange={(v) => v && up({ provider: v as AppSettings['translation']['provider'] })}>
            <SelectTrigger>
              <SelectValue>{(v) => { const p = PROVIDERS.find((x) => x.id === v); return p ? t(p.labelKey) : String(v) }}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {PROVIDERS.map((p) => <SelectItem key={p.id} value={p.id}>{t(p.labelKey)}</SelectItem>)}
              </SelectGroup>
            </SelectContent>
          </Select>
          {active && <p className="text-caption leading-relaxed text-muted-foreground">{t(active.note)}</p>}
        </Field>
        {translation.provider === 'deepl' && (
          <Field>
            <FieldLabel>{t('u.translationTab.deeplApiKey')}</FieldLabel>
            <Input
              type="password"
              value={translation.deeplKey ?? ''}
              onChange={(e) => up({ deeplKey: e.target.value })}
              placeholder={t('u.translationTab.deeplKeyPlaceholder')}
              className="font-mono text-xs"
              aria-label={t('u.translationTab.deeplApiKey')}
            />
          </Field>
        )}
        <Field>
          <FieldLabel>{t('u.translationTab.targetLanguage')}</FieldLabel>
          <Select value={target} onValueChange={(v) => v && up({ targetLanguage: v })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {LANGUAGES.map((l) => <SelectItem key={l} value={l}>{languageName(l)}</SelectItem>)}
              </SelectGroup>
            </SelectContent>
          </Select>
          <p className="text-caption leading-relaxed text-muted-foreground">{t('u.translationTab.targetLanguageHint')}</p>
        </Field>
        <Field>
          <FieldLabel>{t('u.translationTab.modelLanguage')}</FieldLabel>
          <Select value={translation.internalLanguage || 'English'} onValueChange={(v) => v && up({ internalLanguage: v })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {LANGUAGES.map((l) => <SelectItem key={l} value={l}>{languageName(l)}</SelectItem>)}
              </SelectGroup>
            </SelectContent>
          </Select>
          <p className="text-caption leading-relaxed text-muted-foreground">{t('u.translationTab.modelLanguageHint')}</p>
        </Field>
        <Field>
          <FieldLabel>{t('u.translationTab.autoTranslate')}</FieldLabel>
          <Select value={translation.autoMode} onValueChange={(v) => v && up({ autoMode: v as typeof translation.autoMode })}>
            <SelectTrigger>
              <SelectValue>{(v) => { const k = AUTO_LABELS[v as typeof translation.autoMode]; return k ? t(k) : String(v) }}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="none">{t('u.translationTab.autoNone')}</SelectItem>
                <SelectItem value="responses">{t('u.translationTab.autoResponses')}</SelectItem>
                <SelectItem value="inputs">{t('u.translationTab.autoInputs')}</SelectItem>
                <SelectItem value="both">{t('u.translationTab.autoBoth')}</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </Field>

        <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-sm font-medium">{t('u.translationTab.test')}</p>
              <p className="text-xs text-muted-foreground">{t('u.translationTab.testHint')}</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => void runTest()} disabled={testing}>
              {testing ? <CircleNotch className="size-3.5 animate-spin" /> : <Translate className="size-3.5" />}
              {t('u.translationTab.translate')}
            </Button>
          </div>
          {testOut && <p className="rounded-md bg-muted/50 p-2 text-sm">{testOut}</p>}
        </div>

        <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-sm font-medium">{t('u.translationTab.activeChat')}</p>
              <p className="text-xs text-muted-foreground">{t('u.translationTab.activeChatHint')}</p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => void translateChat()} disabled={chatBusy}>
                {chatBusy ? <CircleNotch className="size-3.5 animate-spin" /> : <Translate className="size-3.5" />}
                {t('u.translationTab.translateChat')}
              </Button>
              <Button variant="outline" size="sm" onClick={() => void clearChat()} disabled={chatBusy}>
                {t('u.translationTab.clear')}
              </Button>
            </div>
          </div>
        </div>
      </FieldGroup>
    </div>
  )
}
