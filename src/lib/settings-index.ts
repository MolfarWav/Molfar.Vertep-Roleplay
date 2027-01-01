// What Roleplay settings holds: the sections, their switches and sliders, and the table the search reads.
// No React here, so a test can check the table (test/rp-settings.test.ts).
import { t, type Lang, type MsgKey } from './i18n.js'
import type { AppSettings } from './types.js'

export type Option = [value: string, label: string, key?: MsgKey]

export type ControlDef =
  | { kind: 'switch'; key: keyof AppSettings; labelKey: MsgKey; hintKey?: MsgKey; defaultOn?: boolean }
  | { kind: 'slider'; key: keyof AppSettings; labelKey: MsgKey; min: number; max: number; step: number; unit?: string }
  | { kind: 'select'; key: keyof AppSettings; labelKey: MsgKey; hintKey?: MsgKey; fallback?: string; options: Option[] }

export interface SectionDef {
  id: string
  labelKey: MsgKey
  controls: ControlDef[]
  /** sub-blocks (heading + border each); a control in no group is not shown, so list them all. `folded`: closed until opened */
  groups?: { labelKey: MsgKey; keys: (keyof AppSettings)[]; folded?: boolean }[]
}

const VIEW_OPTIONS: Option[] = [['portrait', 'Portrait', 'sprites.view.portrait'], ['bust', 'Waist up', 'sprites.view.bust'], ['full', 'Full body', 'sprites.view.full']]

