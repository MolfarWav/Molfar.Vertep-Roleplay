import { resolveLanguage } from './i18n.js'

/** The language replies are translated into: the chosen one, else the language of the interface. 'Spanish' without
 *  `targetChosen` is the old seeded default, not a choice. */
export function translationTarget(settings: { language?: unknown; translation?: { targetLanguage?: string; targetChosen?: boolean } }): string {
  const v = settings.translation?.targetLanguage
  if (v && (settings.translation?.targetChosen || v !== 'Spanish')) return v
  return resolveLanguage(settings.language) === 'uk' ? 'Ukrainian' : 'English'
}
