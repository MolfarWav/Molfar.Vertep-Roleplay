import { AGENT_CARDS } from '@/canvas-kit/boards/agent'
import type { MsgKey, Vars } from '@/lib/i18n'

type T = (key: MsgKey, vars?: Vars) => string

/** A card kind's name in the interface language (Molfar.Vertep#759); an unknown kind shows its id. */
export const cardLabel = (t: T, type: string): string => (AGENT_CARDS[type] ? t(`fg.label.${type}` as MsgKey) : type)

/** A card's title on the board: a title the user typed stays as typed; the kind's own English name, which a new
 *  card is given, follows the interface language. */
export const cardTitle = (t: T, n: { type: string; title: string }): string =>
  n.title === AGENT_CARDS[n.type]?.label ? cardLabel(t, n.type) : n.title