export const CONTROL_SECTIONS: SectionDef[] = [
  {
    id: 'appearance',
    labelKey: 'stg.sec.appearance',
    groups: [
      { labelKey: 'stg.group.theme', keys: ['language'] },
      { labelKey: 'stg.group.text', keys: ['proseFont', 'fontScale', 'lineSpacing', 'paragraphSpacing', 'quoteStyle'] },
      { labelKey: 'stg.group.layout', keys: ['chatWidth', 'uiScale', 'avatarScale', 'messageSpacing', 'hideAvatars', 'dayDividers', 'reducedMotion'] },
    ],
    controls: [
      // no light/dark pick here: the theme cards (settings/look-page.tsx) are the single source of truth
      { kind: 'select', key: 'language', labelKey: 'stg.language', options: [['en', 'English'], ['uk', 'Українська']] },
      // the fonts are filled in by the view (PROSE_FONTS)
      { kind: 'select', key: 'proseFont', labelKey: 'stg.proseFont', options: [] },
      { kind: 'select', key: 'chatWidth', labelKey: 'stg.chatWidth', options: [['full', 'Full', 'stg.width.full'], ['comfortable', 'Comfortable', 'stg.width.comfortable'], ['compact', 'Compact', 'stg.width.compact']] },
      { kind: 'slider', key: 'fontScale', labelKey: 'stg.fontScale', min: 70, max: 150, step: 5, unit: '%' },
      { kind: 'slider', key: 'lineSpacing', labelKey: 'stg.lineSpacing', min: 110, max: 220, step: 2, unit: '%' },
      { kind: 'slider', key: 'paragraphSpacing', labelKey: 'stg.paragraphSpacing', min: 0, max: 32, step: 1, unit: 'px' },
      { kind: 'slider', key: 'uiScale', labelKey: 'stg.uiScale', min: 70, max: 140, step: 5, unit: '%' },
      { kind: 'slider', key: 'avatarScale', labelKey: 'stg.avatarScale', min: 50, max: 200, step: 10, unit: '%' },
      { kind: 'select', key: 'messageSpacing', labelKey: 'stg.messageSpacing', options: [['compact', 'Compact', 'stg.space.compact'], ['cozy', 'Cozy', 'stg.space.cozy'], ['roomy', 'Roomy', 'stg.space.roomy']] },
      { kind: 'select', key: 'quoteStyle', labelKey: 'stg.quoteStyle', options: [['default', 'Default', 'stg.quote.default'], ['bold', 'Bold', 'stg.quote.bold'], ['glow', 'Glow', 'stg.quote.glow'], ['underline', 'Underline', 'stg.quote.underline']] },
      { kind: 'switch', key: 'hideAvatars', labelKey: 'stg.hideAvatars' },
      { kind: 'switch', key: 'reducedMotion', labelKey: 'stg.reducedMotion' },
      { kind: 'switch', key: 'dayDividers', labelKey: 'stg.dayDividers' },
    ],
  },
  {
    id: 'chat',
    labelKey: 'stg.sec.chat',
    groups: [
      { labelKey: 'stg.group.write', keys: ['sendOnEnter', 'upArrowEditLast', 'spellCheck', 'autoCorrect'] },
      { labelKey: 'stg.group.under', keys: ['showTimestamps', 'showCost', 'showTokens', 'showCache', 'showModelIcons', 'showGenTimer', 'showEdited', 'showChanges', 'expandMessageActions', 'swipeCountAllMessages'] },
      { labelKey: 'stg.group.pictures', keys: ['showExpressionSprites', 'spriteAvatarView', 'spriteWindowView', 'showPlaceMap'] },
      { labelKey: 'stg.group.more', folded: true, keys: ['autoScroll', 'confirmDeletions', 'askPresetOnNewChat', 'italicNarration', 'nicknameMacroOnly', 'showMessageIds', 'messagesToLoad'] },
    ],
    controls: [
      { kind: 'switch', key: "sendOnEnter", labelKey: 'stg.sendOnEnter' },
      { kind: 'switch', key: "upArrowEditLast", labelKey: 'stg.upArrow' },
      { kind: 'switch', key: "spellCheck", labelKey: 'composer.spellcheck', hintKey: 'composer.spellcheckHint' },
      { kind: 'switch', key: "autoCorrect", labelKey: 'composer.autocorrect', hintKey: 'composer.autocorrectHint' },
      { kind: 'switch', key: "showTimestamps", labelKey: 'stg.showTimestamps' },
      { kind: 'switch', key: "showCost", labelKey: 'stg.showCost' },
      { kind: 'switch', key: "showTokens", labelKey: 'stg.showTokens' },
      { kind: 'switch', key: "showCache", labelKey: 'stg.showCache' },
      { kind: 'switch', key: "showModelIcons", labelKey: 'stg.showModelIcons' },
      { kind: 'switch', key: "showGenTimer", labelKey: 'stg.showGenTimer' },
      { kind: 'switch', key: "showEdited", labelKey: 'stg.showEdited' },
      { kind: 'switch', key: "showChanges", labelKey: 'dash.since.setting', hintKey: 'dash.since.settingHint', defaultOn: true },
      { kind: 'switch', key: "expandMessageActions", labelKey: 'stg.expandActions' },
      { kind: 'switch', key: "swipeCountAllMessages", labelKey: 'stg.swipeAll', hintKey: 'stg.swipeAllHint' },
      { kind: 'switch', key: "showExpressionSprites", labelKey: 'stg.sprites' },
      { kind: 'select', key: 'spriteAvatarView', labelKey: 'sprites.place.settingAvatar', hintKey: 'sprites.place.settingHint', fallback: 'portrait', options: VIEW_OPTIONS },
      { kind: 'select', key: 'spriteWindowView', labelKey: 'sprites.place.settingWindow', fallback: 'bust', options: VIEW_OPTIONS },
      { kind: 'switch', key: "showPlaceMap", labelKey: 'stg.placeMap' },
      { kind: 'switch', key: "autoScroll", labelKey: 'stg.autoScroll' },
      { kind: 'switch', key: "confirmDeletions", labelKey: 'stg.confirmDeletions' },
      { kind: 'switch', key: "askPresetOnNewChat", labelKey: 'pc.settings.ask', defaultOn: true },
      { kind: 'switch', key: "italicNarration", labelKey: 'stg.italicNarration' },
      { kind: 'switch', key: "nicknameMacroOnly", labelKey: 'settings.nicknameMacroOnly', hintKey: 'settings.nicknameMacroOnlyHint' },
      { kind: 'switch', key: "showMessageIds", labelKey: 'stg.showMessageIds' },
      { kind: 'slider', key: 'messagesToLoad', labelKey: 'stg.messagesToLoad', min: 10, max: 200, step: 10 },
    ],
  },
  {
    id: 'streaming',
    labelKey: 'stg.sec.streaming',
    groups: [
      { labelKey: 'stg.group.replies', keys: ['replyDisplay', 'reasoningAutoExpand'] },
      { labelKey: 'stg.group.more', folded: true, keys: ['streamingFps'] },
    ],
    controls: [
      { kind: 'select', key: 'replyDisplay', labelKey: 'stg.replyDisplay', options: [['live', 'As the model writes them', 'stg.reply.live'], ['whole', 'When they are finished', 'stg.reply.whole']] },
      { kind: 'switch', key: "reasoningAutoExpand", labelKey: 'stg.thinking' },
      { kind: 'slider', key: 'streamingFps', labelKey: 'stg.streamingFps', min: 10, max: 120, step: 5 },
    ],
  },
]

