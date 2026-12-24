import { resolveLanguage } from './i18n.js'

/** The language replies are translated into: the stored one, else the language of the interface. */
export function translationTarget(settings: { language?: unknown; translation?: { targetLanguage?: string } }): string {
  return settings.translation?.targetLanguage || (resolveLanguage(settings.language) === 'uk' ? 'Ukrainian' : 'English')
}
