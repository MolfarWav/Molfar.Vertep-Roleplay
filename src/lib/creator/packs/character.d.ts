export type CrArc = 'warming' | 'erosion' | 'escalation' | 'steadfast' | 'revelation' | 'duty' | 'comedy' | 'rules'
export type CrAgeBand = 'child' | 'teen' | 'young adult' | 'adult' | 'middle-aged' | 'old' | 'ageless'
export type CrDepth = 'quick' | 'full' | 'deep'
export interface CrConcept {
  angle: string
  arc: CrArc | ''
  name: string
  pronouns?: string
  /** a number, or words; left out when ageless */
  age?: string
  ageBand: CrAgeBand | ''
  summary: string
  traits: string[]
  pressure: string
  contradiction: string
  hook: string
  look?: string
}
export interface CrQuestion { q: string; options: string[] }
export type CrClass = 'romantic' | 'ally' | 'neutral' | 'hostile'
/** How it starts between the character and {{user}}. */
export interface CrBond { who: string; /** 0-100, null = not said */ knows: number | null; class: CrClass | ''; closer: string; away: string }
/** Somebody in the character's life; `back` is who the character is to them. */
export interface CrPerson { name: string; relation: string; notes: string; back: string }
export type CrPart = 'who' | 'summary' | 'bond' | 'people' | 'first' | 'opening'
export interface CrExpansion {
  name: string
  tags: string[]
  profile: Record<string, unknown>
  /** the character in free prose; '' = none was asked for */
  summary?: string
  bond?: CrBond
  people?: CrPerson[]
  notes: { personality: string; description: string }
  scenario: string
  first_mes: string
  lore: { needed: boolean; reason: string }
}
export type CrLoreKind = 'person' | 'place' | 'faction' | 'thing' | 'lore'
export interface CrLoreEntry {
  kind: CrLoreKind
  title: string
  keys: string[]
  content: string
  constant: boolean
  secret?: { knownBy: string[]; cover: string; reveal: string[] }
}
export const CR_PACK_ID: 'character@1'
export const CR_ARCS: readonly CrArc[]
export const CR_AGE_BANDS: readonly CrAgeBand[]
export const CR_DEPTHS: readonly CrDepth[]
export const CR_IDEA_MAX: number
export const CR_NOTES_MAX: number
export const CR_WISH_MAX: number
export const CR_PINS_MAX: number
export const CR_PIN_MAX: number
export const CR_AVOID_MAX: number
export const CR_LORE_KINDS: readonly CrLoreKind[]
export const CR_LORE_MAX: number
export const CR_CLASSES: readonly CrClass[]
export const CR_PARTS: readonly CrPart[]
export const CR_PART_PLAIN: readonly CrPart[]
export const CR_LOOK_SYSTEM: string
export function crLookMessage(input: unknown): string
export function crCleanLook(reply: unknown): { text: string; error?: undefined } | { error: string }
export function crCleanPeople(v: unknown): CrPerson[]
export function crCleanBond(v: unknown, minor?: boolean): CrBond
export function crPartSystem(part: unknown, fieldLines: string[]): string
export function crPartMessage(input: unknown): string
export function crCleanPart(part: unknown, reply: unknown, cleanProfile: (raw: unknown) => Record<string, unknown>, opts?: { minor?: boolean; adult?: boolean }): { profile?: Record<string, unknown>; summary?: string; bond?: CrBond; people?: CrPerson[]; text?: string; error?: undefined } | { error: string }
export function crIsMinor(ageBand: unknown, ageText: unknown): boolean
export function crCleanPins(v: unknown): string[]
export const CR_CONCEPTS_SYSTEM: string
export function crConceptsMessage(input: unknown): string
export function crCleanConcepts(parsed: unknown, want?: number): { concepts: CrConcept[]; questions: CrQuestion[]; error?: undefined } | { error: string }
export function crExpandSystem(fieldLines: string[], depth: unknown): string
export function crExpandMessage(input: unknown): string
export function crCleanExpansion(parsed: unknown, cleanProfile: (raw: unknown) => Record<string, unknown>, concept?: unknown, adult?: boolean): CrExpansion | { error: string }
export function crCardText(card: unknown): string
export type CrSceneKind = 'calm' | 'pressure' | 'offguard' | 'other'
export interface CrScene { kind: CrSceneKind; who?: string; unknown?: boolean; cut?: boolean; text: string }
export const CR_SCENES: readonly CrSceneKind[]
export const CR_DIALOGUE_SYSTEM: string
export function crVoiceCard(card: unknown, max: number): { text: string; used: number; total: number }
export function crDialogueMessage(input: unknown): string
export function crCleanScenes(reply: unknown, asked?: readonly string[] | null, card?: unknown, cast?: string[]): { scenes: CrScene[]; error?: undefined } | { error: string }
export function crJoinScenes(scenes: readonly { text: string }[]): string
export function crCleanDialogue(reply: unknown, card?: unknown): { mes_example: string } | { error: string }
export const CR_LORE_SYSTEM: string
export function crLoreMessage(input: unknown): string
export function crCleanLore(parsed: unknown): { name: string; entries: CrLoreEntry[] } | { error: string }