/** Every section of the list, in order. */
export const SETTINGS_SECTIONS: { id: string; labelKey: MsgKey }[] = [
  ...CONTROL_SECTIONS.map((s) => ({ id: s.id, labelKey: s.labelKey })),
  { id: 'studio-import', labelKey: 'stg.sec.import' },
  { id: 'data', labelKey: 'stg.sec.data' },
  { id: 'guide', labelKey: 'guide.settings.title' },
]

/** Sections that are now parts of Appearance: an old link or a remembered place opens it at that part. */
const MOVED: Record<string, string> = { themes: 'theme', prose: 'quote-color', 'custom-css': 'css-editor' }
/** Rows inside the folded "More" of Appearance. */
export const LOOK_EXTRA: ReadonlySet<string> = new Set(['quote-color', 'italics-color', 'css-editor'])
export const settingsPlace = (id: string, row = ''): { section: string; row: string } =>
  (id in MOVED ? { section: 'appearance', row: row || MOVED[id]! } : { section: id, row })

export interface SearchItem {
  /** the section a hit opens */
  section: string
  /** the `data-set` of the row to mark; '' = the section itself */
  row: string
  labelKey: MsgKey
  hintKey?: MsgKey
  /** more words, English and Ukrainian */
  words: string
  /** the setting lives outside Settings: a hit goes to this view */
  view?: 'extensions' | 'models'
  /** with view 'extensions': the Tools tab the hit lands on */
  tab?: 'tts' | 'translation'
}

const WORDS: Record<string, string> = {
  appearance: 'look design font вигляд оформлення шрифт розмір size',
  chat: 'behaviour behavior повідомлення чат messages',
  streaming: 'reply відповідь потік показ thinking',
  'studio-import': 'import load файл завантажити імпорт sillytavern',
  data: 'backup copy restore reset delete export копія зберегти відновити скинути видалити експорт резервна дані',
  guide: 'help tour tips допомога тур підказки навчання',
  language: 'language мова українська english інтерфейс',
  proseFont: 'font typeface шрифт',
  chatWidth: 'width ширина',
  fontScale: 'text size bigger smaller розмір тексту шрифту більший менший',
  lineSpacing: 'line height міжрядковий інтервал',
  paragraphSpacing: 'paragraph абзац інтервал',
  uiScale: 'zoom interface size масштаб інтерфейсу',
  avatarScale: 'avatar portrait size аватар портрет',
  messageSpacing: 'density щільність відступи',
  quoteStyle: 'quotes speech цитати репліки діалог',
  hideAvatars: 'avatar аватар сховати',
  reducedMotion: 'animation анімація рух',
  dayDividers: 'date дата день',
  sendOnEnter: 'enter keyboard send клавіатура надіслати відправка',
  upArrowEditLast: 'keyboard history клавіатура стрілка історія',
  spellCheck: 'spelling errors перевірка правопис помилки',
  autoCorrect: 'autocorrect keyboard автозаміна клавіатура',
  autoScroll: 'scroll прокрутка',
  confirmDeletions: 'delete remove confirm видалення видалити підтвердження',
  askPresetOnNewChat: 'preset пресет новий чат',
  showChanges: 'changes зміни',
  showTimestamps: 'time date час дата',
  showCost: 'price money вартість ціна гроші',
  showTokens: 'tokens токени',
  showCache: 'cache кеш tokens токени',
  showModelIcons: 'model badge icon модель значок',
  showGenTimer: 'timer speed час генерації таймер',
  swipeCountAllMessages: 'swipe swipes versions arrows свайп свайпи варіанти стрілки',
  showExpressionSprites: 'sprites emotions спрайти емоції картинки',
  showPlaceMap: 'map places карта мапа місця',
  messagesToLoad: 'history load історія завантажувати',
  italicNarration: 'italic курсив',
  replyDisplay: 'streaming потік друк',
  reasoningAutoExpand: 'thinking reasoning роздуми міркування',
  streamingFps: 'fps speed швидкість плавність',
}

