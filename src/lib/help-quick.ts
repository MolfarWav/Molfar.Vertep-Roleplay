// The five things a new player asks first, on top of the help list. Each is a tip (so "Show me" works the same way) with
// the steps written out. The names of buttons are the ones on screen: `test/rp-guide.test.ts` checks them against i18n.
import type { Tip, Text } from '@/lib/guide'

export type QuickTone = 'emerald' | 'sky' | 'violet' | 'orange' | 'rose'

export interface QuickHelp extends Tip {
  icon: 'play' | 'model' | 'rewrite' | 'delete' | 'group'
  tone: QuickTone
  steps: Text[]
  /** The place is the shell's connection settings, not a place in this app. */
  connect?: true
}

export const QUICK_HELP: QuickHelp[] = [
  {
    id: 'quick.start', icon: 'play', tone: 'emerald', open: { view: 'characters', list: true }, target: 'characters.title',
    title: { en: 'Start a chat', uk: 'Почати чат' },
    body: { en: 'Pick a character and write the first message', uk: 'Вибрати персонажа й написати перше повідомлення' },
    steps: [
      { en: 'Open Characters.', uk: 'Відкрийте «Персонажі».' },
      { en: 'Press the message button on a card.', uk: 'Натисніть кнопку з повідомленням на картці.' },
      { en: 'Write what your character says or does, and send it.', uk: 'Напишіть, що каже чи робить ваш персонаж, і надішліть.' },
    ],
  },
  {
    id: 'quick.model', icon: 'model', tone: 'sky', connect: true,
    title: { en: 'Connect a model', uk: 'Підключити модель' },
    body: { en: 'Without one there are no replies', uk: 'Без неї відповідей не буде' },
    steps: [
      { en: 'Press the button below: the connections in the main Settings open.', uk: 'Натисніть кнопку нижче: відкриються підключення в головних налаштуваннях.' },
      { en: 'Add the key of a model service, or a model on your own computer.', uk: 'Додайте ключ від сервісу моделей або модель на своєму комп’ютері.' },
      { en: 'Come back and pick the model in Game setup, Models.', uk: 'Поверніться й виберіть модель у «Налаштувати гру», «Моделі».' },
    ],
  },
  {
    id: 'quick.rewrite', icon: 'rewrite', tone: 'violet', open: { view: 'chat' }, target: 'chat.swipes',
    title: { en: 'Rewrite a reply', uk: 'Переписати відповідь' },
    body: { en: 'Another version, a hint, or your own edit', uk: 'Інший варіант, підказка або своя правка' },
    steps: [
      { en: 'The right arrow under the newest reply asks for another version; the arrows flip between them.', uk: 'Права стрілка під найновішою відповіддю просить інший варіант; стрілки перемикають їх.' },
      { en: 'To say what should change, open + beside the message box and pick the regeneration with a hint.', uk: 'Щоб сказати, що змінити, відкрийте + біля поля повідомлення й виберіть перегенерацію з підказкою.' },
      { en: 'Edit under a message lets you fix the text yourself.', uk: '«Редагувати» під повідомленням дає виправити текст самому.' },
    ],
  },
  {
    id: 'quick.delete', icon: 'delete', tone: 'orange', open: { view: 'chat', panel: 'chat-menu' }, target: 'menu.manage',
    title: { en: 'Delete a chat or a message', uk: 'Видалити чат чи повідомлення' },
    body: { en: 'One message, several, or the whole chat', uk: 'Одне повідомлення, кілька або весь чат' },
    steps: [
      { en: 'One message: More under it, then Delete this.', uk: 'Одне повідомлення: «Ще» під ним, далі «Видалити це».' },
      { en: 'Several: Delete messages… in the chat menu.', uk: 'Кілька: «Видалити повідомлення…» в меню чату.' },
      { en: 'The whole chat: Delete chat… in the same menu.', uk: 'Весь чат: «Видалити чат…» у тому самому меню.' },
    ],
  },
  {
    id: 'quick.group', icon: 'group', tone: 'rose', open: { view: 'groups', list: true }, target: 'groups.create',
    title: { en: 'Put a group together', uk: 'Зібрати групу' },
    body: { en: 'Several characters in one chat', uk: 'Кілька персонажів в одному чаті' },
    steps: [
      { en: 'Open Groups.', uk: 'Відкрийте «Групи».' },
      { en: 'Press New group.', uk: 'Натисніть «Нова група».' },
      { en: 'Pick at least two characters: the group opens as a chat.', uk: 'Виберіть щонайменше двох персонажів: група відкриється як чат.' },
    ],
  },
]
