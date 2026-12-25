import { t, type Lang, type MsgKey } from '@/lib/i18n'

/**
 * The prompt board shows the label every part carries. Plugins write those labels in English (the label is also an
 * identifier in places, so the plugins stay as they are); this maps the known ones to the dictionary at display time.
 * A label this table does not know comes back unchanged: a new plugin label shows in English until it is added here
 * (test/rp-prompt-part-label.test.ts fails for it).
 */

/** Labels shown whole, as the plugins write them. */
export const PART_LABELS: Record<string, MsgKey> = {
  'Agents · character growth': 'ppl.growth',
  'Agents · character growth (reminder)': 'ppl.growthRemind',
  'Direction · lock': 'ppl.dirLock',
  'Direction · return': 'ppl.dirReturn',
  'Direction · beat': 'ppl.dirBeat',
  'Direction · rule': 'ppl.dirRule',
  'Remote contact · what reached them': 'ppl.remote',
  'Litopys · backstory': 'ppl.litBackstory',
  'Litopys · persona memory': 'ppl.litPersona',
  'Litopys · world memory': 'ppl.litWorld',
  'Litopys · character habits': 'ppl.litHabits',
  'Litopys · recollections': 'ppl.litRecall',
  'Litopys · earlier, word for word': 'ppl.litVerbatim',
  'Litopys · earlier in this chat, word for word': 'ppl.litOwnPassage',
  'Litopys · who knows what': 'ppl.litKnows',
  'Litopys · latest recollection': 'ppl.litLatest',
  'Litopys · hidden plan': 'ppl.litPlan',
  'Litopys · full record, story so far': 'ppl.litFullStory',
  'Litopys · full record, facts': 'ppl.litFullFacts',
  'Litopys · story so far': 'ppl.litStory',
  'Litopys · facts and earlier chapters': 'ppl.litFacts',
  'Relationship dashboard': 'ppl.dash',
  'Dashboard · journal': 'ppl.dashJournal',
  'Dashboard · said': 'ppl.dashSaid',
  'Dashboard · own plans': 'ppl.dashPlans',
  'Dashboard · agreements': 'ppl.dashAgree',
  'Meanwhile · news': 'ppl.mwNews',
  'Dashboard · fast sensor': 'ppl.dashFast',
  'Dashboard · note': 'ppl.dashNote',
  'Dashboard · reminder': 'ppl.dashReminder',
  Cast: 'ppl.cast',
  'World · here': 'ppl.worldHere',
  'World · wishes': 'ppl.worldWishes',
  'World · story': 'ppl.worldStory',
  'World DM': 'ppl.worldDm',
  Dice: 'ppl.dice',
  Pace: 'ppl.pace',
  Life: 'ppl.life',
  'Group scene': 'ppl.groupScene',
  'Group nudge': 'ppl.groupNudge',
  'New chat marker': 'ppl.newChat',
  'Persona · who knows it': 'ppl.personaKnows',
  'Stage directions': 'ppl.stageDirections',
  'Hint for this reply': 'ppl.hint',
  'Assistant prefill': 'ppl.prefill',
  "Author's note": 'ppl.authorNote',
  'Depth prompt': 'ce.depthPrompt',
}

/** A fixed start and a name after it ("Agent: " + the agent's label): the start is translated, the tail stays. */
export const PART_PREFIXES: [string, MsgKey][] = [
  ['Agent: ', 'ppl.agentPrefix'],
  ['Persona · ', 'ppl.personaPrefix'],
]

/** A card name and a fixed end ("Aria · description"): the end is translated, the name stays. */
export const PART_SUFFIXES: [string, MsgKey][] = [
  [' · not in this scene', 'ppl.sfxAway'],
  [' · description', 'ppl.sfxDescription'],
  [' · personality', 'ppl.sfxPersonality'],
  [' · scenario', 'ppl.sfxScenario'],
  [' · depth prompt', 'ppl.sfxDepth'],
  [' · post-history instructions', 'ppl.sfxPostHistory'],
  [' · example chat', 'ppl.sfxExample'],
  [' · system prompt', 'ppl.sfxSystem'],
]

/** "Presence · 3 messages left out": the count is in the label. */
const PRESENCE = /^Presence · (\d+) messages? left out$/

/** The label of a prompt part in the interface language (`lang` is for tests; the app uses the current one). */
export function partLabel(label: string, lang?: Lang): string {
  const known = PART_LABELS[label]
  if (known) return t(known, lang)
  const presence = PRESENCE.exec(label)
  if (presence) return t('ppl.presence', lang, { n: Number(presence[1]) })
  for (const [prefix, key] of PART_PREFIXES) {
    if (label.startsWith(prefix)) return t(key, lang) + label.slice(prefix.length)
  }
  for (const [suffix, key] of PART_SUFFIXES) {
    if (label.endsWith(suffix)) return label.slice(0, -suffix.length) + t(key, lang)
  }
  return label
}