const extra = (section: string, row: string, labelKey: MsgKey, words: string, hintKey?: MsgKey): SearchItem => ({ section, row, labelKey, words, hintKey })

const EXTRAS: SearchItem[] = [
  extra('appearance', 'appearance-reset', 'stg.look.restore', 'reset default скинути типові'),
  extra('appearance', 'theme', 'stg.themes.pick', 'theme dark light color colour night day тема темна світла кольори палітра'),
  extra('appearance', 'look-molfar', 'look.open', 'molfar model own theme new colours hide block молфар модель власна нова тема кольори сховати блок'),
  extra('appearance', 'quote-color', 'stg.prose.quotes', 'color quotes dialogue колір репліки діалог'),
  extra('appearance', 'italics-color', 'stg.prose.italics', 'color italics narration колір курсив дії'),
  extra('appearance', 'css-editor', 'stg.sec.css', 'css style власний код apply застосувати стиль'),
  extra('chat', 'place-map-levels', 'stg.placeMapLevels', 'map maps level places country city plan карта карти мапа рівні місця місто країна', 'stg.placeMapLevels.hint'),
  extra('studio-import', 'import-presets', 'stg.import.presets', 'preset пресет'),
  extra('studio-import', 'import-characters', 'stg.import.characters', 'character card png персонаж картка'),
  extra('studio-import', 'import-regex', 'stg.import.regex', 'regex регулярні вирази'),
  extra('studio-import', 'import-lorebooks', 'stg.import.lorebooks', 'lorebook world info лорбук світ'),
  extra('studio-import', 'import-chats', 'stg.import.chats', 'chat jsonl чат переписка'),
  extra('data', 'data-save', 'stg.data.save', 'backup export download копія зберегти експорт завантажити резервна'),
  extra('data', 'data-restore', 'stg.data.restore', 'backup import upload restore копія відновити імпорт zip'),
  extra('data', 'data-reset', 'stg.data.reset', 'reset default clear скинути типові очистити'),
  extra('data', 'data-leftovers', 'data.leftovers.action', 'delete cleanup remove видалити прибрати очистити'),
  extra('guide', 'guide-tours', 'guide.settings.tours', 'tour help тур підказки'),
  extra('guide', 'guide-reset-tours', 'guide.settings.resetTours', 'reset again скинути знову'),
  extra('guide', 'guide-reset-new', 'guide.settings.resetNew', "what's new news новини що нового reset скинути"),
  { section: 'models', row: '', labelKey: 'nav.models', words: 'model card tasks helper models sensor soul agents модель моделі картка помічники сенсор душа агенти', view: 'models' },
  { section: 'extensions', row: '', labelKey: 'stg.elsewhere.voice', words: 'voice tts speech read aloud голос озвучка озвучення читати вголос', view: 'extensions', tab: 'tts' },
  { section: 'extensions', row: '', labelKey: 'stg.elsewhere.translation', words: 'translate translation language переклад мова', view: 'extensions', tab: 'translation' },
]

export const SEARCH_ITEMS: SearchItem[] = [
  ...SETTINGS_SECTIONS.map((s) => ({ section: s.id, row: '', labelKey: s.labelKey, words: WORDS[s.id] ?? '' })),
  ...CONTROL_SECTIONS.flatMap((s) => s.controls.map((c) => ({
    section: s.id, row: String(c.key), labelKey: c.labelKey, hintKey: c.kind === 'slider' ? undefined : c.hintKey, words: WORDS[c.key] ?? '',
  }))),
  ...EXTRAS,
]

const norm = (s: string) => s.toLowerCase().replace(/[’`]/g, "'")

/** Items where every word of the query starts some word of the label, the hint or the synonyms, in either language. */
export function searchSettings(query: string, lang: Lang): SearchItem[] {
  const tokens = norm(query).split(/\s+/).filter(Boolean)
  if (!tokens.length) return []
  return SEARCH_ITEMS.filter((item) => {
    const keys = item.hintKey ? [item.labelKey, item.hintKey] : [item.labelKey]
    const text = norm([...keys.flatMap((k) => [t(k, lang), t(k, lang === 'uk' ? 'en' : 'uk')]), item.words].join(' '))
    const words = text.split(/[^\p{L}\p{N}'{}]+/u)
    return tokens.every((tok) => words.some((w) => w.startsWith(tok)))
  })
}
