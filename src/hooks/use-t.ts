import { useCallback } from 'react'
import { useApp } from '@/lib/store'
import { relativeTime, resolveLanguage, setLanguage, t, type Lang, type MsgKey, type Vars } from '@/lib/i18n'

/** `t` bound to the language setting: the component re-renders when it changes. It also sets the module's
 *  current language, so a plain `t(key)` (a toast, `partLabel`) follows the app's setting, not the browser's.
 *  The function is the same one until the language changes, so it is safe as an effect or memo dependency. */
export function useT(): (key: MsgKey, vars?: Vars) => string {
  const setting = useApp((s) => s.settings.language)
  const lang: Lang = setLanguage(setting)
  return useCallback((key: MsgKey, vars?: Vars) => t(key, lang, vars), [lang])
}

/** Relative time ("2h ago" / "2 год тому") in the setting's language. */
export function useRelativeTime(): (ts: number) => string {
  const setting = useApp((s) => s.settings.language)
  const lang: Lang = resolveLanguage(setting)
  return useCallback((ts: number) => relativeTime(ts, lang), [lang])
}
