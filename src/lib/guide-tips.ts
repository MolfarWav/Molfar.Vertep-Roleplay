// The guide's registry: every tip and tour of the Roleplay app. Data only; the logic is
// in guide.ts. A tip's `target` is a `data-guide` attribute somewhere in the UI.
// A new feature that users decide with gets a tip here with `since` = the release that
// ships it, so What's new points it out once.

import { mergeArticles, type ArticleEntry, type Tip, type Tour } from './guide'
import articles from './help-articles.json'

/** This build's version: keep equal to manifest.json (a test checks it). */
export const APP_VERSION = '4.234.0'

const HAND_TIPS: Tip[] = [
  {
    id: 'new.deep-lore-folders',
    since: '4.234.0',
    help: 'world',
    keywords: { en: 'lorebook folder folders nested deep levels inside tidy big book', uk: 'лорбук папка папки вкладені глибокі рівні всередині впорядкувати великий' },
    title: { en: 'Lorebook folders go deeper', uk: 'Папки лорбука стали глибшими' },
    body: {
      en: 'A lorebook folder can now hold folders up to 16 levels deep, not 3 (folder menu > New folder inside, or type Places/Taverns/Cellars). Past the third level the tree indents less, and a folder names the ones above it.',
      uk: 'Папки лорбука тепер вкладаються до 16 рівнів, а не до 3 (меню папки > нова папка всередині, або впишіть Місця/Таверни/Підвали). Після третього рівня дерево відступає менше, а папка показує шлях до себе.',
    },
  },
  {
    id: 'new.same-news',
    since: '4.233.0',
    help: 'characters',
    keywords: { en: 'group members same news different reaction compare voices sound alike', uk: 'група учасники та сама новина різні реакції порівняти голоси звучать однаково' },
    title: { en: 'Do your group members sound different?', uk: 'Чи звучать учасники групи по-різному?' },
    body: {
      en: 'The group editor, Members, has Same news, different reaction: write one piece of news and each member answers it once, side by side. One model call per member, and nothing is saved.',
      uk: 'У редакторі групи, «Учасники», є «Та сама новина — різні реакції»: напишіть одну новину, і кожен учасник відповість на неї один раз, поруч з іншими. Один виклик моделі на учасника, нічого не зберігається.',
    },
  },
  {
    id: 'new.helper-model',
    since: '4.232.0',
    help: 'setup',
    keywords: { en: 'helper model helpers all one model background dashboard world library agents models page', uk: 'модель помічників помічники усі одна модель фонові дашборд світ бібліотека агенти сторінка моделі' },
    title: { en: 'One model for all helpers', uk: 'Одна модель для всіх помічників' },
    body: {
      en: 'Game setup, Models has Helpers (all): one model for the Dashboard, the World, the Library, Meanwhile, Letters, Agents and Character writing. A helper with its own model keeps it. Left empty, nothing changes.',
      uk: '«Налаштувати гру», «Моделі» має «Помічники (усі)»: одна модель для Дашборда, Світу, Бібліотеки, «Тим часом», Листів, Агентів і роботи з персонажами. Помічник із власною моделлю лишає її. Порожнє поле нічого не змінює.',
    },
  },
  {
    id: 'new.tag-twins',
    since: '4.230.0',
    help: 'characters',
    keywords: { en: 'tags merge capital letters same tag twice duplicate manage filter', uk: 'теги об’єднати великі літери той самий тег двічі дублікат керування фільтр' },
    title: { en: 'One tag, two spellings: merge them', uk: 'Один тег у двох написаннях: об’єднайте' },
    body: {
      en: 'Characters, Filter, Manage tags now shows tags that differ only in capital letters ("academy" and "Academy") with a Merge button. It keeps the spelling most cards use, asks first and can be undone. Personas have the same.',
      uk: '«Персонажі», «Фільтр», «Керування тегами» тепер показує теги, що різняться лише великими літерами («academy» і «Academy»), з кнопкою «Об’єднати». Лишається написання, яке має більше карток; спершу застосунок питає, а дію можна скасувати. У персон так само.',
    },
  },
  {
    id: 'new.place-story',
    since: '4.230.0',
    help: 'world',
    keywords: { en: 'places map out of the story retire add place missing bring back maps of this chat', uk: 'мапа місць поза історією прибрати додати місце бракує повернути мапи цього чату' },
    title: { en: 'Places map: take a place out, add a missing one', uk: 'Мапа місць: прибрати місце, додати те, якого бракує' },
    body: {
      en: 'The menu of a place on the map has Out of the story: the World stops writing about it, and Undo brings it back whole. When the story stands somewhere the map does not know, a button adds that place.',
      uk: 'У меню місця на мапі є «Вивести з історії»: світ більше про нього не пише, а «Скасувати» повертає його цілим. Коли історія стоїть там, де мапа місця не знає, кнопка додає це місце.',
    },
  },
  {
    id: 'new.whole-app-ukrainian',
    since: '4.229.0',
    help: 'setup',
    keywords: { en: 'language ukrainian translation interface small text size readable', uk: 'мова українська переклад інтерфейс дрібний текст розмір читати' },
    title: { en: 'The whole app speaks Ukrainian', uk: 'Увесь застосунок українською' },
    body: {
      en: 'With Ukrainian chosen, every screen, message and error is in Ukrainian: presets, regex scripts, the Marketplace, pictures and voice had English left in them. Help calls each button the way it is written on the screen, and no text is smaller than 12 px.',
      uk: 'Якщо обрано українську, нею написані всі екрани, повідомлення й помилки: у пресетах, регексі, Маркеті, картинках і голосі ще лишалася англійська. Довідка називає кожну кнопку так, як вона підписана на екрані, а найдрібніший текст тепер має 12 px.',
    },
  },
  {
    id: 'new.plugins-plain',
    since: '4.229.0',
    help: 'setup',
    keywords: { en: 'plugins tools permissions what it does models chats online details', uk: 'плагіни інструменти дозволи що робить моделі чати інтернет подробиці деталі' },
    title: { en: 'What a plugin does, in plain words', uk: 'Що робить плагін: простими словами' },
    body: {
      en: 'Tools, Plugins now says what each plugin does with your data: uses your models, works in your chats, goes online. Its id, permissions and sites are under Details.',
      uk: '«Інструменти», «Плагіни» тепер кажуть, що кожен плагін робить із вашими даними: користується вашими моделями, працює у ваших чатах, виходить в інтернет. Ідентифікатор, дозволи й сайти сховано під «Подробиці».',
    },
  },
  {
    id: 'new.personality-in-core',
    since: '4.229.0',
    help: 'characters',
    keywords: { en: 'personality summary card editor core advanced moved description', uk: 'короткий опис характеру редактор картки головне додатково перенесено опис' },
    title: { en: 'The short personality moved to Core', uk: 'Короткий опис характеру тепер у «Головному»' },
    body: {
      en: 'In the card editor the personality summary stands right under the description. It used to be in Advanced.',
      uk: 'У редакторі картки короткий опис характеру стоїть одразу під описом. Раніше він був у «Додатково».',
    },
  },
  {
    id: 'new.depth-prompt',
    since: '4.228.0',
    help: 'characters',
    keywords: { en: 'depth prompt note card group history author prompt board switch off', uk: 'нотатка на глибині depth prompt картка група історія автор полотно промпта вимкнути' },
    title: { en: 'The Depth prompt of a card is sent now', uk: 'Нотатка на глибині з картки тепер надсилається' },
    body: {
      en: 'A card can carry a Depth prompt (card editor, Advanced): a short standing note inside the chat history. It was saved but never sent; now it goes with every reply, and imported cards may already have one. To leave it out of one chat, switch off Depth prompt on the Prompt board.',
      uk: 'Картка може мати нотатку на глибині (редактор картки, «Додатково»): коротку постійну нотатку всередині історії чату. Раніше вона зберігалась, але не надсилалась; тепер іде з кожною відповіддю, а імпортовані картки можуть уже мати свою. Щоб прибрати її з одного чату, вимкніть її на Полотні промпта.',
    },
  },
  {
    id: 'new.scenario-place',
    since: '4.227.0',
    help: 'characters',
    keywords: { en: 'scenario where it goes prompt place depth fill it write another core card', uk: 'сценарій куди вставляти промпт місце глибина заповнити написати інший основне картка' },
    title: { en: 'Scenario: choose where it goes, or have it written', uk: 'Сценарій: оберіть місце або попросіть написати' },
    body: {
      en: 'In the card editor the scenario now stands above the first message. Where it goes sends it before the system prompt, after it or inside the chat history; until you choose, the preset decides. Fill it writes a scenario that agrees with the first message, and you review it before the card changes.',
      uk: 'У редакторі картки сценарій тепер стоїть над першим повідомленням. «Куди вставляти» ставить його перед системним промптом, після нього або всередині історії чату; доки ви не оберете, вирішує пресет. «Заповнити» пише сценарій, узгоджений із першим повідомленням, і ви переглядаєте його, перш ніж картка зміниться.',
    },
  },
  {
    id: 'new.character-parts',
    since: '4.226.0',
    help: 'characters',
    target: 'characters.new',
    open: { view: 'characters', list: true },
    keywords: { en: 'create new character idea notes picture concepts wizard redo lock keep draft unfinished second opening', uk: 'створити новий персонаж ідея нотатки картинка концепти майстер переписати замок чернетка незавершений другий початок' },
    title: { en: 'New character: written part by part', uk: 'Новий персонаж: частина за частиною' },
    body: {
      en: 'Start from an idea, your notes or a picture and choose one of three concepts. The card comes in parts: change any of them, have one written again for one call, or lock it. If you close the window, New character brings the unfinished one back.',
      uk: 'Почніть з ідеї, своїх нотаток або картинки й оберіть один із трьох концептів. Картка складається з частин: кожну можна змінити, переписати за один виклик або замкнути. Якщо закрити вікно, «Новий персонаж» поверне незавершене.',
    },
  },
  {
    id: 'new.help-first',
    since: '4.225.0',
    help: 'help',
    keywords: { en: 'help question mark tour steps first questions all sections phone menu groups', uk: 'довідка знак питання тур кроки перші питання усі розділи телефон меню групи' },
    title: { en: 'Help: five first questions, and a ? in every section', uk: 'Довідка: п’ять перших питань і «?» у розділах' },
    body: {
      en: 'Help opens with five common questions, each with numbered steps and a Show button. Tours no longer start in every section: press ? in a section’s title to see what is there or to go step by step. On a phone, All sections has the same four groups as the menu on a computer.',
      uk: 'Довідка відкривається п’ятьма частими питаннями: у кожного кроки й кнопка «Показати». Тури більше не запускаються в кожному розділі: натисніть «?» у заголовку, щоб побачити, що тут є, або пройти по кроках. На телефоні «Усі розділи» мають ті самі чотири групи, що й меню на комп’ютері.',
    },
  },
  {
    id: 'new.look-page',
    since: '4.225.0',
    help: 'setup',
    keywords: { en: 'appearance look theme font text size layout avatars text colours custom css sample defaults', uk: 'вигляд тема шрифт розмір тексту макет аватари кольори тексту власний css зразок типові' },
    title: { en: 'Appearance: one page with a sample of a chat', uk: '«Вигляд»: одна сторінка зі зразком чату' },
    body: {
      en: 'Themes, text colours and Custom CSS moved into Appearance in the Roleplay settings. A sample of a chat beside them shows every change at once, and each block has its own Defaults button. Text colours and CSS are folded at the bottom.',
      uk: 'Теми, кольори тексту й власний CSS тепер у розділі «Вигляд» налаштувань Roleplay. Зразок чату поруч показує кожну зміну одразу, а в кожного блоку є своя кнопка «Типові». Кольори тексту й CSS згорнуті внизу.',
    },
  },
  {
    id: 'new.book-save',
    since: '4.225.0',
    help: 'world',
    keywords: { en: 'lorebook save changes entry draft put back discard dashboard settings css', uk: 'лорбук зберегти зміни запис чернетка повернути відкинути налаштування панелі css' },
    title: { en: 'Lorebooks wait for Save changes', uk: 'Лорбуки чекають на «Зберегти зміни»' },
    body: {
      en: 'A lorebook no longer saves by itself while you type. Edits wait in a draft with the same bar a card has: Save changes, the list of what changed, and Put back for one entry. The Dashboard settings and Custom CSS work the same way.',
      uk: 'Лорбук більше не зберігається сам, поки ви пишете. Правки чекають у чернетці з такою самою смугою, як у картки: «Зберегти зміни», список змін і «Повернути» для одного запису. Так само працюють налаштування панелі й власний CSS.',
    },
  },
  {
    id: 'new.from-janitorai',
    since: '4.224.0',
    help: 'characters',
    keywords: { en: 'janitorai janitor import character card proxy address key api settings lorebook', uk: 'janitorai джанітор імпорт персонаж картка проксі адреса ключ лорбук' },
    title: { en: 'Characters from JanitorAI', uk: 'Персонажі з JanitorAI' },
    body: {
      en: 'Characters → ⋯ → Import → From JanitorAI. The window gives you an address and a key for the API settings on JanitorAI; one message in the chat there brings the character here. It works when the author allows proxies. The lorebook entries your message woke up come too, with keywords. Needs Molfar Vertep 1.29.0.',
      uk: 'Персонажі → ⋯ → Імпорт → З JanitorAI. Вікно дасть адресу й ключ для налаштувань API на JanitorAI; одне повідомлення в тамтешньому чаті принесе персонажа сюди. Працює, коли автор дозволив проксі. Записи лорбуку, які розбудило повідомлення, теж прийдуть, із ключовими словами. Потрібен Molfar Vertep 1.29.0.',
    },
  },
  {
    id: 'new.one-save',
    since: '4.223.0',
    help: 'characters',
    keywords: { en: 'save changes list was now put back discard undo bring them back card persona draft unsaved', uk: 'зберегти зміни список було стало повернути відкинути скасувати картка персона чернетка не збережено' },
    title: { en: 'Save changes: see what you changed', uk: '«Зберегти зміни»: видно, що змінено' },
    body: {
      en: 'A card and a persona are now saved the same way, with one big button at the bottom. Show changes lists what each field was and what it is now; Put back returns one field. After Discard, Bring them back restores everything until your next edit. A persona no longer saves by itself.',
      uk: 'Картка й персона тепер зберігаються однаково: одна велика кнопка внизу. «Показати зміни» показує, що було і що стало; «Повернути» повертає одне поле. Після «Відкинути» кнопка «Повернути їх» відновлює все, доки ви не зробите нову правку. Персона більше не зберігається сама.',
    },
  },
  {
    id: 'new.first-home',
    since: '4.222.0',
    help: 'setup',
    keywords: { en: 'home start page new account first chat connect model dzvinka add blocks', uk: 'головна стартова сторінка новий користувач перший чат підключити модель дзвінка додати блоки' },
    title: { en: 'Home for a new account', uk: 'Головна для нового користувача' },
    body: {
      en: 'Until the first chat Home shows one ready character with Start chat, and asks to connect a model when there is none. After it the other blocks wait in the row Add to Home. If you already have chats, your Home is as it was.',
      uk: 'До першого чату Головна показує одного готового персонажа й кнопку «Почати чат», а без моделі просить її підключити. Потім решта блоків чекає в рядку «Додати на Головну». Якщо чати у вас уже є, ваша Головна така сама, як була.',
    },
  },
  {
    id: 'new.clothes-figure',
    since: '4.221.0',
    help: 'characters',
    keywords: { en: 'clothes figure wardrobe outfit dress at the start shape colour card profile dashboard', uk: 'одяг фігура гардероб вбрання одягнути на старті форма колір картка профіль дашборд панель' },
    title: { en: 'Clothes on a figure', uk: 'Одяг на фігурі' },
    body: {
      en: 'On the card\'s Profile tab, write "black coat, white shirt, boots" and press Dress, or press a place and type one thing. The shape and the colour come from the words; you can pick another shape. The Dashboard\'s "Outfit and things" shows the same figure: what is worn now, what is new, wet or torn.',
      uk: 'На вкладці «Профіль» картки напишіть «чорне пальто, біла сорочка, чоботи» й натисніть «Одягнути». Або натисніть місце й впишіть одну річ. Форма й колір беруться з назви, форму можна вибрати іншу. «Одяг і речі» на панелі сцени показує ту саму фігуру: що вдягнено, що нове, мокре чи порване.',
    },
  },
  {
    id: 'new.window-titles',
    since: '4.221.0',
    help: 'setup',
    keywords: { en: 'windows sections title bar ladder maximize reset escape several open', uk: 'вікна розділи заголовок драбинка розгорнути скинути escape кілька відкритих' },
    title: { en: 'Every open window shows its title', uk: 'Видно заголовок кожного вікна' },
    body: {
      en: 'Section windows stand in a ladder, and pressing a title brings that window to the front. The rare buttons are under "⋯" in the title bar. Escape closes one window at a time.',
      uk: 'Вікна розділів стоять драбинкою: натисніть на заголовок, і вікно вийде вперед. Рідкісні кнопки сховано в «⋯» у заголовку. Escape закриває по одному вікну.',
    },
  },
  {
    id: 'new.growth-chain',
    since: '4.220.0',
    help: 'characters',
    keywords: { en: 'how they changed growth portrait proposal replaces a block keep both something new update again memory', uk: 'як змінився персонаж портрет пропозиція замінює блок лишити обидва щось нове оновлення знову пам’ять' },
    title: { en: 'A change after a change keeps one block', uk: 'Зміна після зміни лишає один блок' },
    body: {
      en: 'She left him, she dates another, she is engaged: in How they changed (a card\'s Memory tab) these are now one block with the newest text, also when the proposals waited together. Something new still goes beside the others. If the model mixed them up, a proposal has "Replaces a block…" and "Keep both".',
      uk: 'Пішла від нього, зустрічається з іншим, заручена: у блоці «Як змінився персонаж» (вкладка «Пам’ять» картки) це тепер один блок з найновішим текстом, навіть якщо пропозиції чекали разом. «Щось нове» й далі стає поруч. Якщо модель переплутала, у пропозиції є «Замінює блок…» і «Лишити обидва».',
    },
  },
  {
    id: 'new.header-story-setup',
    since: '4.219.0',
    help: 'chat',
    keywords: { en: 'header story set up tools editors note fired record memory rename title pinned', uk: 'шапка історія налаштувати інструменти редактори нотатка спрацювало запис пам’ять перейменувати назва закріпити' },
    title: { en: 'Chat header: Story and Set up', uk: 'Шапка чату: «Історія» й «Налаштувати»' },
    body: {
      en: 'Tools is now Story: Author\'s note, Memory, World, Meanwhile and What fired. Editors is now Set up: the card, the preset, the lorebooks. Tap the chat\'s title to rename it.',
      uk: '«Інструменти» тепер «Історія»: нотатка автора, пам’ять, світ, «Тим часом» і «Що спрацювало». «Редактори» тепер «Налаштувати»: картка, пресет, лорбуки. Натисніть на назву чату, щоб її змінити.',
    },
  },
  {
    id: 'new.not-started',
    since: '4.219.0',
    help: 'chat',
    keywords: { en: 'not started greeting only empty chats deleted automatically clean up new chat picker', uk: 'не розпочаті лише привітання порожні чати видаляються самі прибрати новий чат вибір' },
    title: { en: 'Chats with only a greeting stay', uk: 'Чати з самим привітанням лишаються' },
    body: {
      en: 'They used to be deleted by themselves at start-up. Now they are folded under Not started in the character\'s window, and only you delete them.',
      uk: 'Раніше вони видалялися самі під час запуску. Тепер вони згорнуті в «Не розпочаті» у вікні персонажа, і видаляєте їх лише ви.',
    },
  },
  {
    id: 'new.models-one-place',
    since: '4.219.0',
    help: 'setup',
    keywords: { en: 'models card tasks helper models character writing one page now automatic', uk: 'моделі завдання картки моделі помічників робота з персонажами одна сторінка зараз автоматично' },
    title: { en: 'Every model on one page', uk: 'Усі моделі на одній сторінці' },
    body: {
      en: 'Card tasks and Helper models are gone from the settings: everything is in Models now. Each card says which model works at the moment.',
      uk: 'Розділів «Завдання картки» й «Моделі помічників» у налаштуваннях більше немає: усе тепер у «Моделях». Кожна картка каже, яка модель працює зараз.',
    },
  },
  {
    id: 'new.settings-search',
    since: '4.219.0',
    help: 'setup',
    keywords: { en: 'settings search find backup copy restore my data groups', uk: 'налаштування пошук знайти резервна копія відновити мої дані групи' },
    title: { en: 'Settings: search and a safer restore', uk: 'Налаштування: пошук і безпечніше відновлення' },
    body: {
      en: 'Search finds every setting, also by other words for it, and leads to its row. In My data, Restore first shows what the copy holds and asks.',
      uk: 'Пошук знаходить кожне налаштування, навіть за іншим словом, і веде до його рядка. У «Моїх даних» відновлення спершу показує, що є в копії, і перепитує.',
    },
  },
  {
    id: 'new.rumour-circles',
    since: '4.218.0',
    help: 'world',
    keywords: { en: 'rumour rumours group place guild crew talk overhear gossip meanwhile switch goes round', uk: 'чутка чутки гурт група місце гільдія балачки підслухати плітки тим часом перемикач ходять' },
    title: { en: 'Rumours go round groups and places', uk: 'Чутки ходять гуртами й місцями' },
    body: {
      en: 'Somebody who carries a rumour may tell a whole group or everybody at a place. When you come there, you may overhear it. A secret never spreads this way. Story > Meanwhile: the Rumours tab says who talks of it, Settings has the switch.',
      uk: 'Хто несе чутку, може розповісти її цілому гурту або всім у певному місці. Коли ви туди прийдете, можете її підслухати. Таємниця так не поширюється ніколи. «Історія» > «Тим часом»: вкладка «Чутки» каже, хто про це говорить, а перемикач є в «Налаштуваннях».',
    },
  },
  {
    id: 'new.quiet-facts',
    since: '4.217.0',
    help: 'story',
    keywords: { en: 'fact quiet only when asked keeps bringing up repeats pin replaces changed home owner relationship memory litopys library', uk: 'факт тихий лише коли питають постійно згадує повторює закріпити замінює змінилось дім власник стосунки пам\'ять літопис бібліотека' },
    title: { en: 'Facts can stay quiet, and change', uk: 'Факти вміють мовчати й мінятися' },
    body: {
      en: 'A character keeps bringing up the same old wound? Library > Facts, "Only when asked" next to Pin: the fact stays true, and the model gets it only when somebody speaks of it. And when a scene changes where somebody lives, who has a thing or what two people are to each other, the new fact takes the old one\'s place.',
      uk: 'Персонаж знову й знову згадує ту саму стару рану? «Бібліотека» > «Факти», «Лише коли питають» біля «Закріпити»: факт лишається правдою, а модель отримує його, лише коли про це заговорять. А коли сцена міняє, де хтось живе, у кого якась річ або ким двоє є одне одному, новий факт заступає старий.',
    },
  },
  {
    id: 'new.chat-leftovers',
    since: '4.216.0',
    help: 'setup',
    keywords: { en: 'delete files deleted chats leftovers disk space clean up data settings', uk: 'видалити файли видалених чатів залишки місце на диску прибрати дані налаштування' },
    title: { en: 'Clean up after deleted chats', uk: 'Приберіть за видаленими чатами' },
    body: {
      en: 'Chats deleted before 4.214.0 left their Dashboard, world and agent records on the disk. Roleplay settings > My data says how many files there are, and "Delete files of deleted chats" removes them after you confirm. The chats you have are not touched.',
      uk: 'Чати, видалені до версії 4.214.0, лишили на диску записи панелі сцени, світу й агентів. «Налаштування Roleplay» > «Мої дані» показує, скільки їх, а «Видалити файли видалених чатів» прибирає їх після підтвердження. Чатів, які у вас є, це не зачіпає.',
    },
  },
  {
    id: 'new.characters-filter',
    since: '4.215.0',
    help: 'characters',
    target: 'characters.title',
    open: { view: 'characters', list: true },
    keywords: { en: 'characters filter tags creator sort folders chat button card', uk: 'персонажі фільтр теги автор порядок папки кнопка чату картка' },
    title: { en: 'Characters: two rows and a Chat button', uk: 'Персонажі: два рядки й кнопка чату' },
    body: {
      en: 'Tags, the creator and the order are in one Filter, with a search among the tags. Every card has a button that starts a new chat at once.',
      uk: 'Теги, автор і порядок зібрані в одному «Фільтрі» з пошуком серед тегів. На кожній картці є кнопка, що одразу починає новий чат.',
    },
  },
  {
    id: 'new.card-editor-top',
    since: '4.215.0',
    help: 'characters',
    target: 'editor.tabs',
    open: { view: 'chat', panel: 'editor', tab: 'core' },
    keywords: { en: 'card editor tabs actions export versions translate duplicate scenario sprites look voice', uk: 'редактор картки вкладки дії експорт версії переклад копія сценарій спрайти вигляд голос' },
    title: { en: 'The card editor: seven tabs and Actions', uk: 'Редактор картки: сім вкладок і «Дії»' },
    body: {
      en: 'Translation, versions, export and the rest are in Actions, and Chat is big. Sprites, Gallery, Colors and Voice are together in Look & voice. Scenario moved to Core.',
      uk: 'Переклад, версії, експорт та інше тепер у «Діях», а «Чат» великий. Спрайти, галерея, кольори й голос зібрані у вкладці «Вигляд і голос». Сценарій переїхав у «Головне».',
    },
  },
  {
    id: 'new.lore-icons',
    since: '4.215.0',
    help: 'world',
    open: { view: 'lorebooks', detail: true },
    keywords: { en: 'lorebook entry icon always on when mentioned needs attention keys new book import', uk: 'лорбук запис значок завжди за згадкою потребує уваги ключі нова книга імпорт' },
    title: { en: 'Lorebooks: the icon says what makes an entry fire', uk: 'Лорбуки: значок каже, від чого запис спрацьовує' },
    body: {
      en: 'A lightning is always on, a message waits for its word, a red mark has no keys and never fires. New, imported and Molfar’s books are under the + above the list.',
      uk: 'Блискавка працює завжди, повідомлення чекає на своє слово, червона позначка не має ключів і не спрацює. Нова книга, імпорт і книга з Мольфаром сховані під + над списком.',
    },
  },
  {
    id: 'new.memory-follows',
    since: '4.214.0',
    help: 'story',
    keywords: { en: 'memory facts edit delete branch fork typing error refused scene try again leave it out record litopys dashboard', uk: 'пам\'ять факти правка видалити гілка одруківка відмова сцена спробувати ще раз лишити без розділу запис літопис панель' },
    title: { en: 'Memory follows your edits', uk: 'Пам\'ять іде за вашими правками' },
    body: {
      en: 'Edit or delete messages, and the facts read from the old text leave the record with it. A branch starts with the Dashboard as it was at that message. A scene the model refuses no longer stops the others: it waits in the record and the Inbox with "Try again" and "Leave it out".',
      uk: 'Виправте або видаліть повідомлення, і факти зі старого тексту підуть із запису разом із ним. Гілка починається з тією панеллю сцени, що була на тому повідомленні. Сцена, яку модель відмовилась описати, більше не спиняє решту: вона чекає в записі та у «Вхідних».',
    },
  },
  {
    id: 'new.dash-locks',
    since: '4.214.0',
    help: 'world',
    target: 'dash.clock',
    open: { view: 'chat', panel: 'dashboard' },
    keywords: { en: 'lock garment clothes place keep the scene here outfit pencil generation data told the model pair card', uk: 'закріпити одяг місце тримати сцену тут олівець дані генерації що сказано моделі пара картка' },
    title: { en: 'Lock clothes and the place', uk: 'Закріпіть одяг і місце' },
    body: {
      en: 'The Dashboard no longer has to be corrected after every reply. Lock a worn thing in the pencil of "Outfit and things", or the place in the pencil next to the date. A pair your card states is believed until the story turns it, and Generation data of a reply shows what the Dashboard told the model.',
      uk: 'Панель сцени більше не треба виправляти після кожної відповіді. Закріпіть одяг в олівці «Одяг і речі» або місце в олівці біля дати. Парі, записаній у картці, вірять, доки її не змінить історія, а дані генерації відповіді показують, що панель сказала моделі.',
    },
  },
  {
    id: 'new.profile-intimacy',
    since: '4.213.0',
    help: 'characters',
    keywords: { en: 'intimacy closeness touch hug kiss affection tenderness trust sexuality summary profile covers', uk: 'близькість дотик обійми поцілунок ніжність довіра сексуальність опис близькості профіль охоплює' },
    title: { en: 'Intimacy: how a character takes a hug', uk: 'Інтимність: як персонаж приймає обійми' },
    body: {
      en: 'Profile > Intimacy (it was Sexuality) now has Closeness too: touch, affection, letting someone in, what they treasure. Closeness and Sexuality each have a switch, and both are off until you turn them on. "Write Summary" there turns them into one plain text for chats.',
      uk: 'У «Профіль» > «Інтимність» (раніше «Сексуальність») тепер є й «Близькість»: дотик, ніжність, як персонаж підпускає до себе, що цінує. «Близькість» і «Сексуальність» мають окремі перемикачі, і обидва вимкнені, доки ви їх не ввімкнете. «Опис близькості» зводить їх в один звичайний текст для чатів.',
    },
  },
  {
    id: 'new.meanwhile-news',
    since: '4.212.0',
    help: 'world',
    keywords: { en: 'meanwhile news off screen reaches scene pull in leave rumour tools dashboard block side panel pin', uk: 'тим часом новина за кадром доходить до сцени втягнути лишити чутка інструменти панель блок закріпити' },
    title: { en: 'News from off screen reaches you', uk: 'Новини з-за кадру доходять до вас' },
    body: {
      en: 'What people do off screen now comes into the story by itself, one piece of news at a time: somebody tells it, sends word, or a trace of it is found. Story > Meanwhile shows what is on its way; you can pull it in, leave it off screen or remove it. The Dashboard has a Meanwhile block too, and Side panel can pin it.',
      uk: 'Те, що люди роблять за кадром, тепер саме приходить в історію, по одній новині: її хтось розповідає, передає звісткою або лишається слід. «Історія» > «Тим часом» показує, що в дорозі: новину можна втягнути в сцену, лишити за кадром або прибрати. У панелі теж є блок «Тим часом», а «Бічна панель» може його закріпити.',
    },
  },
  // What's new
  {
    id: 'new.agreements',
    since: '4.209.0',
    help: 'world',
    keywords: { en: 'agreement appointment tomorrow at eight promise to come date hour late forgot call off meanwhile meet', uk: 'домовленість зустріч завтра о восьмій обіцяв прийти дата година спізнився забув скасувати тим часом' },
    title: { en: '“Tomorrow at eight” is kept', uk: '«Завтра о восьмій» не забувається' },
    body: {
      en: 'With Meanwhile on, an agreement on a day or an hour is written down. When the story’s clock gets there, the person comes, is late, calls it off or forgets. The list is in the Dashboard, under Quests; you can call one off there.',
      uk: 'Коли «Тим часом» увімкнено, домовленість про день чи годину записується. Коли годинник історії дійде до цього часу, людина прийде, спізниться, відмовиться або забуде. Список є в Дашборді, під квестами; там же домовленість можна скасувати.',
    },
  },
  {
    id: 'new.example-fill',
    since: '4.208.0',
    help: 'characters',
    keywords: { en: 'example dialogue examples fill it voice speech style scenes write from the card another add below replace', uk: 'приклад діалогу приклади заповнити голос мова манера сцени написати з картки інший варіант додати нижче замінити' },
    title: { en: 'Example dialogue, written from the card', uk: 'Приклад діалогу, написаний із картки' },
    body: {
      en: 'Examples set how a character talks, and most cards have none. In the card editor open Core and press "Fill it" under Example dialogue: a model writes a few scenes from the card. Read them first; nothing goes into the card until you take it.',
      uk: 'Приклади задають, як персонаж говорить, а в більшості карток їх немає. У редакторі картки відкрийте «Головне» і натисніть «Заповнити» біля прикладу діалогу: модель напише кілька сцен із картки. Спершу прочитайте їх: у картку нічого не потрапить, поки ви не візьмете.',
    },
  },
  {
    id: 'new.offscreen-counts',
    since: '4.208.0',
    help: 'world',
    keywords: { en: 'meanwhile off screen events change the world front clock relations own plans people follow roll', uk: 'тим часом за кадром події змінюють світ годинник загрози стосунки власні плани люди йдуть кидок' },
    title: { en: 'Life off screen changes the story', uk: 'Життя за кадром змінює історію' },
    body: {
      en: 'With Meanwhile on, what people do out of the scene now counts: threats move, relations change, and somebody away takes a step of their own plan. Two switches in Meanwhile > Settings turn it off. The steps need Own plans on in the Dashboard settings.',
      uk: 'Коли «Тим часом» увімкнено, те, що люди роблять поза сценою, тепер має наслідки: загрози рухаються, стосунки змінюються, а хтось відсутній робить крок власного плану. Два перемикачі в «Тим часом» > «Налаштування» це вимикають. Для кроків потрібні «Власні плани» в налаштуваннях панелі.',
    },
  },
  {
    id: 'new.sprite-places',
    since: '4.207.0',
    help: 'characters',
    keywords: { en: 'sprite sprites portrait waist up full body beside the text windows which picture goes where emotion mood face add a folder', uk: 'спрайт спрайти портрет по пояс повний зріст біля тексту у вікнах яка картинка де емоція настрій обличчя додати папку' },
    title: { en: 'Choose which sprite goes where', uk: 'Вибирайте, який спрайт де' },
    body: {
      en: 'If a character has portrait, waist-up and full-body sprites, the portrait now stands beside the text and waist up in the windows. Change it in Roleplay settings > Chat behaviour, or for one chat in the gear of a sprite window. The right emotion also comes up more often, and the card takes a whole folder of sprites.',
      uk: 'Якщо персонаж має портрет, спрайти по пояс і на повний зріст, то тепер портрет стоїть біля тексту, а у вікнах картинка по пояс. Змінити це можна в «Налаштування > Поведінка чату», а для одного чату в шестірні вікна спрайта. Правильна емоція трапляється частіше, а картка приймає цілу папку спрайтів.',
    },
  },
  {
    id: 'new.story-summary',
    since: '4.207.0',
    help: 'characters',
    keywords: { en: 'how they changed summary in this story replace sentence growth memory portrait find all separate part', uk: 'як змінився персонаж опис характеру в цій історії замінити речення пам\'ять портрет знайти всі окремою частиною' },
    title: { en: 'A story changes the Summary itself', uk: 'Історія змінює сам опис характеру' },
    body: {
      en: 'When chats get the Summary, a change from "How they changed" now stands in the text in place of the old sentence, only in the story where it happened. In the Memory tab pick a chat and open "Summary in this story" to read it. The card stays as it was.',
      uk: 'Коли в чат іде опис характеру, зміна з «Як змінився персонаж» тепер стоїть у самому тексті на місці старого речення, лише в тій історії, де вона сталася. На вкладці «Пам\'ять» виберіть чат і відкрийте «Опис характеру в цій історії». Картка лишається, як була.',
    },
  },
  {
    id: 'new.dice-fit',
    since: '4.206.0',
    help: 'world',
    keywords: { en: 'dice roll action check when to roll tense scenes button chances price fails failure streak world breaks in rewrite without the check', uk: 'кубики кидок перевірка дії коли кидати напружені сцени кнопка шанси ціна провал серія світ втручається переписати без перевірки' },
    title: { en: 'Dice that fit the scene', uk: 'Кубики, що пасують сцені' },
    body: {
      en: 'Code now rolls by itself only in tense scenes, a failure costs what the scene can carry, and bad runs are cut short. With "Action check" on, a dice button by the message box asks for a roll or forbids it. "The world breaks in" has moved to "What it adds to the story".',
      uk: 'Код тепер сам кидає лише в напружених сценах, провал коштує стільки, скільки сцена витримає, а довгі серії провалів перериваються. Коли «Перевірка дії» увімкнена, кнопка з кубиком біля поля просить кидок або забороняє його. «Світ втручається» тепер у плитці «Що додає до історії».',
    },
  },
  {
    id: 'new.profile-summary',
    since: '4.205.0',
    help: 'characters',
    keywords: { en: 'profile summary prose portrait personality lists strengths flaws traits replace chats get', uk: 'профіль опис характеру портрет прозою особистість списки риси вади замість списків у чат іде' },
    title: { en: 'A Summary in place of the Personality lists', uk: 'Опис характеру замість списків' },
    body: {
      en: 'At the bottom of Profile > Personality, "Write Summary" turns the lists and the card\'s original text into plain prose with its doubts kept. "Chats get" sends either the lists or the Summary, never both. You review the text first.',
      uk: 'Унизу «Профіль» > «Характер» кнопка «Написати опис» перетворює списки та авторський текст картки на звичайний текст, із сумнівами персонажа. «У чат іде» надсилає або списки, або опис, ніколи разом. Спершу ви переглядаєте текст.',
    },
  },
  {
    id: 'new.dm-scene-story',
    since: '4.205.0',
    help: 'world',
    keywords: { en: 'world dm scene and story genre type events size small medium big quiet scene borders add a genre', uk: 'ведучий світу сцена та історія жанр тип події розмір мала середня велика тиха сцена додати жанр' },
    title: { en: 'World DM events fit the scene', uk: 'Події DM пасують сцені' },
    body: {
      en: 'A quiet scene no longer gets a disaster: each kind of scene carries events up to a size, and the story keeps its type. In the World DM sheet, "Scene and story" shows both and lets you change them, pick a genre or write your own.',
      uk: 'Тиха сцена більше не отримує катастрофу: кожен вид сцени витримує події до певного розміру, а історія тримає свій тип. В аркуші World DM розділ «Сцена та історія» показує обидва: їх можна змінити, вибрати жанр або написати власний.',
    },
  },
  {
    id: 'new.members-answer',
    since: '4.205.0',
    help: 'chat',
    keywords: { en: 'group members answer each other turns natural order addressed by name empty send', uk: 'група учасники відповідають одне одному черга ходів звертання на ім\'я порожнє надсилання' },
    title: { en: 'Group members can answer each other', uk: 'Учасники групи відповідають одне одному' },
    body: {
      en: 'In a group where one member writes each message, whoever was spoken to by name is picked more often. "Members answer each other" on the Turns tab lets that member reply at once; it is off until you turn it on, because each answer is one more model call.',
      uk: 'У групі, де кожне повідомлення пише один учасник, частіше відповідає той, до кого звернулися на ім\'я. Налаштування «Учасники відповідають одне одному» на вкладці «Черги» дає йому відповісти одразу. Спершу воно вимкнене, бо кожна відповідь — це ще один виклик моделі.',
    },
  },
  {
    id: 'new.profile-cognition',
    help: 'characters',
    keywords: { en: 'profile cognition lived experience self-perception blind spots thinking style retired fields quirks habits body language under stress scent motivations', uk: 'профіль мислення пережитий досвід самосприйняття сліпі плями стиль мислення застарілі поля звички мова тіла стрес запах мотивація' },
    title: { en: 'Cognition in the Profile', uk: 'Cognition у профілі' },
    body: {
      en: 'The Profile tab has a Cognition section after Personality: lived experience, self-perception, blind spots and thinking style. It starts off; turn on "In chats" and press its Fill empty for a proposal. Scent, Quirks, Habits, Body language, Motivations and Under stress are retired: a filled one stays in the text, an empty one is hidden.',
      uk: 'На вкладці «Профіль» після «Характер» з\'явилася секція «Мислення»: пережитий досвід, самосприйняття, сліпі плями і стиль мислення. Спершу вона вимкнена; увімкніть «У чатах» і натисніть її «Заповнити порожні», щоб отримати пропозицію. Поля Scent, Quirks, Habits, Body language, Motivations і Under stress застаріли: заповнене лишається в тексті, порожнє приховане.',
    },
  },
  {
    id: 'new.world-package',
    since: '4.203.0',
    help: 'world',
    keywords: { en: 'world package import campaign export game persona cards lorebooks group opening first message scenario vertep-world json', uk: 'пакет світу імпорт кампанія експорт гра персона картки лорбуки група початок перше повідомлення сценарій vertep-world json' },
    title: { en: 'Import a whole world from one file', uk: 'Цілий світ з одного файлу' },
    body: {
      en: 'Worlds > Import a world package reads a .vertep-world.json file that another app or game wrote: it makes the persona, the characters, the lorebooks, a saved world with its records, fronts and events, and a group, then opens "New chat in this world" with them. The world\'s own scenario and first message wait in the opening dialog for you to edit. Import card on the Characters page takes the same file.',
      uk: '«Світи» > «Імпортувати пакет світу» читає файл .vertep-world.json, який записала інша програма чи гра: створює персону, персонажів, лорбуки, збережений світ із записами, фронтами й подіями та групу, а тоді відкриває «Новий чат у цьому світі» з ними. Власні сценарій і перше повідомлення світу чекають у вікні початку, щоб ви їх поправили. «Імпорт картки» на сторінці персонажів теж бере такий файл.',
    },
  },
  {
    id: 'new.wardrobe-slots',
    since: '4.202.0',
    help: 'story',
    keywords: { en: 'wardrobe slots outfit clothes dashboard card editor save to card wet torn open', uk: 'гардероб слоти одяг вбрання дашборд редактор картки зберегти в картку мокре порване розстебнуте' },
    title: { en: 'Wardrobe by slots', uk: 'Гардероб по слотах' },
    body: {
      en: 'The Dashboard\'s "Outfit and things" shows what is worn, with wet, torn and open marks. The pencil lets you move a thing to another slot and set its state. "Save to card" makes what you see the card\'s wardrobe, and the card editor\'s Profile tab has Clothes at the start to set it by hand.',
      uk: '«Одяг і речі» на Дашборді показує, що вдягнено, з позначками «мокре», «порване», «розстебнуте». Олівець дає перенести річ в інший слот і поставити їй стан. «Зберегти в картку» робить побачене гардеробом картки, а на вкладці профілю в редакторі картки є «Одяг на старті», щоб задати його вручну.',
    },
  },
  {
    id: 'new.phone-sprite-behind',
    since: '4.201.0',
    help: 'characters',
    keywords: { en: 'sprites phone mobile behind the text big sprite window text backing readable', uk: 'спрайти телефон мобільний позаду тексту великий спрайт вікно підкладка читабельно' },
    title: { en: 'A big sprite behind the text on a phone', uk: 'Великий спрайт позаду тексту на телефоні' },
    body: {
      en: 'On a phone the gear on a sprite window now has "Windows are": choose "Behind the text" and the chat text is drawn over the picture with a backing under each message (the Text backing slider). Drag the window\'s corner to make it as tall as the chat and keep reading.',
      uk: 'На телефоні шестірня на вікні спрайта тепер має пункт «Вікна»: виберіть «Позаду тексту», і текст чату малюється поверх картинки з підкладкою під кожним повідомленням (повзунок «Підкладка»). Потягніть кут вікна, щоб зробити його заввишки з чат, і читайте далі.',
    },
  },
  {
    id: 'new.library-chats',
    since: '4.200.0',
    help: 'characters',
    keywords: { en: 'creator author nickname search filter chats by character group popup', uk: 'автор прізвисько пошук фільтр чати за персонажем групування попап' },
    title: { en: 'Creators in Characters, chats by character', uk: 'Автори в Персонажах, чати за персонажем' },
    body: {
      en: 'Each card in Characters shows its nickname and creator under the name, the search finds both, and the Creator chip keeps one author\'s cards. A card\'s "N chats" opens its chats right there. In Chats, the Character and Persona chips open a list with a search, and the sort "By character" puts each character\'s chats under one heading.',
      uk: 'Кожна картка в Characters показує під ім’ям прізвисько й автора, пошук знаходить обидва, а фішка Creator лишає картки одного автора. «N чатів» картки відкриває її чати просто там. У Chats фішки Character і Persona відкривають список із пошуком, а сортування «За персонажем» збирає чати кожного персонажа під одним заголовком.',
    },
  },
  {
    id: 'new.card-v3-fields',
    since: '4.199.0',
    help: 'characters',
    keywords: { en: 'creator notes author nickname source char macro card v3 import link css markdown', uk: 'нотатки творця автор прізвисько джерело char макрос картка v3 імпорт посилання css markdown' },
    title: { en: 'Creator notes first, nickname and source', uk: 'Нотатки автора першими, прізвисько й джерело' },
    body: {
      en: 'Opening a card now shows its creator notes first, with the author\'s Markdown and CSS, and the author\'s name beside them; fold them away if they spoil the story. A card can have a Nickname (under the name in Core): the chat calls the character by it and {{char}} reads it, so the name can describe the idea of the card. In Roleplay settings, Chat behaviour (under More), "Nickname only in {{char}}" keeps the card name in the chat. Source (More, Advanced) lists where the card came from; an import from a link fills it.',
      uk: 'Картка тепер відкривається з нотаток автора, з його Markdown і CSS та ім’ям поруч; згорніть їх, якщо вони спойлерять сюжет. Картка може мати прізвисько (під ім’ям у вкладці Core): чат називає ним персонажа, і {{char}} бере його, тож ім’я може описувати ідею картки. У «Налаштуваннях», «Поведінка чату» (блок «Ще»), перемикач «Прізвисько лише в {{char}}» лишає в чаті ім’я картки. Джерело (More, Advanced) показує, звідки картка; імпорт за посиланням заповнює його сам.',
    },
  },
  {
    id: 'new.sprite-views',
    since: '4.198.0',
    help: 'characters',
    keywords: { en: 'sprites view portrait bust waist up full body expression panel chat card editor pack file names', uk: 'спрайти ракурс портрет по пояс повний зріст панель емоцій чат редактор картки пак назви файлів' },
    title: { en: 'Sprites in three views', uk: 'Спрайти у трьох ракурсах' },
    body: {
      en: 'A sprite can now say its view: Portrait, Waist up or Full body, so a waist-up joy and a full-length joy live side by side. In the card\'s Sprites tab each outfit shows a grid per view, and the picker above a grid moves the whole group to another view. A pack reads the view from file names (portrait or avatar, bust or waist, full or fullbody). In a chat, the sprite window gets a View picker when the card has more than one, and the choice is kept for that chat.',
      uk: 'Спрайт тепер може мати ракурс: портрет, по пояс або повний зріст, тож «радість» по пояс і «радість» на повний зріст живуть поруч. У вкладці «Спрайти» кожен одяг показує окрему сітку на ракурс, а перемикач над сіткою переносить усю групу в інший ракурс. Пак читає ракурс із назв файлів (portrait або avatar, bust або waist, full або fullbody). У чаті вікно спрайта отримує вибір ракурсу, коли їх у картки кілька, і вибір запам’ятовується для цього чату.',
    },
  },
  {
    id: 'new.creator-idea',
    since: '4.197.0',
    help: 'characters',
    keywords: { en: 'new character from an idea creator wizard concepts profile first message example dialogue lorebook model', uk: 'новий персонаж з ідеї креатор майстер концепти профіль перше повідомлення приклад діалогу лорбук модель' },
    title: { en: 'Build a character from an idea', uk: 'Персонаж з однієї ідеї' },
    body: {
      en: 'Create, New character, From an idea: type an idea, pick one of a few concepts, choose the depth and language, and the Creator writes the Profile, the first message, example dialogue and, when the character needs one, a lorebook linked to the card. You review it all and keep or drop each lore entry before you save.',
      uk: 'Створити, Новий персонаж, «З ідеї»: напишіть ідею, оберіть один із кількох концептів, глибину й мову, і Creator напише профіль, перше повідомлення, приклад діалогу та, якщо персонажу треба, лорбук, прив’язаний до картки. Перед збереженням ви все переглядаєте і лишаєте чи прибираєте кожен запис лору.',
    },
  },
  {
    id: 'new.card-relations-suggest',
    since: '4.193.0',
    help: 'characters',
    keywords: { en: 'card relations tab suggest from text model propose pairs lorebook closeness feeling ties characters', uk: 'картка стосунки вкладка запропонувати з тексту модель пари лорбук близькість почуття зв’язки персонажі' },
    title: { en: 'Suggest relations from the card’s text', uk: 'Стосунки з тексту картки одним натиском' },
    body: {
      en: 'In the Relations tab, Suggest from text lets a model read the card and its lorebook and propose how its people stand to each other. Each proposal shows the words it rests on; you tick the ones to keep. Nothing is saved until you press Keep and then Save changes.',
      uk: 'У вкладці «Стосунки» кнопка «Запропонувати з тексту» просить модель прочитати картку та її лорбук і запропонувати, як її люди стоять одне до одного. Кожна пропозиція показує слова, на яких тримається; ви позначаєте ті, що лишити. Нічого не зберігається, доки ви не натиснули «Лишити», а потім «Зберегти зміни».',
    },
  },
  {
    id: 'new.card-relations',
    since: '4.192.0',
    help: 'characters',
    keywords: { en: 'card relations tab graph map list pair closeness feeling ties rival friend cast narrator lorebook characters dashboard starting', uk: 'картка стосунки вкладка граф карта список пара близькість почуття зв’язки суперник друг оповідач лорбук персонажі дашборд' },
    title: { en: 'A Relations tab in the card editor', uk: 'Вкладка «Стосунки» у редакторі картки' },
    body: {
      en: 'Next to Profile and Soul: the Dashboard’s graph and list for the card itself. Set how its characters stand to each other when a new chat starts (closeness, feeling, ties), for the card’s people and the names in its lorebook. A new chat’s Dashboard copies it once and then follows the story; how a character feels about you is still the Soul tab.',
      uk: 'Поряд із «Профілем» і «Душею»: граф і список дашборду для самої картки. Задайте, як її персонажі стоять одне до одного, коли починається новий чат (близькість, почуття, зв’язки), для людей картки та імен її лорбука. Дашборд нового чату копіює це один раз і далі йде за історією; як персонаж ставиться до вас, як і раніше, задає вкладка «Душа».',
    },
  },
  {
    id: 'new.put-back-scene',
    since: '4.184.0',
    help: 'story',
    keywords: { en: 'dashboard scene cast present not in the scene put back missing character narrator left', uk: 'дашборд сцена каст присутні немає в сцені повернути зник персонаж оповідач пішов' },
    title: { en: 'Put someone back in the scene', uk: 'Поверніть персонажа в сцену' },
    body: {
      en: 'Everyone the Dashboard knows who is not in the scene now has "Put back in the scene" on their row: under Ensemble, or in "Not in the scene" at the bottom of Person on a phone. Someone you took out comes back when they act or a new scene begins, on a narrator card too, and one who just left is no longer pulled back only because the story talks about them.',
      uk: 'Кожен, кого дашборд знає і хто не в сцені, тепер має кнопку «Повернути в сцену» на своєму рядку: в Ансамблі або в «Немає в сцені» внизу «Особи» на телефоні. Прибраний вами персонаж повертається, коли діє або коли починається нова сцена, і на картці-оповідачі теж. А того, хто щойно пішов, розмова про нього вже не повертає.',
    },
  },
  {
    id: 'new.forge-replay',
    since: '4.183.0',
    help: 'canvas',
    keywords: { en: 'forge agent try replay run log past run answers model trial bad answer', uk: 'кузня агент спробувати повтор журнал прогін відповіді модель пробний погана відповідь' },
    title: { en: 'Try an agent on the answers of a real run', uk: 'Спробуйте агента на відповідях справжнього прогону' },
    body: {
      en: 'In the Forge, Try tab, after "Fill from this chat": "Answers from a past run" puts the answers the model gave this agent in that chat into the boxes. A bad answer from real play can be tried again without a new model call. Runs keep their answers from this version on.',
      uk: 'У Кузні, вкладка «Спробувати», після «Заповнити з цього чату»: «Відповіді з минулого прогону» кладе в поля відповіді, які модель дала цьому агенту в тому чаті. Погану відповідь із гри можна спробувати знову без нового звернення до моделі. Прогони зберігають відповіді від цієї версії.',
    },
  },
  {
    id: 'new.st-group-macros',
    since: '4.182.0',
    help: 'setup',
    keywords: { en: 'sillytavern preset macro group notChar charIfNotGroup mesExamples example dialogue import', uk: 'sillytavern пресет макрос група notChar charIfNotGroup mesExamples приклади діалогу імпорт' },
    title: { en: 'SillyTavern presets: group names and examples', uk: 'Пресети SillyTavern: імена групи й приклади' },
    body: {
      en: 'Presets from SillyTavern that write {{group}}, {{notChar}}, {{charIfNotGroup}} or {{mesExamples}} now get the members’ names and the card’s example dialogue, as in SillyTavern, instead of the macro as text. Also new: in a chat that paints voices, someone with no name ("says the woman in glasses") keeps the theme colour instead of borrowing a character’s.',
      uk: 'Пресети з SillyTavern, що пишуть {{group}}, {{notChar}}, {{charIfNotGroup}} чи {{mesExamples}}, тепер отримують імена учасників і приклади діалогу картки, як у SillyTavern, а не макрос текстом. Також нове: у чаті з кольорами голосів хтось без імені («каже жінка в окулярах») лишається в кольорі теми, а не позичає колір персонажа.',
    },
  },
  {
    id: 'new.journal-phone',
    since: '4.182.0',
    help: 'story',
    keywords: { en: 'journal phone notes dashboard library merged fact told scene forge try list table', uk: 'журнал телефон нотатки дашборд бібліотека обʼєднаний факт сказано сцена forge спробувати список таблиця' },
    title: { en: 'The Journal on your phone', uk: 'Журнал на телефоні' },
    body: {
      en: 'On a phone the Dashboard’s Notes tab now has the character’s Journal under the notebook: thoughts, recollections and what they did off screen. In the Library a merged fact says where its parts were told ("Told: scene 1 · scene 3"). In the Forge, the Try tab has a box for a Dashboard field an If rule reads, and a memory list is a table.',
      uk: 'На телефоні у вкладці «Нотатки» Дашборда тепер є Журнал персонажа під записником: думки, спогади і що він робив поза кадром. У Бібліотеці обʼєднаний факт каже, де було сказано його частини («Сказано: сцена 1 · сцена 3»). У Кузні вкладка «Спробувати» має поле для поля Дашборда, яке читає правило If, а список у памʼяті — таблиця.',
    },
  },
  {
    id: 'new.world-by-hand',
    since: '4.181.0',
    help: 'world',
    keywords: { en: 'new world lorebook import json upload world info empty manual records lore sort kinds', uk: 'новий світ лорбук імпорт json завантажити world info порожній вручну записи лор сортувати типи' },
    title: { en: 'Worlds: from a lorebook, or empty', uk: 'Світи: з лорбука або порожній' },
    body: {
      en: 'New world now has three ways: With the DM, From a lorebook and Empty. Upload a lorebook JSON (a SillyTavern World Info file works) or pick one you have, say what each entry is (Person, Place, Faction, Thing, or Stays in the book) or let "Sort with the DM" suggest it, and create the world. The general lore stays in the book and comes into every new chat in the world.',
      uk: 'У «Новому світі» тепер три шляхи: з ДМом, з лорбука і порожній. Завантажте лорбук у JSON (підходить файл World Info із SillyTavern) або оберіть наявний, скажіть, що таке кожен запис (Людина, Місце, Фракція, Річ або «Лишається в книзі»), або нехай «Розсортувати з ДМом» підкаже, і створіть світ. Загальний лор лишається в книзі й приходить у кожен новий чат цього світу.',
    },
  },
  {
    id: 'new.letter-reader',
    since: '4.181.0',
    help: 'characters',
    keywords: { en: 'letter letters inbox read reply quote dismiss character writes', uk: 'лист листи вхідні прочитати відповісти цитата прибрати персонаж пише' },
    title: { en: 'Letters open in full', uk: 'Листи відкриваються повністю' },
    body: {
      en: 'A letter from a card now opens in a reader with its whole text. A read letter stays in the inbox, greyed, until you dismiss it. "Reply in the chat" opens its chat with the letter quoted in the message box, for you to answer under it. Also new: the cast card\'s "Take people" reads the cards\' description and scenario, not only their lorebooks.',
      uk: 'Лист від картки тепер відкривається в читанці з усім текстом. Прочитаний лист лишається у вхідних, сірим, доки ви його не приберете. «Відповісти в чаті» відкриває його чат, і лист уже стоїть цитатою в полі повідомлення, щоб ви відповіли під ним. Також нове: «Взяти людей» на картці повернень читає опис і сценарій карток, а не лише їхні лорбуки.',
    },
  },
  {
    id: 'new.world-builder',
    since: '4.174.0',
    help: 'world',
    keywords: { en: 'world builder saved world worlds tab overview fronts events deck cast deck lorebook conditions try it folder priority', uk: 'будівник світу збережений світ світи вкладка огляд фронти події колода колода людей лорбук умови спробувати тека пріоритет' },
    title: { en: 'Worlds: a place to build', uk: 'Світи: місце для побудови' },
    body: {
      en: 'A saved world now opens with the same tabs as a chat (Overview, World book, Places, Start, Backgrounds), so you can set up the DM, the events deck and the cast deck before any story. The World book has Fronts and Events lists you can write by hand, and each record can ask more of the lorebook scan (other words, a place, a time, stays on, priority, folder), with a Try it box.',
      uk: 'Збережений світ тепер відкривається з тими самими вкладками, що й чат (Огляд, Книга світу, Місця, Старт, Тла), тож Майстра, колоду подій і колоду людей можна налаштувати ще до історії. У Книзі світу є списки «Фронти» та «Події», які можна писати вручну, а кожен запис може більше просити в сканування лорбуку (інші слова, місце, час, лишається, пріоритет, тека) з вікном «Спробувати».',
    },
  },
  {
    id: 'new.lore-conditions',
    since: '4.168.0',
    help: 'world',
    keywords: { en: 'lorebook entry condition secondary keys add place location who is there time of day weather scene dashboard backup', uk: 'лорбук запис умова додаткові ключі місце локація хто присутній час доби погода сцена дашборд резервна копія' },
    title: { en: 'Lorebooks: more conditions', uk: 'Лорбуки: більше умов' },
    body: {
      en: 'An entry can now ask for several key rules at once (Only when…, Add condition) and fire only in a given scene (Only in this scene): a place the World knows, who is there, the time of day, the weather. Also: speaker filters now survive a backup restore.',
      uk: 'Запис тепер може вимагати кілька правил ключів одразу (Лише коли…, «Додати умову») і спрацьовувати лише в певній сцені («Лише в такій сцені»): місце, яке знає World, хто присутній, час доби, погода. Також: фільтри за мовцем тепер переживають відновлення з резервної копії.',
    },
  },
  {
    id: 'new.world-secrets',
    since: '4.167.0',
    help: 'world',
    keywords: { en: 'world dm secret threads hidden plot through-line mystery hint spoiler arcs chapters memory', uk: 'майстер світу дм секретні нитки прихований сюжет таємниця підказка спойлер арки розділи пам’ять' },
    title: { en: 'World DM: secret threads', uk: 'Майстер світу: секретні нитки' },
    body: {
      en: 'The DM can now keep up to three hidden through-lines and play them with events and quiet hints. Switch them on in the World panel, card Secret threads (levels above Chronicler); Show (spoilers) reveals them. Also: older chapters are sent as they are while they fit, an arc only when they do not.',
      uk: 'Майстер світу тепер може вести до трьох прихованих наскрізних ліній і розігрувати їх подіями та тихими підказками. Увімкніть у панелі World, картка «Секретні нитки» (рівні вище «Хроніст»); «Показати (спойлери)» відкриває їх. Також: старіші розділи надсилаються як є, поки вміщуються, а арка лише коли ні.',
    },
  },
  {
    id: 'new.profile-models',
    since: '4.162.0',
    help: 'characters',
    keywords: { en: 'profile fill empty models picture portrait read from picture appearance free write in chats switch', uk: 'профіль заповнити порожні моделі картинка портрет прочитати з картинки зовнішність вільний запис у чатах перемикач' },
    title: { en: 'Profile tab: Models panel and clearer buttons', uk: 'Вкладка «Профіль»: панель Моделей і зрозуміліші кнопки' },
    body: {
      en: 'Fill empty now sends the portrait only with the Appearance fields; everything else goes to the text model of the card. One Models panel holds the text model and the picture model, saved with the card. Each button says which model it uses, and every section switch is labelled "In chats".',
      uk: '«Заповнити порожні» тепер надсилає портрет лише з полями зовнішності, а решта йде до текстової моделі картки. Одна панель Моделей має текстову модель і модель для картинок, вони зберігаються з карткою. Під кожною кнопкою написано, яку модель вона бере, а кожен перемикач секції підписано «У чатах».',
    },
  },
  {
    id: 'new.world-fanservice',
    since: '4.155.0',
    help: 'world',
    keywords: { en: 'world dm fan-service fanservice comedy romcom ecchi lewd awkward situation repeat events', uk: 'майстер світу дм фансервіс комедія ромком еччі пікантне незграбне ситуація повтор події' },
    title: { en: 'World DM: Fan-service comedy, and events that do not repeat', uk: 'Майстер світу: Фансервіс-комедія і події без повторів' },
    body: {
      en: 'A new DM level, Fan-service comedy, brings light, teasing situation comedy made from the scene at hand. On every level the DM now only says what happens; how the characters take it comes from their cards and relations. It also remembers the last five events and sends a different kind of thing next.',
      uk: 'Новий рівень майстра, Фансервіс-комедія, приносить легку дражливу комедію ситуацій з того, що є в сцені. На всіх рівнях майстер тепер каже лише, що стається, а як це сприймуть персонажі, вирішують їхні картки й стосунки. Ще він пам’ятає п’ять останніх подій і наступного разу шле щось іншого роду.',
    },
  },
  {
    id: 'new.world-anime-breather',
    since: '4.154.0',
    help: 'world',
    keywords: { en: 'world dm anime fantasy awakening isekai magic storyteller director pause big event breather world intervenes dice tumble roll', uk: 'майстер світу дм аніме фентезі пробудження ісекай магія оповідач режисер пауза велика подія світ втручається кубики кидок' },
    title: { en: 'World DM: Anime fantasy, a pause after big events, rolling dice', uk: 'Майстер світу: Аніме-фентезі, пауза після великих подій, кубики, що котяться' },
    body: {
      en: 'A new DM level, Anime fantasy, lets the extraordinary into an ordinary story step by step: an omen, a sign, then a power wakes or another world calls. After a hard event or a large intrusion of the world, the next 4 replies now get no new one (Pause after a big event, in the DM sheet and a profile’s Options). What World intervenes means follows the level and is a profile block you can edit. Director is now called Storyteller. With Show under the reply on, the dice tumble above the message box when a reply is rolled for.',
      uk: 'Новий рівень майстра, Аніме-фентезі, крок за кроком впускає незвичайне у звичайну історію: прикмета, знак, а тоді прокидається сила або кличе інший світ. Після жорсткої події чи великого втручання світу наступні 4 відповіді тепер нової не отримують (Пауза після великої події, в аркуші майстра й у Options профілю). Що означає «Світ втручається», тепер залежить від рівня і є блоком профілю, який можна правити. Режисер тепер зветься Оповідач. Із увімкненим «Показувати під відповіддю» кубики котяться над полем вводу, коли для відповіді був кидок.',
    },
  },
  {
    id: 'new.direction-genres',
    since: '4.153.0',
    help: 'characters',
    keywords: { en: 'direction genre harem slice of life drama thriller detective steamy adventure horror beat template draft from the cards plan scene kinds', uk: 'режисура жанр гарем буденність драма трилер детектив гаряча романтика пригода хорор момент шаблон чернетка з карток план типи сцен' },
    title: { en: 'Direction: nine genres and a draft from the cards', uk: 'Режисура: дев’ять жанрів і чернетка з карток' },
    body: {
      en: 'The genre list in Direction now has nine entries: School rom-com, Harem, Slice of life, Drama, Thriller, Detective, Steamy romance, Adventure and Horror, each with three rules and its own scene kinds for the director. In the Plan tab, From the genre adds a ready-made beat, and Draft from the cards asks the director’s model, once, to read the members’ cards and suggest five to eight beats. They open as a card with a tick on each, and nothing is saved until you add them.',
      uk: 'Список жанрів у Режисурі тепер має дев’ять пунктів: Шкільна романтична комедія, Гарем, Буденність, Драма, Трилер, Детектив, Гаряча романтика, Пригода й Хорор; у кожного три правила й власні типи сцен для режисера. У вкладці Plan «З жанру» додає готовий момент, а «Чернетка з карток» один раз просить модель режисера прочитати картки учасників і запропонувати п’ять-вісім моментів. Вони відкриваються карткою з галочками, і нічого не зберігається, доки ви їх не додасте.',
    },
  },
  {
    id: 'new.direction-world-people',
    since: '4.152.0',
    help: 'characters',
    keywords: { en: 'direction world people npc beat rule who comes members either teacher rival bench note', uk: 'режисура світ люди нпс момент правило хто приходить учасники будь-хто вчитель суперник лава нотатка' },
    title: { en: 'Direction: people from the World', uk: 'Режисура: люди зі Світу' },
    body: {
      en: 'Beats and genre rules can now bring people the story already has, not only the group’s members. In the Plan tab a beat has a second group, People from the World. On a rule card, Who comes chooses Members (the default, nothing changes), World people or Either. The note tells the writing model who the person is in one sentence from their record, and the director is asked once whether they appeared. People the World keeps from coming back on their own are never picked by a rule.',
      uk: 'Моменти й правила жанру тепер можуть приводити людей, яких історія вже має, а не лише учасників групи. У вкладці Plan момент має другу групу, People from the World. На картці правила вибір Who comes дає Members (типово, нічого не змінюється), World people або Either. Нотатка каже моделі-письменнику, хто ця людина, одним реченням із її запису, а режисера один раз питають, чи вона з’явилась. Тих, кого Світ не повертає сам, правило ніколи не обирає.',
    },
  },
  {
    id: 'new.direction-plan',
    since: '4.151.0',
    help: 'characters',
    keywords: { en: 'direction plan beat beats stage direction scene change boundary wait fire now world return new scene', uk: 'режисура план момент моменти сценічна вказівка зміна сцени межа чекати запустити зараз світ повернення нова сцена' },
    title: { en: 'Direction: a plan of beats', uk: 'Режисура: план моментів' },
    body: {
      en: 'The Direction sheet has a new Plan tab. Write beats, things you want to happen (“Yuzu bursts in with news”), say who takes part and when: after some replies, when the scene is of a kind, when the story is at a place, or by hand. Beats go in order and wait up to 6 replies for a new place or a time jump so they do not cut into a moment; Fire now skips the wait. People coming back in World wait for a new scene too; the cast card has a switch, Wait for a new scene, to turn that off.',
      uk: 'У листі Direction з’явилася вкладка Plan. Запишіть моменти, які хочете побачити («Юзу вривається з новиною»), скажіть, хто бере участь і коли: через кілька відповідей, коли сцена певного виду, коли історія в певному місці або вручну. Моменти йдуть по черзі й чекають до 6 відповідей на нове місце чи стрибок у часі, щоб не різати сцену посередині; «Запустити зараз» пропускає очікування. Ті, хто повертається у Світі, теж чекають нової сцени; перемикач на картці каста це вимикає.',
    },
  },
  {
    id: 'new.direction-rules',
    since: '4.150.0',
    help: 'characters',
    keywords: { en: 'direction genre rules rom-com interrupted moment alone someone walks in fire now cooldown payoff dice 2d6 next note', uk: 'режисура жанр правила ром-ком перерваний момент наодинці хтось заходить запустити зараз перерва розв’язка кубики 2d6 нотатка' },
    title: { en: 'Direction: genre rules bring people in', uk: 'Режисура: правила жанру вводять людей у сцену' },
    body: {
      en: 'Direction can now follow a genre. Open Rules in the Direction bar and pick School rom-com: when you stay alone with one member for a few replies, someone walks in; when nobody is around, someone comes by; on a break a friend joins. Code decides by chance (a roll of two dice, a cooldown, a rest after a payoff), the next reply gets a short stage note, and a small line under the reply says whether they came. Fire now and Skip are in the sheet; the Log tab shows every roll. A chat starts with no genre, so nothing changes until you pick one.',
      uk: 'Режисура тепер може йти за жанром. Відкрийте Rules у плашці Direction і оберіть School rom-com: якщо ви кілька відповідей наодинці з одним учасником, хтось заходить; якщо нікого немає поруч, хтось заглядає; на перерві долучається друг. Рішення ухвалює код за випадком (кидок двох кубиків, перерва, відпочинок після розв’язки), наступна відповідь отримує коротку сценічну нотатку, а маленький рядок під відповіддю каже, чи прийшли. «Запустити зараз» і «Пропустити» — у листі; вкладка Log показує кожен кидок. Чат починається без жанру, тож нічого не змінюється, доки ви його не оберете.',
    },
  },
  {
    id: 'new.direction',
    since: '4.149.0',
    help: 'characters',
    keywords: { en: 'direction director group chat scene who is here present away lock only her return model bar log', uk: 'режисура режисер груповий чат сцена хто тут присутні відсутні фіксація тільки вона повернення модель плашка лог' },
    title: { en: 'Direction: who is in a group chat’s scene', uk: 'Режисура: хто в сцені групового чату' },
    body: {
      en: 'A group chat has a new bar under the members: Direction. After each reply a small director model reads the kind of scene and who is in it; members who are not there stop answering and stay out of the prompt as one line until the story brings them back. While it is off, a Direction: off chip stands in the members strip; switching it on there asks for the director’s model (one for all chats, no default). Each chat has its own switch. A member’s popover can hold the scene to her (Only her in the scene); Release the lock brings the others back on the next reply. New group chats start with it on once a model is picked.',
      uk: 'У груповому чаті з’явилася нова плашка під учасниками: Direction. Після кожної відповіді маленька модель-режисер визначає, що це за сцена і хто в ній; учасниці, яких там немає, перестають відповідати й лишаються в промпті одним рядком, доки історія їх не поверне. Поки її вимкнено, у смузі учасників стоїть чип «Режисура: вимкнено»; увімкнення там просить обрати модель режисера (одна на всі чати, без типової). Перемикач у кожного чату свій. У поповері учасниці можна залишити в сцені тільки її (Only her in the scene); Release the lock повертає інших у наступній відповіді. Нові групові чати починають з увімкненою режисурою, якщо модель обрано.',
    },
  },
  {
    id: 'new.group-picker',
    since: '4.149.0',
    help: 'characters',
    keywords: { en: 'new group picker members search favourites recent tags order editor start chat', uk: 'нова група вибір учасників пошук улюблені недавні теги порядок редактор почати чат' },
    title: { en: 'A new group opens its settings first', uk: 'Нова група спершу відкриває налаштування' },
    body: {
      en: 'New group is now a wide picker: search, All / Favourites / Recent, tags, sort, and a tray of the chosen members in speaking order. Next makes the group and opens its editor, not a chat: check how it plays, then press Start chat. A group’s tile and, in a group chat, the chat’s title open the same editor.',
      uk: 'New group тепер широкий вибір: пошук, Усі / Улюблені / Недавні, теги, сортування і лоток обраних у порядку мовлення. Next створює групу й відкриває її редактор, а не чат: перевірте, як вона грає, і натисніть Start chat. Плитка групи і, в груповому чаті, назва чату відкривають той самий редактор.',
    },
  },
  {
    id: 'new.growth-where',
    since: '4.148.0',
    help: 'characters',
    keywords: { en: 'how they changed growth portrait blocks where it acts story chats choose switch carries card memory', uk: 'як змінився персонаж портрет блоки де діє історія чати обрати перемикач що несе чат пам’ять картки' },
    title: { en: 'A character’s growth acts in its own story', uk: 'Зміни персонажа діють у своїй історії' },
    body: {
      en: 'A block of How they changed that an agent or Update from the story writes now acts in the story it came from: that chat and the chats that continue it, not in a fresh chat of the same character. Under each accepted block in the card’s Memory tab a button says where it acts; open it to choose Only this story or Every chat, and to switch the block on or off chat by chat. In a chat, What this chat carries has Growth blocks in this chat with one switch per block. Blocks you wrote and blocks from before this update still act in every chat.',
      uk: 'Блок «Як змінився персонаж», який пише агент або «Оновити з історії», тепер діє в історії, з якої він узявся: у цьому чаті й чатах, що його продовжують, а не в новому чаті того самого персонажа. Під кожним прийнятим блоком у вкладці Memory картки кнопка показує, де він діє; відкрийте її, щоб обрати «Лише ця історія» чи «Усі чати» і вмикати блок по чатах. У чаті «Що несе цей чат» має «Блоки у цьому чаті» з перемикачем на кожен блок. Ваші власні блоки й блоки з часів до цього оновлення діють у всіх чатах, як і раніше.',
    },
  },
  {
    id: 'new.stories-gone',
    since: '4.148.0',
    help: 'characters',
    keywords: { en: 'card memory stories removed litopys facts memory tab habits', uk: 'пам’ять картки історії прибрано літопис факти вкладка memory звички' },
    title: { en: 'The card’s Stories are gone', uk: 'Історії картки прибрано' },
    body: {
      en: 'The Stories block of a character card’s Memory tab is removed: Litopys already keeps the facts of a story per chat, and a chat that continues another brings them as its backstory. Stories you had saved stay in the card’s file but are no longer sent in any prompt. Habits and How they changed stay in the Memory tab, and a persona’s and a world’s memory are unchanged.',
      uk: 'Блок «Історії» у вкладці Memory картки персонажа прибрано: Літопис і так зберігає факти історії для кожного чату, а чат, що продовжує інший, отримує їх як передісторію. Історії, які ви вже зберегли, лишаються у файлі картки, але більше не йдуть у жоден промпт. Звички й «Як змінився персонаж» лишаються у вкладці Memory, а пам’ять персони й світу без змін.',
    },
  },
  {
    id: 'new.clock-edit',
    since: '4.147.0',
    target: 'dash.clock',
    open: { view: 'chat', panel: 'dashboard' },
    help: 'story',
    keywords: { en: 'story clock time day wrong shifted edit by hand pencil dashboard sensor', uk: 'годинник історії час день неправильний збився виправити вручну олівець дашборд сенсор' },
    title: { en: 'Fix the story clock by hand', uk: 'Час історії можна виправити вручну' },
    body: {
      en: 'When the Dashboard drifts to a wrong time, tap the pencil next to the date: the top of the popover sets the time and the day. The next reply is written against what you set, and the clock goes on from there by itself; it takes a new time only when your own line states one. "Automatic again" drops the mark and keeps the value.',
      uk: 'Якщо Дашборд збився на неправильний час, торкніться олівця біля дати: угорі віконця задаються час і день. Наступна відповідь пишеться відносно того, що ви задали, а годинник далі йде сам; новий час він бере лише тоді, коли його називає ваш власний рядок. «Знову автоматично» знімає позначку й лишає значення.',
    },
  },
  {
    id: 'new.fold-facts',
    since: '4.146.0',
    target: 'lit.settings',
    open: { view: 'litopys' },
    help: 'story',
    keywords: { en: 'fold small facts tidy consolidate merge compact litopys memory', uk: 'згортати дрібні факти впорядкування злиття стиснути літопис памʼять' },
    title: { en: 'Fold small facts', uk: 'Згортати дрібні факти' },
    body: {
      en: 'Library → Litopys settings → Changes to facts has a new switch, off by default: tidying may fold several small everyday facts about one person into one shorter fact that keeps their details, and each fold waits for your yes. Tidying now also rewrites a plan that came true as what happened instead of offering to retire it.',
      uk: 'Бібліотека → налаштування Літопису → «Зміни фактів» має новий перемикач, типово вимкнений: упорядкування може згорнути кілька дрібних побутових фактів про одну людину в один коротший факт, що зберігає їхні деталі, і кожна згортка чекає вашого «так». Також план, що здійснився, тепер переписується як те, що сталося, а не пропонується до вилучення.',
    },
  },
  {
    id: 'new.dm-rail',
    since: '4.145.0',
    target: 'nav.hub.setup',
    open: { view: 'home' },
    help: 'world',
    keywords: { en: 'dm game master rail world levels profiles memory proposals mask', uk: 'дм майстер гри панель світ рівні профілі пам’ять пропозиції маска' },
    title: { en: 'Game Master in Game setup', uk: 'Ведучий у налаштуваннях гри' },
    body: {
      en: 'Open Game setup and choose Game Master to review profiles, rules and Memory proposals. On a phone, find Game Master in All sections.',
      uk: 'У налаштуваннях гри відкрийте ведучого, щоб переглянути профілі, правила й пропозиції пам’яті. На телефоні ведучий є у списку всіх розділів.',
    },
  },
  {
    id: 'new.backstage',
    since: '4.144.0',
    target: 'chat.backstage',
    open: { view: 'chat', narrowPanel: 'chat-menu' },
    keywords: { en: 'backstage curtain card preset lorebook library world dashboard settings maker tone', uk: 'за лаштунками завіса картка пресет лорбук бібліотека світ дашборд налаштування тон' },
    title: { en: 'Set up: what makes the story', uk: 'Налаштувати: з чого зроблена історія' },
    body: {
      en: 'Chat header → Set up (on a phone: Menu → Set up) opens, over the chat, the places that make this story: the card, the preset, its lorebooks and the Dashboard settings, plus Customize layout. What fired, Memory and World are under Story. Close the drawer and you are on the same message. Drawers of the maker’s side now wear a small Backstage chip and a slightly different tone.',
      uk: 'Шапка чату → «Налаштувати» (на телефоні: Меню → «Налаштувати») відкриває поверх чату місця, з яких зроблена ця історія: картку, пресет, його лорбуки й налаштування панелі, а також «Налаштувати макет». «Що спрацювало», «Пам’ять» і «Світ» — у меню «Історія». Закрийте шухляду — і ви на тому самому повідомленні. Шухляди з боку творця тепер мають маленький значок Backstage і трохи інший тон.',
    },
  },
  {
    id: 'new.meanwhile',
    since: '4.143.0',
    help: 'world',
    keywords: { en: 'meanwhile life off screen people away events secrets who knows rumours journal tools test version', uk: 'тим часом життя за кадром люди поза сценою події таємниці хто знає журнал вікно світу тестова версія' },
    title: { en: 'Meanwhile: life off screen, and who knows what', uk: 'Тим часом: життя за кадром і хто що знає' },
    body: {
      en: 'A test version, off by default: open Story > Meanwhile in the chat and switch it on. When a scene ends or hours of story pass, people who are not in the scene act, and only they and their witnesses know it; the events reach replies as memory and show in the Dashboard journal as its window allows. The Library has a new Who knows tab: a map of secrets and who knows them.',
      uk: 'Тестова версія, типово вимкнена: у чаті відкрийте «Історія» > «Тим часом» і ввімкніть. Коли сцена закінчується або минають години історії, люди поза сценою діють, і знають про це лише вони та свідки; події потрапляють у відповіді як пам’ять і показуються в журналі дашборда так, як дозволяє вікно. У Бібліотеці є нова вкладка «Хто знає»: мапа таємниць і того, хто їх знає.',
    },
  },
  {
    id: 'new.places-map-levels',
    since: '4.142.0',
    help: 'world',
    keywords: { en: 'places map levels several maps country city dungeon scale hours days taxi metro draw map image model spread places story is here mark road event', uk: 'мапа місць рівні кілька мап країна місто підземелля масштаб години дні таксі метро намалювати мапу модель зображень розкласти місця історія тут позначка подія дороги' },
    title: { en: 'Several maps, and drawing a map', uk: 'Кілька мап і малювання мапи' },
    body: {
      en: 'A chat can now have several maps (a country, a city, a dungeon), each with its own picture, places and roads: open the places map, then the gear and Maps of this chat (Settings > Chat behaviour has a button for the same list). The scale sets the trip time (minutes, hours or days), and travel gains taxi and metro. The gear can also draw a map with your image model, spread the places over the picture, and a place’s menu can mark by hand where the story is.',
      uk: 'У чаті тепер може бути кілька мап (країна, місто, підземелля), кожна зі своєю картинкою, місцями й дорогами: відкрийте мапу місць, потім шестірню й «Карти цього чату» (той самий список відкриває кнопка в Налаштуваннях, розділ «Поведінка чату»). Масштаб визначає час подорожі (хвилини, години чи дні), а ще з’явилися таксі й метро. Шестірня також малює мапу вашою моделлю зображень і розкладає місця по картинці, а в меню місця можна вручну позначити, де зараз історія.',
    },
  },
  {
    id: 'new.voice-speakers',
    since: '4.141.0',
    help: 'characters',
    keywords: { en: 'voice colors colours dialogue speaker she he pronoun quote term unknown character who speaks why switch narrator group', uk: 'кольори голосів діалог мовець вона він займенник цитата невідомий персонаж хто говорить чому перемикач оповідач група' },
    title: { en: 'Dialogue colors find their speaker', uk: 'Кольори діалогу краще знаходять мовця' },
    body: {
      en: 'In a chat with voice colors, a line now takes the color of whoever speaks it: the name that opens it, a name beside a speech verb, or a “she” or “he” that points at the one character of that gender named earlier. A speaker the chat does not list gets a color of their own, and a short quoted word inside a sentence is no longer painted as speech. To see why a line got its color, turn on “Show who speaks and why” in the chat menu, Voice colors.',
      uk: 'У чаті з кольорами голосів репліка тепер бере колір того, хто її каже: ім’я на початку, ім’я біля дієслова мовлення або «вона»/«він», що вказує на єдиного персонажа цієї статі, названого раніше. Мовець, якого немає в списку чату, дістає власний колір, а коротке слово в лапках усередині речення більше не фарбується як мова. Щоб побачити, чому репліка має такий колір, увімкніть «Показувати, хто говорить і чому» в меню чату, Кольори голосів.',
    },
  },
  {
    id: 'new.places-map',
    since: '4.140.0',
    help: 'world',
    keywords: { en: 'places map world dm roads travel icons ready maps gallery picture rename lock road event minutes street remove retire gone hide add missing place', uk: 'мапа місць world dm дороги подорож іконки готові мапи галерея картинка перейменувати замок подія в дорозі хвилини вулиця прибрати вивести сховати додати місце' },
    title: { en: 'The places map', uk: 'Мапа місць' },
    body: {
      en: 'When a chat has places in its World book, a round map button appears at the bottom left of the chat. The map shows the places as painted icons on a ready plan, draws the roads the story walked (or ones you draw), and a tap on a place lets you rename it on the map, change its icon, take it out of the story when it is gone for good, or go there: your move goes into the chat with a hidden instruction for the reply. Everything is free of model calls unless you press Ask the model.',
      uk: 'Коли в книзі World чату є місця, унизу зліва в чаті з’являється кругла кнопка мапи. Мапа показує місця намальованими іконками на готовому плані, малює дороги, якими йшла історія (або ті, що ви провели), а дотик до місця дозволяє перейменувати його на мапі, змінити іконку, вивести з історії, коли його більше не буде, чи піти туди: ваш хід іде в чат із прихованою вказівкою для відповіді. Без вашого натискання «Спитати модель» жодних викликів моделі немає.',
    },
  },
  {
    id: 'new.sprite-windows',
    since: '4.139.0',
    help: 'characters',
    keywords: { en: 'sprite windows several characters group narrator visual novel transparent row grid behind text strip waist up gear', uk: 'вікна спрайтів кілька персонажів група оповідач візуальна новела прозорий рядом сітка позаду тексту смуга по пояс шестірня' },
    title: { en: 'Sprite windows: several characters at once', uk: 'Вікна спрайтів: кілька персонажів разом' },
    body: {
      en: 'A chat can show up to 8 sprite windows, one character each: whoever speaks, the next person in the scene or one named character. Press the gear on a sprite to add windows, make them transparent, or put them behind the text or in a strip under it.',
      uk: 'У чаті може бути до 8 вікон спрайтів, у кожному один персонаж: той, хто говорить, наступний у сцені або названий. Натисніть шестірню на спрайті, щоб додати вікна, зробити їх прозорими або поставити позаду тексту чи в смузі під ним.',
    },
  },
  {
    id: 'new.gone-swipes',
    since: '4.136.0',
    help: 'world',
    keywords: { en: 'dead killed gone for good retire npc lorebook card entry muted deck cards members swipe swiped events story rule reply model tell the reply model too kept on purpose pinned', uk: 'мертвий вбитий пішов назавжди у минуле нпс лорбук запис картки приглушено колода карти учасники свайп змахнуті події правило про сюжет модель відповідей казати й моделі відповідей залишене навмисно закріплене' },
    title: { en: 'Gone for good means gone, and the DM learns from swiped events', uk: 'Хто пішов назавжди, той пішов, а ДМ вчиться зі змахнутих подій' },
    body: {
      en: 'When the DM or you retire someone who died or left for good, the event and cast cards tied to them are dropped, they leave their groups, and a card lorebook entry about them is muted in this chat, so the story stops treating them as alive. The record’s card lists what went with them; Bring back undoes the groups and the mute. Swipe away the reply that carried a DM event twice and the event is dropped; after three such events Memory proposes a rule about the story, which the reply model also reads while "Tell the reply model too" is on. Records you pin, write or bring back are shown to the DM as examples of what you want.',
      uk: 'Коли ДМ або ви переводите в минуле когось, хто загинув чи пішов назавжди, карти подій і колоди, прив’язані до нього, прибираються, він виходить із груп, а запис про нього в лорбуці картки в цьому чаті приглушено, тож історія більше не вважає його живим. Картка запису показує, що пішло разом із ним; «Повернути» скасовує групи й приглушення. Двічі змахніть відповідь із подією ДМ-а, і подію буде прибрано; після трьох таких подій «Пам’ять» пропонує правило про сюжет, яке читає й модель відповідей, поки ввімкнено «Казати й моделі відповідей». Записи, які ви закріплюєте, пишете чи повертаєте, ДМ бачить як приклади того, що вам потрібно.',
    },
  },
  {
    id: 'new.dm-memory',
    since: '4.135.0',
    help: 'world',
    keywords: { en: 'dm memory learn learned rules proposals memory tab things reason delete rewrite shorter suggest rule words all chats this chat reset remembered names', uk: 'пам’ять дм навчання правила пропозиції вкладка речі причина видалення переписати коротше запропонувати правило слова усі чати цей чат скинути запам’ятані імена' },
    title: { en: 'The DM learns what you do not want, and asks first', uk: 'ДМ вчиться тому, чого ви не хочете, і питає' },
    body: {
      en: 'The Profiles tab is now DM, and it starts with Memory. When you delete or rewrite many of the records the DM wrote, Memory shows a proposal with the evidence and three answers: this chat, all chats or no. Code raises it, no model is called, and the answer changes one exact setting: whether the DM writes things (all, only with a reason, none), how long a record may be, or how often people come back. For people, places and groups a small model call writes one rule in words for you to accept; Suggest a rule from my edits asks for one by hand. The DM reads your rules as a short block in its input, and a rule for all chats asks twice. Nothing changes until you answer, and everything can be removed or reset in Memory.',
      uk: 'Вкладка «Профілі» тепер «ДМ» і починається з «Пам’яті». Коли ви видаляєте чи переписуєте багато записів, які написав ДМ, у «Пам’яті» з’являється пропозиція з доказами й трьома відповідями: цей чат, усі чати або ні. Її піднімає код, модель не викликається, а відповідь міняє одне точне налаштування: чи пише ДМ речі (усі, лише з причиною, жодних), якою може бути довжина запису або як часто повертаються люди. Для людей, місць і груп малий виклик моделі пише одне правило словами, яке ви приймаєте; «Запропонувати правило за моїми правками» просить його вручну. ДМ читає ваші правила як короткий блок у своїх вхідних даних, а правило для всіх чатів питає двічі. Нічого не змінюється, доки ви не відповісте, і все можна прибрати чи скинути в «Пам’яті».',
    },
  },
  {
    id: 'new.cast-deck',
    since: '4.134.0',
    help: 'world',
    keywords: { en: 'cast deck new people cards faction tie want refill start draw world dm npc strangers enter story show the cards', uk: 'колода людей нові люди картки фракція зв’язок бажання поповнення старт витягнення світ dm нпс незнайомці входять в історію показати картки' },
    title: { en: 'New people from a cast deck', uk: 'Нові люди з колоди' },
    body: {
      en: 'The world can now bring in people the story has not met. Each card of the cast deck names a faction, one person who already exists that the newcomer is tied to, what they want, and a short description. When nobody on the bench is due and the story has been quiet for a while, the DM picks a card and the writing model brings that person in through their tie. World sheet, "Cast deck": the switch, how many cards are left, "Add new people now" and a log of every draw. The cards are in the world book, under the chip "Cast deck", behind "Show the cards" because they spoil what is coming. A Start can write the deck too, and it refills itself when fewer than 3 cards are left.',
      uk: 'Світ тепер може вводити людей, яких історія ще не зустріла. Кожна картка колоди називає фракцію, одну людину, що вже є і з якою пов’язаний новачок, чого він хоче, і короткий опис. Коли на лавці нікому йти і історія досить довго мовчала, майстер бере картку, а модель-автор вводить цю людину через її зв’язок. Аркуш World, «Колода людей»: перемикач, скільки карток лишилось, «Додати нових людей зараз» і журнал кожного витягнення. Самі картки лежать у книзі світу під чипом «Колода людей», за кнопкою «Показати картки», бо вони видають, що буде далі. Колоду може написати й Старт, а коли лишається менше 3 карток, вона поповнюється сама.',
    },
  },
  {
    id: 'new.book',
    since: '4.133.0',
    help: 'world',
    keywords: { en: 'world book tiles people places factions things archive tidy up tidying clean litter old notes facts litopys reason clue hidden promise tidy now log', uk: 'книга світу плитки люди місця фракції речі архів прибирання чистка сміття старі нотатки факти літопис причина підказка схована обіцянка прибрати зараз журнал' },
    title: { en: 'The world book tidies itself', uk: 'Книга світу сама прибирається' },
    body: {
      en: 'The chat\'s World panel has tiles for People, Places, Factions and Things: press one to open the world book at that type, with a search over names, keys and text. Every 10 replies a thing the story stopped naming goes to the Archive (a clue, a hidden thing and a promise stay) and comes back when it is named again. "Tidying the book" in the same panel has the switch, "Tidy now" and a log of every archive and wake. Facts are no longer records: old notes show a banner, and each can be folded into a place or faction or moved to the Litopys.',
      uk: 'В аркуші World чату тепер є плитки Люди, Місця, Фракції й Речі: натисніть одну, щоб відкрити книгу світу на цьому типі, із пошуком за назвою, ключами й текстом. Кожні 10 відповідей річ, яку історія перестала називати, іде в Архів (підказка, схована річ і обіцянка лишаються) і повертається, коли її назвуть знову. «Прибирання книги» в тому ж аркуші має перемикач, «Прибрати зараз» і журнал кожної архівації та повернення. Факти більше не записи: старі нотатки показують банер, і кожну можна додати до місця чи фракції або перенести в Літопис.',
    },
  },
  {
    id: 'new.outfit-edit',
    since: '4.132.0',
    help: 'story',
    keywords: { en: 'dashboard outfit things clothes wearing holding remove delete correct rename wrong duplicate pencil edit by hand slot wet torn open', uk: 'дашборд панель одяг речі одягнено у руках прибрати видалити виправити перейменувати помилка дубль олівець вручну слот мокре порване розстебнуте' },
    title: { en: 'Correct the outfit by hand', uk: 'Виправте одяг вручну' },
    body: {
      en: 'The Dashboard kept a skirt that is long off, or listed one top twice? Press the pencil in the header of "Outfit and things": the bin removes a thing (with Undo), pressing a name corrects it, and under a worn thing you pick its slot and mark it wet, torn or open. The story text is not changed, and the next replies go on from the corrected list.',
      uk: 'Панель досі показує давно зняту спідницю або двічі той самий топ? Натисніть олівець у заголовку «Одяг і речі»: кошик прибирає річ (зі «Скасувати»), натиск на назву дає її виправити, а під одягнутою річчю можна вибрати її слот і позначити мокрою, порваною чи розстебнутою. Текст історії не змінюється, а наступні відповіді йдуть уже від виправленого списку.',
    },
  },
  {
    id: 'new.cast',
    since: '4.131.0',
    help: 'world',
    keywords: { en: 'people coming back friend away silent comes back lorebook people bench cast world dm relation weight entrance dice mark under reply frequency', uk: 'люди повертаються друг не було мовчить повертається люди з лорбука лавка cast світ dm стосунок вага поява кубик позначка під відповіддю частота' },
    title: { en: 'People who have been away come back', uk: 'Люди, яких довго не було, повертаються' },
    body: {
      en: 'A best friend from a lorebook no longer stays out of the story for a hundred messages. The World DM counts how long someone has been away and, past a threshold, tells the model that they come into the next reply: a message, a call or a visit, as big as a hidden 2d6 roll says. World sheet, "People coming back": how often (Normal by default), the bench with each person\'s silence, a log, and "Take people from the cards\' lorebooks". Switch on "Show under the reply" to see who came, why and how the dice fell.',
      uk: 'Найкращий друг із лорбука більше не мовчить у історії по сто повідомлень. World DM рахує, скільки людини не було, і після порогу каже моделі, що вона заходить у наступну відповідь: повідомленням, дзвінком чи візитом, настільки великим, як покаже прихований кидок 2d6. Аркуш World, «Люди, що повертаються»: як часто (за замовчуванням Звичайно), лавка з тишею кожного, журнал і «Взяти людей з лорбуків карток». Увімкніть «Показувати під відповіддю», щоб бачити, хто прийшов, чому і як випав кубик.',
    },
  },
  {
    id: 'new.secrets',
    since: '4.128.0',
    help: 'world',
    keywords: { en: 'secret lorebook entry cover hidden identity disguise artifact who knows reveal suspect suspicion kept secret remote text call leak', uk: 'таємниця секрет запис лорбука прикриття прихована особа маскування артефакт хто знає розкриття підозра підозрює тримає в таємниці на відстані повідомлення дзвінок витік' },
    title: { en: 'Secrets that stay secret', uk: 'Таємниці, що лишаються таємницями' },
    body: {
      en: 'A lorebook entry can be secret (the entry\'s new "Secret" fold): who knows it, what everyone else sees, and the words that give it away. A character who does not know gets the cover text. Litopys facts can say who only suspects them. And when someone is in touch by text or a call, the model is told what reached them, so a wish you said aloud stays yours.',
      uk: 'Запис лорбука може бути таємним (новий блок «Таємниця» у записі): хто його знає, що бачать інші, і слова, що видають правду. Персонаж, який не знає, отримує текст-прикриття. Факти Літопису можуть казати, хто лише підозрює. А коли хтось на зв’язку повідомленнями чи дзвінком, модель знає, що саме до нього дійшло, тож бажання, сказане вголос на самоті, лишається вашим.',
    },
  },
  {
    id: 'new.clock-follows',
    since: '4.122.0',
    help: 'story',
    keywords: { en: 'clock time dashboard half an hour later next day next morning hours minutes date day jump skip time running scene line', uk: 'годинник час дашборд через півгодини наступного дня наступного ранку години хвилини дата день стрибок перемотка рядок сцени' },
    title: { en: 'The clock follows what you write', uk: 'Годинник слідує за тим, що ви пишете' },
    body: {
      en: 'Write time as you would tell it ("half an hour later", "the next day, 9:30", "three days later") and the Dashboard clock moves with it, in the very next reply too. The previous time sits small above the new one ("12:51 → 12:56"), and the model is told how far it moved.',
      uk: 'Пишіть час так, як ви б його розповіли («через півгодини», «наступного дня о 9:30», «через три дні»), і годинник дашборда рухається разом із ним, уже в наступній відповіді. Попередній час маленький стоїть над новим («12:51 → 12:56»), а модель знає, наскільки він зсунувся.',
    },
  },
  {
    id: 'new.group-dynamics',
    since: '4.121.0',
    help: 'characters',
    keywords: { en: 'group chat interrupt interruptions own goals refuse object voice speech habits sample lines quiet members spotlight narrator', uk: 'група груповий чат перебивання власні цілі відмова голос манера мови приклади реплік мовчазні учасники narrator' },
    title: { en: 'Groups: interruptions, own goals, voices', uk: 'Групи: перебивання, власні цілі, голоси' },
    body: {
      en: 'Group editor, Turns tab, "How they talk": Interruptions (members cut in and talk over each other), Own goals (members object or refuse when a plan goes against who they are) and Draw in quiet members. Off, Can or Should: Can allows it when it fits, Should expects it; if every reply becomes an argument, go back to Can. New groups start with Can; older groups keep everything off. The Turns button above a group chat changes it for that chat only. On the Members tab, "In this group" now has a voice per member: up to two speech habits and five sample lines.',
      uk: 'Редактор групи, вкладка Turns, «Як вони розмовляють»: «Перебивання» (учасники вриваються й говорять одночасно), «Власні цілі» (учасники заперечують або відмовляються, коли план суперечить їхній вдачі) і «Залучати мовчазних». «Вимк.», «Можуть» або «Мають»: «Можуть» дозволяє, коли пасує, «Мають» очікує цього; якщо кожна відповідь стає суперечкою, поверніть «Можуть». Нові групи починають із «Можуть»; старі лишають усе вимкненим. Кнопка Turns у чаті змінює це для одного чату. На вкладці Members у «У цій групі» тепер є голос учасника: до двох манер мови й п’яти прикладів реплік.',
    },
  },
  {
    id: 'new.agent-offer',
    since: '4.138.0',
    help: 'canvas',
    keywords: { en: 'agents offer new chat step ready agents suggested cost batch reminder portrait update from the story', uk: 'агенти пропозиція новий чат крок готові агенти рекомендовані вартість пакет нагадування портрет оновити з історії' },
    title: { en: 'Ready agents when a chat starts', uk: 'Готові агенти під час старту чату' },
    body: {
      en: 'The step before a new chat has, under Style of replies, a fold Agents (optional). Each ready agent shows what it reads, what it can change or show and what it costs per reply; nothing is on until you turn it on, and Start installs and allows only what you chose. In a character card, Memory tab, the portrait has an Update from the story button that proposes up to four blocks, and an option to remind near the newest message.',
      uk: 'У кроці перед новим чатом, у «Стиль відповідей», є блок «Агенти (за бажанням)». Кожен готовий агент показує, що читає, що може змінити чи показати і скільки коштує на відповідь; нічого не ввімкнено, доки ви не ввімкнете, а «Почати» встановлює й дозволяє лише обране. У картці персонажа, вкладка Memory, портрет має кнопку «Оновити з історії», яка пропонує до чотирьох блоків, і опцію нагадування біля найновішого повідомлення.',
    },
  },
  {
    id: 'new.ready-agents',
    since: '4.120.0',
    help: 'canvas',
    keywords: { en: 'ready agents repetition guard canon guard ledger repeats phrases contradiction continuity numbers money gold days countdown table', uk: 'готові агенти повтори фрази суперечність канон безперервність числа гроші золото дні відлік таблиця' },
    title: { en: 'Three new ready agents: repeats, canon, numbers', uk: 'Три нових готових агенти: повтори, канон, числа' },
    body: {
      en: 'Agents, New agent, Start from a ready agent now has three more. Repetition guard (no model call) finds phrases the character keeps reusing and tells the next reply to avoid them. Canon guard checks every third reply against the card and the Litopys facts and leaves a note and a button that puts the correction in your message box. Ledger keeps money, stock, daily income and countdowns in a floating table; fix a number by writing (ledger: gold = 500) in your message. Each one asks for its permissions first and shows its cost.',
      uk: 'У Agents, New agent, Start from a ready agent з’явилося ще три. Repetition guard (без виклику моделі) знаходить фрази, які персонаж повторює, і просить наступну відповідь їх уникати. Canon guard кожну третю відповідь звіряє з карткою та фактами Litopys і лишає нотатку та кнопку, що кладе виправлення у ваше поле повідомлення. Ledger веде гроші, запаси, щоденний дохід і відліки в плаваючій таблиці; число виправляєте рядком (ledger: gold = 500) у повідомленні. Кожен спершу питає дозволи й показує свою вартість.',
    },
  },
  {
    id: 'new.growth',
    since: '4.119.0',
    help: 'story',
    keywords: { en: 'how they changed growth portrait character development card memory agent arc evolve blocks personality relationships', uk: 'як змінився персонаж розвиток портрет арка пам’ять картки агент блоки характер стосунки' },
    title: { en: 'A character who grows with the story', uk: 'Персонаж, що росте разом з історією' },
    body: {
      en: 'Open a character card, Memory tab: How they changed is a living portrait written in blocks, one for the parts of a character that a story can change (personality, relationships, goals...) and for what came out along the way. Start the ready agent Character growth (Agents, Start from a ready agent) and it proposes a block now and then; nothing is used until you accept it. Accepted blocks go into every chat of that character and win over the card text where they differ. You set how many tokens it may use.',
      uk: 'Відкрийте картку персонажа, вкладка Memory: «Як змінився персонаж» це живий портрет блоками, окремо для частин, які історія може змінити (характер, стосунки, цілі...), і для того, що відкрилося по дорозі. Запустіть готового агента Character growth (Agents, Start from a ready agent), і він час від часу пропонує блок; нічого не діє, поки ви не приймете. Прийняті блоки йдуть у кожен чат цього персонажа й перемагають текст картки там, де вони розходяться. Скільки токенів на це відводити, ви задаєте самі.',
    },
  },
  {
    id: 'new.stage-directions',
    since: '4.111.0',
    target: 'composer.options',
    open: { view: 'chat' },
    help: 'chat',
    keywords: { en: 'stage direction directions double brackets ooc out of character instruction note to the model this reply only', uk: 'ремарка ремарки подвійні дужки поза грою інструкція нотатка для моделі лише ця відповідь' },
    title: { en: 'Stage directions: tell the model, not the character', uk: 'Ремарки: кажіть моделі, а не персонажу' },
    body: {
      en: 'Put text in [[double brackets]] inside your message and it goes to the model as an instruction for that one reply, not as something you said. The + menu has Stage direction to type the brackets for you. The direction shows as a chip under your message; the x takes it off.',
      uk: 'Візьміть текст у [[подвійні дужки]] у своєму повідомленні, і він піде в модель як інструкція для цієї однієї відповіді, а не як ваші слова. У меню + є «Ремарка», яка сама ставить дужки. Під повідомленням ремарка видна плашкою; хрестик її прибирає.',
    },
  },
  {
    id: 'new.auto-scenes',
    since: '4.108.0',
    help: 'story',
    keywords: { en: 'look for scenes by itself automatic scenes suggest worker switch chat settings litopys record scenes card', uk: 'шукати сцени самому автоматично сцени запропонувати воркер перемикач налаштування чату літопис запис картка сцени' },
    title: { en: 'Let Litopys look for scenes by itself', uk: 'Нехай Літопис сам шукає сцени' },
    body: {
      en: 'In a chat where the characters never move, turn on "Look for scenes by itself" in the Scenes card of the chat\'s record. Once 20 messages sit in no scene, the worker asks the model where the story turns and leaves the list in the card for you to review. Nothing is saved until you do it. Off by default.',
      uk: 'У чаті, де герої не рухаються, увімкніть «Шукати сцени самому» в картці «Сцени» запису чату. Коли поза сценами 20 повідомлень, воркер сам питає модель, де історія повертає, і лишає список у картці, щоб ви його переглянули. Нічого не зберігається, поки ви цього не зробите. За замовчуванням вимкнено.',
    },
  },
  {
    id: 'new.suggest-scenes',
    since: '4.107.0',
    help: 'story',
    keywords: { en: 'suggest scenes close scene chapter litopys library record scenes card manual pick messages story turns characters stay', uk: 'запропонувати сцени закрити сцену розділ літопис бібліотека запис картка сцени вручну вибір повідомлень історія повертає герої' },
    title: { en: 'Close scenes: let the model suggest them', uk: 'Закривайте сцени: нехай модель запропонує' },
    body: {
      en: 'If your characters stay in one place, the record sees no scene to close. Open the chat\'s record in the Library: the new Scenes card says how many messages are in no scene, and Suggest scenes asks the model where the story turns. Tick the ones to keep and save them; each becomes a chapter. Pick by hand is now a list of messages: tap the first and the last.',
      uk: 'Якщо герої лишаються на одному місці, запис не бачить сцени, яку можна закрити. Відкрийте запис чату в Бібліотеці: нова картка «Сцени» каже, скільки повідомлень поза сценами, а «Запропонувати сцени» питає модель, де історія повертає. Позначте потрібні й збережіть: кожна стане розділом. Ручний вибір тепер список повідомлень: торкніться першого й останнього.',
    },
  },
  {
    id: 'new.deep-memory',
    since: '4.101.0',
    help: 'story',
    keywords: { en: 'deep memory archive archived chats word for word verbatim earlier chats detail forgot fired quote', uk: 'глибока пам’ять архів архівні чати дослівно слово в слово попередні чати деталь забула спрацювало цитата' },
    title: { en: 'Details from old chats come back', uk: 'Деталі зі старих чатів повертаються' },
    body: {
      en: 'When a new chat continues an earlier one, the earlier chat goes to the Archive and is indexed at once. Now, when what is being said shares rare words with an old passage, one or two original passages (a cloak\'s colour, an exact promise) are added to the prompt. It is on by default and costs no model call; switch it off in the Library, Litopys settings, In the prompt. What fired, Whole chat, counts in how many replies it helped.',
      uk: 'Коли новий чат продовжує попередній, той іде в Архів і одразу індексується. Тепер, коли сказане ділить рідкісні слова зі старим уривком, до промпту додаються один-два оригінальні уривки (колір плаща, точна обіцянка). Увімкнено за замовчуванням, без виклику моделі; вимкнути можна у Бібліотеці, налаштуваннях Літопису, блок In the prompt. «Що спрацювало», Whole chat, рахує, у скількох відповідях це допомогло.',
    },
  },
  {
    id: 'new.long-story',
    since: '4.100.0',
    help: 'story',
    keywords: { en: 'long story many chats chain far backstory turning points older chats condensed memory continue earlier', uk: 'довга історія багато чатів ланцюг далека передісторія поворотні моменти старші чати стисло пам’ять продовжити попередній' },
    title: { en: 'A long story keeps its beginning', uk: 'Довга історія пам’ятає свій початок' },
    body: {
      en: 'A story of many chats no longer forgets its first chats: the three nearest are read whole, every older one comes in as one condensed part. Events the story turns on are kept almost word for word in the new Turning points tab (Library, Litopys). The share for the far chats and how many turning points show are in Litopys settings, In the prompt. The Data Bank books of an earlier chat now reach the whole chain.',
      uk: 'Історія з багатьох чатів більше не забуває перші чати: три найближчі читаються цілком, кожен старший іде одним стисненим блоком. Події, на яких історія повертає, зберігаються майже дослівно в новій вкладці Поворотні моменти (Бібліотека, Літопис). Частка для далеких чатів і скільки поворотних моментів показувати налаштовуються в Litopys, «У промпті». Книги Data Bank з попереднього чату тепер доходять до всього ланцюга.',
    },
  },
  {
    id: 'new.archive',
    since: '4.99.0',
    help: 'story',
    keywords: { en: 'archive archived finished story read only chats list long chat continue earlier memory', uk: 'архів архівний завершена історія лише читання чати список довгий чат продовжити попередній пам’ять' },
    title: { en: 'Archive a finished story', uk: 'Архів для завершеної історії' },
    body: {
      en: 'Press Archive in a chat panel (Chats) to move a finished story out of the list. It stays readable, keeps its memory, and you can Unarchive it any time. When a new chat continues a chat, the earlier one goes to the Archive by itself; that switch is in the Library, Litopys settings.',
      uk: 'Натисніть В архів на панелі чату (розділ Chats), щоб прибрати завершену історію зі списку. Вона лишається доступною для читання, зберігає пам’ять, а розархівувати можна будь-коли. Коли новий чат продовжує чат, попередній іде в Архів сам; цей перемикач у Бібліотеці, налаштуваннях Літопису.',
    },
  },
  {
    id: 'help.faction-groups',
    since: '4.98.0',
    help: 'story',
    keywords: { en: 'group groups faction guild tag members known to memory fact secret who knows', uk: 'група групи фракція гільдія тег учасники відомо пам’ять факт секрет хто знає' },
    title: { en: 'A fact known to a whole group', uk: 'Факт, відомий цілій групі' },
    body: {
      en: 'A memory fact can be known to a whole group, for example a guild. Give each card of the group a tag written group: Guild of Ravens (or faction: Guild of Ravens), or list Members on a Group or Place record in the World book. Then type group: Guild of Ravens in the Known to field of the fact: every member in the scene knows it, the others do not.',
      uk: 'Факт пам’яті може бути відомий цілій групі, наприклад гільдії. Додайте кожній картці групи тег group: Гільдія Воронів (або faction: Гільдія Воронів) чи вкажіть Members у записі Group або Place у World book. Потім у полі Known to факту введіть group: Гільдія Воронів: його знають усі учасники в сцені, решта ні.',
    },
  },
  {
    id: 'new.changes-line',
    since: '4.98.0',
    help: 'story',
    keywords: { en: 'changes since your last reply dashboard line under reply mood trust place quest', uk: 'зміни відповідь рядок панель під відповіддю настрій довіра місце квест' },
    title: { en: 'What changed, under the newest reply', uk: 'Що змінилось, під найновішою відповіддю' },
    body: {
      en: 'Under the newest reply a muted line says what the Dashboard recorded for it, for example Changed: Ada, trust fell, mood calm to tense. Tap it to see the changes, and tap a change to open it in the Dashboard. You can hide it in Roleplay settings, Chat behaviour.',
      uk: 'Під найновішою відповіддю є приглушений рядок, що саме записала панель: наприклад Змінилося: Ada, довіра впала, настрій calm → tense. Натисніть його, щоб побачити зміни, а зміну, щоб відкрити її в дашборді. Вимкнути можна в «Налаштуваннях», «Поведінка чату».',
    },
  },
  {
    id: 'new.verbatim',
    since: '4.98.0',
    help: 'story',
    keywords: { en: 'word for word verbatim earlier chats chain detail quote memory litopys continue', uk: 'дослівно слово в слово попередні чати ланцюжок деталь цитата пам’ять літопис продовження' },
    title: { en: 'Word-for-word memories of earlier chats', uk: 'Дослівні спогади з попередніх чатів' },
    body: {
      en: 'A chapter is a retelling, so a small detail of an earlier chat can be lost. In Library, Litopys settings, In the prompt, switch on Word-for-word memories of earlier chats: when this chat continues others and what is being said shares rare words with an earlier passage, one or two original passages are added to the prompt. Off by default, no model call.',
      uk: 'Розділ це переказ, тому дрібна деталь попереднього чату може зникнути. У Бібліотеці, налаштуваннях Літопису, блок In the prompt, увімкніть Word-for-word memories of earlier chats: коли цей чат продовжує інші, а сказане ділить рідкісні слова зі старим уривком, до промпту додаються один-два оригінальні уривки. Типово вимкнено, без виклику моделі.',
    },
  },
  {
    id: 'new.beliefs',
    since: '4.97.0',
    help: 'story',
    keywords: { en: 'lie lies believe belief believed truth said dashboard litopys suggestions risky undo review secret', uk: 'брехня брехні вірить переконання правда сказане панель літопис пропозиції ризиковані скасувати секрет' },
    title: { en: 'Lies are believed, and risky changes wait', uk: 'Брехні вірять, а ризиковані зміни чекають' },
    body: {
      en: 'When a character lies in front of others, the others now take it as true in their own replies. Under the lie in the Said list you see who believes it; press a name when they find out, or use the row menu: This was a lie / Not a lie. An old lie becomes a Belief fact in the Library. Suggestions has a new choice, Only risky ones: routine changes apply at once with an Undo, and the risky ones (a merge that tells more people a secret, a change to something you pinned or wrote, a lasting change, a belief) wait with the reason.',
      uk: 'Коли персонаж бреше при інших, ті тепер вважають це правдою у своїх відповідях. Під брехнею в списку Said видно, хто їй вірить: натисніть на ім’я, коли людина дізналась, або скористайтесь меню рядка: Це була брехня / Не брехня. Стара брехня стає фактом Переконання в Бібліотеці. У Пропозиціях є новий вибір, Лише ризиковані: звичайні зміни застосовуються одразу з «Скасувати», а ризиковані (злиття, після якого більше людей знатимуть секрет, зміна закріпленого чи написаного вами, постійна зміна, переконання) чекають із причиною.',
    },
  },
  {
    id: 'new.lore-folders',
    since: '4.95.0',
    help: 'world',
    keywords: { en: 'lorebook folder folders nested group tidy entries drag drop colour color drawer chat css style stylesheet scroll phone', uk: 'лорбук папка папки вкладені групи впорядкувати записи перетягнути колір дровер css чату стиль прокрутка телефон' },
    title: { en: 'Folders in lorebooks, and Chat CSS', uk: 'Папки в лорбуках і CSS чату' },
    body: {
      en: 'A lorebook can have folders, and folders inside folders (New folder, or type Places/Taverns). Drag an entry onto a folder, give a folder a colour, or use Select several > Move to folder. An entry opens in a drawer on the right, and a long entry no longer traps scrolling on a phone. In a chat, the ⋮ menu > Chat CSS styles that one chat.',
      uk: 'У лорбуку можуть бути папки, і папки в папках (New folder, або впишіть Місця/Таверни). Перетягніть запис на папку, дайте папці колір або скористайтеся Select several > Move to folder. Запис відкривається в дровері справа, а довгий запис більше не блокує прокрутку на телефоні. У чаті меню ⋮ > «CSS чату» стилізує саме цей чат.',
    },
  },
  {
    id: 'new.background-look',
    since: '4.94.0',
    help: 'world',
    keywords: { en: 'background place draw look style setting tags medieval fantasy picture world backgrounds scene 402 credits', uk: 'тло місце малювати вигляд стиль сетинг теги середньовіччя фентезі картинка світ тла сцена 402 кредити' },
    title: { en: 'Set the look of drawn backgrounds', uk: 'Вигляд намальованих тл' },
    body: {
      en: 'In World > Backgrounds, Look of the pictures takes a few English words (medieval fantasy, candlelight) that are added to every background drawn for the chat; the quick styles under the field (Painterly, Anime, Photo and more) add theirs. The Draw places that have no picture switch is now always listed there, greyed out with the reason while something is missing. A place with a person\'s name in it ("Lyra\'s private quarters") is described in the story\'s own setting, and a drawing no longer fails with 402 on an account that has credit.',
      uk: 'У World > Backgrounds поле «Вигляд картинок» бере кілька англійських слів (medieval fantasy, candlelight), які додаються до кожного тла чату; швидкі стилі під полем («Живопис», «Аніме», «Фото» та інші) додають свої. Перемикач «Малювати місця, яких немає в теці» тепер завжди видно, сірим із причиною, поки чогось бракує. Місце з іменем людини в назві («Lyra\'s private quarters») описується в сетингу самої історії, а малювання більше не падає з помилкою 402 на рахунку з кредитами.',
    },
  },
  {
    id: 'new.portraits-places',
    since: '4.93.0',
    help: 'characters',
    keywords: { en: 'portrait avatar draw generate missing image comfyui model background place scene world botbooru marketplace letters', uk: 'портрет аватар намалювати згенерувати відсутні зображення comfyui модель тло місце сцена світ botbooru маркет листи' },
    title: { en: 'Draw portraits for cards, places on the spot, and letters from cards', uk: 'Портрети для карток, місця наліту і листи від карток' },
    body: {
      en: 'A card with no picture can be drawn: Draw under its portrait in the editor, or Characters, More, Draw missing portraits, with the image model of your choice (a local ComfyUI or an API model). In World > Backgrounds, Draw places that have no picture makes a new place the story reaches. Letters from cards have a one-tap Turn on card on Home and in the Inbox. Botbooru is a new Marketplace source.',
      uk: 'Картку без картинки можна намалювати: «Намалювати» під портретом у редакторі або Characters, More, «Намалювати відсутні портрети», обраною моделлю зображень (локальний ComfyUI чи API-модель). У World > Backgrounds перемикач «Малювати місця, яких немає в теці» малює нове місце, до якого дійшла історія. Листи від карток мають картку «Увімкнути» на Головній і у Вхідних. Botbooru — нове джерело в Маркеті.',
    },
  },
  {
    id: 'new.request-size',
    since: '4.92.0',
    help: 'chat',
    keywords: { en: 'request size tokens button header alarm limit popup continue new chat long chat cost fired what fired model', uk: 'розмір запиту токени кнопка шапка сигнал ліміт вікно продовжити новий чат довгий чат вартість що спрацювало модель' },
    title: { en: 'See how big a request is, and carry on in a new chat', uk: 'Розмір запиту на виду і продовження в новому чаті' },
    body: {
      en: 'The chat header has Request size: the tokens the last request sent and the model that got it, teal, amber or red against your limit. Past the limit a popup offers Yes, continue in a new chat: one click, and the preset, persona, model, agents and the story come along. Set the limit in the popup (60% of the window, a size like 100k, or never). Request size is in the header’s Usage menu; What fired, in the Story menu, shows what went into the last reply.',
      uk: 'У шапці чату є «Розмір запиту»: скільки токенів пішло в останньому запиті й якій моделі, бірюзова, бурштинова або червона відносно вашого ліміту. Після ліміту вікно пропонує «Так, продовжити в новому чаті»: один клік, і пресет, персона, модель, агенти та історія йдуть з собою. Ліміт ставиться у вікні (60% вікна, розмір на кшталт 100k або ніколи). «Розмір запиту» — у меню «Витрати» в шапці; «Що спрацювало» в меню «Історія» показує, що потрапило в останню відповідь.',
    },
  },
  {
    id: 'new.memory-meaning',
    since: '4.91.0',
    help: 'story',
    keywords: { en: 'memory vectors embeddings meaning data bank snapshot book lorebook by meaning size auto', uk: 'памʼять вектори вбудовування зміст банк даних книга знімок лорбук за змістом розмір авто' },
    title: { en: 'Memory you can see, and search by meaning', uk: 'Памʼять, яку видно, і пошук за змістом' },
    body: {
      en: 'Canvas → Prompt → Memory shows why the last reply carried what it did. A card says whether matching by meaning works and fills the gaps by itself. The Data Bank can be searched by meaning, a chat can be saved as a book the chats you pick can read, and the memory size is Auto. With the new embeddings model on this computer (engine 1.11.0, Settings → Memory) it costs nothing.',
      uk: 'Полотно → Промпт → Памʼять показує, чому остання відповідь містила саме це. Картка каже, чи працює пошук за змістом, і сама докладає те, чого бракує. Банк даних шукає за змістом, чат можна зберегти як книгу для вибраних чатів, а розмір памʼяті — Авто. З новою моделлю вбудовувань на вашому комп’ютері (рушій 1.11.0, Налаштування → Памʼять) це безкоштовно.',
    },
  },
  {
    id: 'new.voice-colors',
    since: '4.90.0',
    help: 'chat',
    keywords: { en: 'voice colors colours dialogue characters narrator group speakers', uk: 'кольори голосів діалог персонажі оповідач група мовці' },
    title: { en: 'Colors for every voice', uk: 'Кольори для кожного голосу' },
    body: {
      en: 'In a chat with several characters, each one’s lines get their own color, all different, kept with the chat. A card that holds several characters does it by itself. In any other chat: chat menu → Voice colours → turn it on. You can pick a color for one character or spread the colors again. A card with its own dialogue color is left alone until you turn it on.',
      uk: 'У чаті з кількома персонажами репліки кожного мають свій колір, усі різні, і він зберігається разом із чатом. Картка з кількома персонажами робить це сама. В іншому чаті: меню чату → «Кольори голосів» → увімкніть. Можна обрати колір для одного персонажа або розподілити кольори знову. Картку з власним кольором діалогу не чіпаємо, доки ви не ввімкнете.',
    },
  },
  {
    id: 'new.forge',
    since: '4.70.0',
    help: 'canvas',
    keywords: { en: 'agents forge canvas memory litopys facts', uk: 'агенти кузня полотно памʼять літопис факти' },
    title: { en: 'The agent forge and a longer memory', uk: 'Кузня агентів і довша памʼять' },
    body: {
      en: 'Canvas has an Agents tab: build small agents from cards on a board, try them on a made-up turn, and let them show notes, bars and choices in the chat. Litopys keeps long stories: a bigger memory size (or Auto), the whole record when it fits, and quiet fact suggestions. Needs engine 1.5.0 for agents with several model calls and for ranking by meaning.',
      uk: 'На Полотні є вкладка «Агенти»: збирайте малих агентів із карток на дошці, пробуйте на вигаданому ході й показуйте нотатки, смуги та варіанти в чаті. Літопис тримає довгі історії: більший розмір памʼяті (або Авто), весь запис, коли він вміщується, і тихі пропозиції щодо фактів. Агентам із кількома запитами до моделі та ранжуванню за змістом потрібен рушій 1.5.0.',
    },
  },
  {
    id: 'new.prompt-board',
    since: '4.44.0',
    target: 'canvas.board-prompt',
    open: { view: 'canvas', board: 'links' },
    help: 'canvas',
    keywords: { en: 'prompt context tokens request preset what is sent', uk: 'промпт контекст токени запит пресет що надсилається' },
    title: { en: 'Prompt board', uk: 'Полотно промпта' },
    body: {
      en: 'See every part of a chat’s request to the model with its tokens, and switch parts off for that chat only. The preset and the card stay as they are.',
      uk: 'Усі частини запиту чату до моделі з токенами. Будь-яку частину можна вимкнути лише для цього чату: пресет і картка не змінюються.',
    },
  },
  {
    id: 'new.history-filter',
    since: '4.44.0',
    target: 'prompt.history',
    open: { view: 'canvas', board: 'prompt' },
    help: 'canvas',
    keywords: { en: 'history last messages context limit thinking reasoning', uk: 'історія останні повідомлення контекст обмеження роздуми' },
    title: { en: 'History filter', uk: 'Фільтр історії' },
    body: {
      en: 'Select the Chat history card, then in Details choose: only the last N messages, whose messages (everyone’s, only the player’s, only the character’s), and whether to send thinking blocks. Desktop only.',
      uk: 'Виберіть картку «Історія чату», потім у «Деталях» оберіть: лише останні N повідомлень, чиї повідомлення (усіх, лише гравця чи лише персонажа) і чи надсилати блоки роздумів. Лише на комп’ютері.',
    },
  },
  {
    id: 'new.links-shelf',
    since: '4.44.0',
    target: 'canvas.shelf',
    open: { view: 'canvas', board: 'links' },
    title: { en: 'Chats beside the board', uk: 'Чати біля полотна' },
    body: {
      en: 'The links board starts empty. Drag a chat from this list onto it, or put it there with all its linked chats.',
      uk: 'Полотно зв’язків починається порожнім. Перетягніть чат із цього списку або додайте його разом з усіма пов’язаними чатами.',
    },
  },
  {
    id: 'new.quick-moves',
    since: '4.45.0',
    target: 'composer.options',
    open: { view: 'chat' },
    help: 'chat',
    keywords: { en: 'continue impersonate regenerate write for me another', uk: 'продовжити імперсонація перегенерувати написати за мене ще' },
    title: { en: 'Quick moves', uk: 'Швидкі дії' },
    body: {
      en: 'Once a draft wraps, Continue, Write for me and Another sit right under it, with a button for the big editor (on a phone only Write for me and the big editor). The same moves are always in this + menu (Continue, Impersonate, Regenerate).',
      uk: 'Коли чернетка переноситься на новий рядок, під нею з’являються «Продовжити», «Написати за мене» та «Ще варіант» і кнопка великого редактора (на телефоні лише «Написати за мене» і великий редактор). Ті самі дії завжди є в меню + («Продовжити», «Написати за мене», «Перегенерувати»).',
    },
  },
  {
    id: 'new.guide',
    since: '4.46.0',
    open: { view: 'settings' },
    help: 'help',
    keywords: { en: 'guide tutorial walkthrough replay what is new', uk: 'гайд підказки навчання повторити що нового' },
    title: { en: 'Tours', uk: 'Тури' },
    body: {
      en: 'A short tour runs once, in your first chat. In any other section press ? in its title: it says what is there and can show it step by step. Turn the tour off or play it again in Settings, Guide.',
      uk: 'Короткий тур запускається один раз, у першому чаті. В інших розділах натисніть «?» у заголовку: там сказано, що тут є, і можна пройти це по кроках. Вимкнути тур чи пройти його знову можна в Налаштуваннях, розділ «Гайд».',
    },
  },

  {
    // The report form is the shell's, outside this frame: no element to point at. The
    // shell's own tour (guide step 3) highlights it.
    id: 'new.report-bug',
    since: '4.46.0',
    help: 'help',
    keywords: { en: 'bug problem error broken crash feedback issue', uk: 'баг помилка проблема зламалось збій відгук' },
    title: { en: 'Something broke?', uk: 'Щось зламалося?' },
    body: {
      en: 'Report a bug is in the account menu (top right) and at the bottom of the start page where you pick an app. With “Ask Molfar first” in it, Molfar looks for the cause and tries a fix you can test; a fix that works can go to GitHub when you send it.',
      uk: '«Повідомити про помилку» є в меню облікового запису (праворуч угорі) і внизу стартової сторінки, де вибирають застосунок. Кнопка «Спершу спитайте Мольфара» там передає опис Мольфару: він шукає причину й пробує виправлення, яке ви перевіряєте; робоче виправлення можна надіслати на GitHub.',
    },
  },

  // Canvas, chat links
  {
    id: 'tour.canvas.boards',
    target: 'canvas.boards',
    title: { en: 'Two boards', uk: 'Два полотна' },
    body: {
      en: 'Chat links shows which chat continues which. Prompt shows what one chat sends to the model. On a phone, the List lets you pick what each chat continues.',
      uk: 'Зв’язки чатів показують, який чат продовжує який. Промпт показує, що один чат надсилає моделі. На телефоні у Списку можна вибрати, що продовжує кожен чат.',
    },
  },
  {
    id: 'tour.canvas.shelf',
    target: 'canvas.shelf',
    title: { en: 'Your chats', uk: 'Ваші чати' },
    body: {
      en: 'Chats not on the board wait here. Drag one onto the board, or use + to put it there.',
      uk: 'Тут чати, яких ще немає на полотні. Перетягніть чат на полотно або натисніть +.',
    },
  },
  {
    id: 'tour.canvas.board',
    target: 'canvas.board',
    open: { view: 'canvas', board: 'links' },
    help: 'canvas',
    keywords: { en: 'link chats continue backstory sequel branch wire', uk: 'зв’язати чати продовження передісторія гілка' },
    title: { en: 'Link chats', uk: 'Зв’язуйте чати' },
    body: {
      en: 'Drag a wire from one chat’s bottom dot to another’s top dot: the second continues the first and gets the earlier story as backstory. Dashed wires are branches forked from a message.',
      uk: 'Протягніть дріт від нижньої точки одного чату до верхньої точки іншого: другий продовжить перший і отримає попередню історію як передісторію. Пунктир означає гілки, відкладені від повідомлення.',
    },
  },
  {
    id: 'tour.canvas.mode',
    target: 'canvas.mode',
    title: { en: 'Edit or view', uk: 'Редагувати чи переглядати' },
    body: {
      en: 'View mode only looks: nothing moves by accident.',
      uk: 'У режимі перегляду нічого не зсунеться випадково.',
    },
  },

  // Canvas, prompt
  {
    id: 'tour.prompt.chat',
    target: 'prompt.chat',
    title: { en: 'Pick a chat', uk: 'Виберіть чат' },
    body: {
      en: 'The board shows what this chat sends to the model with its next reply.',
      uk: 'Полотно показує, що цей чат надішле моделі з наступною відповіддю.',
    },
  },
  {
    id: 'tour.prompt.part',
    target: 'prompt.part',
    open: { view: 'canvas', board: 'prompt' },
    help: 'canvas',
    keywords: { en: 'switch off part section card persona lorebook history', uk: 'вимкнути частина розділ картка персона лорбук історія' },
    title: { en: 'Parts of the request', uk: 'Частини запиту' },
    body: {
      en: 'Each card is one part: preset sections, card fields, persona, lorebooks. Most have a switch that turns the part off for this chat only. History has no switch (filter it in Details), and parts the preset or a condition already leaves out have none.',
      uk: 'Кожна картка — одна частина: розділи пресету, поля картки, персона, лорбуки. Більшість має перемикач, що вимикає частину лише для цього чату. В «Історії» перемикача немає (її фільтрують у деталях), як і в частин, які пресет чи умова вже виключили.',
    },
  },
  {
    id: 'tour.prompt.total',
    target: 'prompt.total',
    title: { en: 'What the model gets', uk: 'Що отримає модель' },
    body: {
      en: 'Everything that stays on, in order, with the total tokens. Useful on small context windows.',
      uk: 'Усе ввімкнене, по порядку, і загальна кількість токенів. Корисно для моделей із малим контекстом.',
    },
  },
  {
    id: 'tour.prompt.details',
    target: 'prompt.details',
    title: { en: 'Why it is there', uk: 'Чому це там' },
    body: {
      en: 'Details list what was taken and why something was left out, and show the text itself.',
      uk: 'Деталі показують, що взято, чому щось пропущено, і сам текст.',
    },
  },

  // Composer
  {
    id: 'tour.composer.input',
    target: 'composer.input',
    title: { en: 'Your turn', uk: 'Ваш хід' },
    body: {
      en: 'Write what your character says or does. Type / for commands and shortcuts.',
      uk: 'Напишіть, що каже чи робить ваш персонаж. Введіть / для команд і швидких відповідей.',
    },
  },
  {
    id: 'tour.composer.options',
    target: 'composer.options',
    title: { en: 'More moves', uk: 'Більше дій' },
    body: {
      en: 'Regenerate or continue the last reply, let the model write your message (Impersonate), open the big editor, send an image.',
      uk: 'Перегенерувати чи продовжити останню відповідь, доручити моделі ваше повідомлення («Написати за мене»), відкрити великий редактор, надіслати зображення.',
    },
  },
  {
    id: 'tour.composer.send',
    target: 'composer.send',
    title: { en: 'Send', uk: 'Надіслати' },
    body: {
      en: 'Press this to send. While a reply is being written, the same spot becomes a stop button.',
      uk: 'Натисніть, щоб надіслати. Поки відповідь пишеться, це місце стає кнопкою зупинки.',
    },
  },
  // ── What's new: World DM (#52)
  {
    id: 'new.world-dm',
    since: '4.53.0',
    target: 'chat.story-tools',
    open: { view: 'chat', narrowPanel: 'chat-menu' },
    title: { en: 'A game master for the world', uk: 'Майстер гри для світу' },
    body: {
      en: 'Chat header → Story → World (on a phone: Menu → World): pick a level. Chronicler keeps the story’s people and places in the chat’s own lorebook; from Living world up the world moves and events reach the next reply. Off by default.',
      uk: 'Шапка чату → «Історія» → «Світ» (на телефоні: Меню → «Світ»): оберіть рівень. «Літописець» записує людей і місця історії у власний лорбук чату; від «Живого світу» світ рухається, а події потрапляють у наступну відповідь. Типово вимкнений.',
    },
  },
  // ── What's new: the dice for the World DM (#155)
  {
    id: 'new.dice',
    since: '4.73.0',
    target: 'chat.story-tools',
    open: { view: 'chat', narrowPanel: 'chat-menu' },
    keywords: { en: 'dice roll luck chance world dm fate', uk: 'кубик кидок удача шанс майстер світ' },
    title: { en: 'Dice for the World DM', uk: 'Кубик для майстра світу' },
    body: {
      en: 'World sheet → Dice (Living world and up): before a reply is written, code rolls 2d6 and tells the model how an uncertain action turns out, from miss to full success. Off by default; pick Hint or Binding, how kind the luck is, and how often. The prompt Inspector shows the line as “Dice”.',
      uk: 'Шторка «Світ» → «Кубики» (від «Живого світу»): перед відповіддю код кидає 2d6 і підказує моделі, чим закінчиться непевна дія: від промаху до повного успіху. Типово вимкнено; оберіть «Підказка» чи «Обов’язково», наскільки щедра удача і як часто. В інспекторі промптів рядок видно як «Кубики».',
    },
  },
  // ── What's new: DM profiles and records
  {
    id: 'new.world-profiles',
    since: '4.54.0',
    open: { view: 'home' },
    title: { en: 'Profiles for the World DM, and its records in your hands', uk: 'Профілі для майстра світу і його записи у ваших руках' },
    body: {
      en: 'Game Master, under Game setup, holds the built-in DMs and your own: open one, change its prompts, roll a block back to the default. A chat picks its profile in the DM sheet. The Records tab of a chat lets you read, write, retire and delete what the DM recorded.',
      uk: '«Майстер гри» в групі «Налаштувати гру» містить вбудованих майстрів і ваших власних. Відкрийте будь-якого, змініть його промпти, поверніть блок до типового. Чат обирає профіль у панелі майстра. Вкладка «Записи» чату дає читати, писати, відправляти в минуле й видаляти те, що записав майстер.',
    },
  },
  {
    id: 'new.world-start',
    since: '4.54.0',
    open: { view: 'home' },
    title: { en: 'Start a world, save it, play in it again', uk: 'Почніть світ, збережіть його, грайте в ньому знову' },
    body: {
      en: 'In a chat\u2019s World, Build world drafts records and fronts from its cards or a short interview; you remove what you do not want and accept the rest. Save the world and start new chats in it: the DM drafts the chat\u2019s scenario and first message, and you edit them before it begins.',
      uk: 'У «Світі» чату кнопка «Побудувати світ» складає чернетку записів і фронтів із його карток або короткого інтерв’ю; ви прибираєте зайве й приймаєте решту. Збережіть світ і починайте в ньому нові чати: майстер пише сценарій і перше повідомлення чату, а ви правите їх до початку.',
    },
  },
  // ── What's new: the world builds from the story, the wider Dashboard (#176)
  {
    id: 'new.world-here',
    since: '4.78.0',
    open: { view: 'home' },
    keywords: { en: 'world dm places things outfit book backgrounds on by default', uk: 'світ майстер місця речі одяг книга тла за замовчуванням' },
    title: { en: 'The world builds itself from the story', uk: 'Світ будується з історії' },
    body: {
      en: 'The World DM is now on in every chat at the Chronicler level: as the story goes it writes places, their rooms, things and who holds them (switch it off in World → Overview). Places has its own tab, the World book lists everything and lets you add or delete entries, and a place can get a background that the scene shows. Clothes and what is in the hands come from the Dashboard sensor; change that in the same sheet.',
      uk: 'Майстер світу тепер увімкнений у кожному чаті на рівні «Хроніст»: по ходу історії він записує місця, їхні кімнати, речі та хто їх тримає (вимкнути можна у World → Overview). Місця мають свою вкладку, «Книга світу» показує все й дозволяє додавати та видаляти записи, а місцю можна призначити фон, який покаже сцена. Одяг і те, що в руках, бере сенсор Дашборду; змінити це можна в тому ж аркуші.',
    },
  },
  {
    id: 'new.dash-familiarity',
    target: 'dash.familiarity',
    open: { view: 'chat', panel: 'dashboard' },
    help: 'story',
    keywords: { en: 'familiarity knows you stranger acquainted meetings bond soul', uk: 'знайомство знає вас незнайомець зустрічі звʼязок душа' },
    title: { en: 'How well they know you', uk: 'Наскільки добре вас знають' },
    body: {
      en: 'Under the constellation, Knows you says how well a character knows you. It grows with separate meetings and what you live through together, not with every reply, and a card can set where it starts in the Soul tab (Familiarity).',
      uk: 'Під сузірʼям рядок «Знає вас» каже, наскільки добре персонаж вас знає. Він росте з окремими зустрічами й тим, що ви пережили разом, а не з кожною відповіддю. Звідки він починається, картка задає у вкладці «Душа» (Знайомство).',
    },
  },
  {
    id: 'new.dash-tabs',
    since: '4.78.0',
    open: { view: 'chat', panel: 'dashboard' },
    keywords: { en: 'dashboard tabs weather width quests counters here outfit', uk: 'дашборд вкладки погода ширина квести лічильники тут одяг' },
    title: { en: 'A wider Dashboard with tabs', uk: 'Ширший Дашборд із вкладками' },
    body: {
      en: 'The side Dashboard is wider (drag its left edge) and has tabs: Person, Here, Quests, Notes. The weather moves next to the clock, a number in a circle shows how many things changed since your last reply (red when something fell), and the open Dashboard has a World button and a full-screen switch.',
      uk: 'Бічний Дашборд ширший (тягніть його ліву межу) і має вкладки: Person, Here, Quests, Notes. Погода тепер поруч із годинником, число в кружку показує, скільки змін сталося після вашої останньої відповіді (червоний, якщо щось впало), а відкритий Дашборд має кнопку World і перемикач на весь екран.',
    },
  },
  {
    id: 'new.world-backgrounds',
    since: '4.54.0',
    open: { view: 'home' },
    title: { en: 'Pictures for a world, picked by the scene', uk: 'Картинки для світу, які добирає сцена' },
    body: {
      en: 'In World, a chat\u2019s Backgrounds tab links a folder, plans a set of pictures for its places (you check the plan before anything is drawn), draws them one by one and names old ones with a vision model. Turn on \u201cChange the background by scene\u201d in the chat and the Dashboard picks the image that fits. Images are stored as WebP; Tools > Backgrounds can convert the old ones.',
      uk: 'У «Світі» вкладка «Тла» чату прив’язує теку, планує набір картинок для його місць (план ви перевіряєте до малювання), малює їх по одній і називає старі за допомогою моделі зору. Увімкніть у чаті «Змінювати тло за сценою», і Дашборд обере картинку, що пасує. Картинки зберігаються як WebP; «Інструменти > Backgrounds» перетворить старі.',
    },
  },
  // ── What's new: a world without a chat
  {
    id: 'new.world-new',
    since: '4.55.0',
    open: { view: 'home' },
    title: { en: 'Build a world first, cast it later', uk: 'Спершу світ, персонажі потім' },
    body: {
      en: 'In World > Worlds, New world builds a world before any chat: from the cards you pick or a short interview. Accept the draft and the world goes into the library; any characters can start a chat in it.',
      uk: 'У «Світ > Світи» кнопка «Новий світ» будує світ ще до чату: з карток, які оберете, або з короткого інтерв’ю. Прийміть чернетку, і світ потрапить у бібліотеку; будь-які персонажі можуть почати в ньому чат.',
    },
  },
  // ── What's new: the Characters page
  {
    id: 'new.characters-bar',
    since: '4.55.0',
    open: { view: 'home' },
    title: { en: 'The Characters page, tidied', uk: 'Сторінка персонажів, прибрана' },
    body: {
      en: 'One bar holds Characters and Groups, search, sort, view, Import and New. Tiles show chats and tokens larger, with icons for a lorebook and sprites. The tags are in Filter now, with a search.',
      uk: 'Одна панель тримає Персонажів і Групи, пошук, сортування, вигляд, Імпорт і Створити. Плитки показують чати й токени більшими, з іконками лорбука та спрайтів. Теги тепер у «Фільтрі», з пошуком.',
    },
  },
  // ── What's new: failures reach the inbox
  {
    id: 'new.inbox-failures',
    since: '4.54.0',
    target: 'nav.inbox',
    open: { view: 'home' },
    title: { en: 'A failed background job tells you', uk: 'Збій у фоні тепер видно' },
    body: {
      en: 'When the World DM, the Library, the scene state or a soul rating fails, a red notice says where, and the Inbox count turns red. The Inbox is now a drawer with filters; Dismiss clears a failure.',
      uk: 'Коли майстер світу, Бібліотека, стан сцени чи оцінка душ не вдається, червоне сповіщення каже де, а цифра на «Вхідних» червоніє. Вхідні тепер висувна панель із фільтрами; «Закрити» прибирає збій.',
    },
  },
  // ── What's new: letters from cards (and their failures)
  {
    id: 'new.letters',
    since: '4.109.0',
    target: 'nav.inbox',
    open: { view: 'home' },
    help: 'characters',
    keywords: { en: 'letters cards write note inbox green idle forgotten model failed failure broken', uk: 'листи картки написати нотатка вхідні зелений забуті модель збій зламана' },
    title: { en: 'Cards can write you a letter', uk: 'Картки можуть написати вам листа' },
    body: {
      en: 'A card or chat you have not touched for two weeks can leave a short in-character note in the Inbox, as a green Letter. It is off until you turn it on (Characters, More, Letters from cards). If the model fails three tries in a row, the Inbox shows a red Letters failure instead of staying silent; Open takes you to the settings.',
      uk: 'Картка чи чат, яких ви не торкалися два тижні, можуть залишити у «Вхідних» коротку нотатку від імені персонажа: зелений «Лист». Він вимкнений, доки ви його не ввімкнете (Characters, More, Letters from cards). Якщо модель підряд тричі не відповідає, у «Вхідних» з’являється червоний збій «Листи», а не тиша; «Відкрити» веде до налаштувань.',
    },
  },
  // ── What's new: the inbox
  {
    id: 'new.inbox',
    since: '4.52.0',
    target: 'nav.inbox',
    open: { view: 'home' },
    title: { en: 'Everything waiting on you, in one place', uk: 'Усе, що чекає на вас, в одному місці' },
    body: {
      en: 'Inbox lists the chats with Library suggestions and the cards with proposed souls. Click a row to decide there. On a phone it is the first row under More.',
      uk: 'Вхідні показують чати з пропозиціями Бібліотеки та картки із запропонованими душами. Натисніть рядок, щоб вирішити на місці. На телефоні це перший рядок у «Ще».',
    },
  },
  // ── What's new: a Profile for every character of a narrator card
  {
    id: 'new.profile-cast',
    since: '4.51.0',
    target: 'characters.title',
    open: { view: 'characters', list: true },
    title: { en: 'Several characters in one Profile', uk: 'Кілька персонажів в одному Профілі' },
    body: {
      en: 'Open a card → Profile → Add character: a narrator card can describe its whole cast, each with the same fields. Description and Personality get one part per character.',
      uk: 'Відкрийте картку → Профіль → Add character: картка оповідача може описати всю свою трупу, кожного з тими самими полями. Опис і Особистість отримують окрему частину на кожного.',
    },
  },
  // ── What's new: image prompts as tags
  {
    id: 'new.image-prompt-style',
    since: '4.50.0',
    target: 'nav.extensions',
    open: { view: 'home' },
    title: { en: 'Image prompts as tags', uk: 'Промпти картинок тегами' },
    body: {
      en: 'Tools → Image Generation → Prompt style: models on ComfyUI or Forge now get Danbooru tags instead of a paragraph. Auto picks by the model; you can choose yourself.',
      uk: 'Інструменти → Image Generation → Prompt style: моделі на ComfyUI чи Forge тепер отримують теги Danbooru замість абзацу. Auto обирає за моделлю, можна обрати й самому.',
    },
  },
  // ── What's new: Molfar and option hints
  {
    id: 'new.molfar',
    since: '4.48.0',
    target: 'nav.presets',
    open: { view: 'home' },
    title: { en: 'A second built-in preset: Molfar', uk: 'Другий вбудований пресет: Molfar' },
    body: {
      en: 'Molfar sits next to FRANKENX in Presets: pick it for a chat and set its options in Choices. Every option of both now says what it does.',
      uk: 'Molfar стоїть поруч із FRANKENX у Пресетах: оберіть його для чату й налаштуйте у «Вибір». Кожен варіант обох тепер пояснює, що робить.',
    },
  },
  // ── What's new: Vertep Lite
  {
    id: 'new.vertep-lite',
    since: '4.56.0',
    target: 'nav.presets',
    open: { view: 'home' },
    title: { en: 'A light built-in preset: Vertep Lite', uk: 'Легкий вбудований пресет: Vertep Lite' },
    body: {
      en: 'Vertep Lite sits next to Molfar and FRANKENX in Presets: about 2k tokens instead of 13k, long replies, a hidden micro plan and a Muse with a fresh idea for each reply. It knows Litopys, the Dashboard and the World DM. Set its options in Choices.',
      uk: 'Vertep Lite стоїть поруч із Molfar і FRANKENX у Пресетах: близько 2 тис. токенів замість 13 тис., довгі відповіді, прихований мікроплан і Muse зі свіжою ідеєю на кожну відповідь. Він знає Літопис, Дашборд і World DM. Налаштуйте його у «Вибір».',
    },
  },
  // ── What's new: a tidy inbox
  {
    id: 'new.inbox-tidy',
    since: '4.58.0',
    target: 'nav.inbox',
    open: { view: 'home' },
    title: { en: 'Tidy the inbox', uk: 'Наведіть лад в Inbox' },
    body: {
      en: 'Every row has a Dismiss button now. Press Select to tick several rows (or Select all), then Dismiss them in one go. A failure comes back only if that job fails again, a Library row only when it gets new proposals, and deleting a Soul review asks twice. Rows for deleted cards are gone.',
      uk: 'Тепер у кожному рядку є кнопка «Закрити». Натисніть «Вибрати», щоб позначити кілька рядків (або «Усі»), і закрийте їх разом. Помилка повернеться, лише якщо та сама задача впаде знову, рядок Бібліотеки — лише коли з’являться нові пропозиції, а видалення пропозиції Душі питає двічі. Рядків для видалених карток більше нема.',
    },
  },
  // ── What's new: the cache in chat info
  {
    id: 'new.cache-info',
    since: '4.57.0',
    open: { view: 'home' },
    title: { en: 'See what the cache saved', uk: 'Видно, скільки взято з кешу' },
    body: {
      en: 'Chat info, in the Usage menu of a chat\u2019s header, shows how much of the last reply\u2019s prompt the provider read from its cache. A cached prompt is cheaper and faster. The Dashboard and Litopys notes now sit below the history, so more of it stays cached.',
      uk: '«Про чат» у меню «Витрати» в шапці чату показує, яку частину промпта останньої відповіді провайдер узяв із кешу. Закешований промпт дешевший і швидший. Нотатки Дашборда й Літопису тепер стоять під історією, тож у кеші її лишається більше.',
    },
  },
  // ── What's new: Polish my message
  {
    id: 'new.polish',
    since: '4.56.0',
    open: { view: 'home' },
    title: { en: 'Polish your message before sending', uk: 'Причешіть повідомлення перед надсиланням' },
    body: {
      en: 'Write a draft and press Polish next to Send: the chat\u2019s model fixes the mistakes and makes it more vivid, keeping your actions, words and language. Undo brings the draft back. The prompt is in Presets > Utility prompts.',
      uk: 'Напишіть чернетку й натисніть «Причесати» біля «Надіслати»: модель чату виправить помилки й зробить текст яскравішим, зберігши ваші дії, слова та мову. «Повернути» відновить чернетку. Промпт у «Пресети > Utility prompts».',
    },
  },
  // ── What's new: Save changes in the card editor
  {
    id: 'new.card-save',
    since: '4.60.0',
    open: { view: 'characters', list: true },
    title: { en: 'The card editor saves when you say so', uk: 'Редактор картки зберігає, коли ви скажете' },
    body: {
      en: 'Edits to a card now wait in a draft: press Save changes at the bottom, or Discard to put everything back. Leaving with unsaved changes asks first. A card can also have its own model for Structure it and Fill empty (Profile tab), and exports mark the Profile sections.',
      uk: 'Зміни в картці тепер чекають у чернетці: натисніть «Зберегти зміни» внизу або «Скасувати», щоб усе повернути. Вихід із незбереженими змінами спершу питає. У картки може бути своя модель для «Структурувати» й «Заповнити порожні» (вкладка «Профіль»), а експорт позначає секції профілю.',
    },
  },
  // ── What's new: memory that moves between chats
  {
    id: 'new.memory',
    since: '4.61.0',
    open: { view: 'characters', list: true },
    title: { en: 'Memory that follows the character', uk: 'Пам\'ять, що йде за персонажем' },
    body: {
      en: 'A chat linked to an earlier one starts with its Dashboard. In a card\'s Memory tab write or confirm the character\'s habits: short rules for how the character acts. A finished chat goes into the memory of a persona or a saved world, under Memory across chats. Habits are also earned in play: Litopys notices a habit that shows in two scenes.',
      uk: 'Чат, пов’язаний із попереднім, починається з його Дашборду. У вкладці «Пам’ять» картки напишіть чи підтвердьте звички персонажа: короткі правила, як він діє. Завершений чат іде в пам’ять персони чи збереженого світу, у розділ «Пам’ять між чатами». Звички ще й здобуваються в грі: Літопис помічає ту, що проявилась у двох сценах.',
    },
  },
  // ── What's new: imports with progress, Dashboard colours, narrator cards
  {
    id: 'new.import-progress',
    since: '4.62.0',
    open: { view: 'characters', list: true },
    title: { en: 'Imports show their progress', uk: 'Імпорт показує прогрес' },
    body: {
      en: 'Importing cards, presets, lorebooks, personas, regex, chats or a backup now shows a card at the bottom: the file, the step, how many are done, and Cancel between files. The Dashboard blocks have colours by kind, and a narrator card with several characters is split by Structure it, with Fill empty on each.',
      uk: 'Імпорт карток, пресетів, лорбуків, персон, regex, чатів і бекапів тепер показує внизу картку: файл, крок, скільки готово, і «Скасувати» між файлами. Блоки дашборда мають кольори за змістом, а картку-оповідача з кількома персонажами «Структурувати» розбиває, а «Заповнити порожні» працює для кожного.',
    },
  },
  // ── What's new: quests
  {
    id: 'new.quests',
    since: '4.65.0',
    target: 'dash.threads',
    open: { view: 'chat', panel: 'dashboard' },
    title: { en: 'Story threads are quests now', uk: 'Сюжетні лінії тепер — квести' },
    body: {
      en: 'The Dashboard\'s threads are quests: main, side and everyday, and a main quest can have steps. A quest that does not fit its limit, or that the story left alone for long, waits under Suggestions for your answer. Story, move can pick a quest or a step, or add a Twist: something outside the quests.',
      uk: 'Сюжетні лінії Дашборду тепер квести: головні, побічні й буденні, а головний квест може мати кроки. Квест, для якого немає місця, або який історія давно не торкалась, чекає вашої відповіді серед пропозицій. «Історія, рухайся» вміє обрати квест чи крок або додати Поворот: щось поза квестами.',
    },
  },
  // ── What's new: voices in dashes and other scripts
  {
    id: 'new.voices-dash',
    since: '4.69.0',
    help: 'characters',
    title: { en: 'Voices work with dashes and in other scripts', uk: 'Голоси працюють із тире й в іншому письмі' },
    body: {
      en: 'Dialogue set off by a dash (— Hello) is coloured like quoted speech, with the author\'s words between two dashes left plain. A voice is found when the story spells its name in the other script (Ember as Эмбер). A speech paragraph that names nobody takes the speaker of the narration right before it. On the Dashboard, a rated character the story keeps naming joins the scene even when the sensor missed them.',
      uk: 'Репліки через тире (— Привіт) фарбуються як репліки в лапках, а слова автора між двома тире лишаються без кольору. Голос знаходиться, коли історія пише його імʼя іншим письмом (Ember як Эмбер). Абзац із реплікою, де мовця не названо, бере мовця з оповіді просто перед ним. У Дашборді оцінений персонаж, якого історія раз у раз називає, потрапляє в сцену, навіть якщо сенсор його пропустив.',
    },
  },
  // ── What's new: voices and the World DM
  {
    id: 'new.voices',
    since: '4.68.0',
    help: 'characters',
    title: { en: 'Voices for a Narrator, a World DM that invents', uk: 'Голоси для Оповідача, Майстер світу вигадує' },
    body: {
      en: "A card that plays several characters can list them under Colors > Voices: each one's quotes get their own colour, found by a name before a colon or the first name in the line. Replies with HTML are safer (nothing can cover the app) and the html block follows your theme. The World DM's Start from cards now invents the setting, the people and the trouble around your characters instead of copying what the cards say. Backups now include pictures.",
      uk: 'Картка, що грає кількох персонажів, може перелічити їх у Кольори > Голоси: репліки кожного отримують свій колір за іменем перед двокрапкою або першим іменем у рядку. HTML у відповідях безпечніший (ніщо не перекриє застосунок), а блок html іде за вашою темою. «З карток» у Майстрі світу тепер вигадує оточення, людей і неприємності навколо ваших персонажів, а не переписує те, що сказано в картках. Резервні копії тепер містять картинки.',
    },
  },
  // ── What's new: habits
  {
    id: 'new.habits',
    since: '4.67.0',
    help: 'characters',
    title: { en: 'Skills are now Habits', uk: 'Навички тепер звички' },
    body: {
      en: "A character's skills are now called habits, in the card's Memory tab, the Library's Litopys tab, the Litopys settings and the prompt. Nothing is lost: old data keeps working. The word skills stays for Molfar's own skills. Also new: Write for me can translate your own message in place, with Undo.",
      uk: 'Навички персонажа тепер називаються звичками: у вкладці «Пам’ять» картки, у вкладці «Літопис» бібліотеки, у налаштуваннях Літопису й у промпті. Нічого не втрачено: старі дані працюють. Слово «навички» лишається для власних навичок Мольфара. Також нове: «Написати за мене» вміє перекласти ваше повідомлення на місці, з можливістю скасувати.',
    },
  },
  // ── What's new: scenes in Litopys
  {
    id: 'new.scenes',
    since: '4.66.0',
    target: 'chat.story-tools',
    open: { view: 'chat', narrowPanel: 'chat-menu' },
    title: { en: 'Litopys follows the scenes you see', uk: 'Літопис іде за сценами, які ви бачите' },
    body: {
      en: 'A new place or a jump in time now closes a scene for Memory at once, however short the next scene is, so a rescue is no longer folded into the morning after. You can also set a run of messages apart by hand: in the message menu, Story, Save as a scene.',
      uk: 'Нове місце або стрибок у часі тепер одразу закриває сцену для Пам’яті, якою б короткою не була наступна, тож порятунок більше не тоне в наступному ранку. Ще можна виділити відрізок повідомлень вручну: у меню повідомлення, «Історія», «Зберегти як сцену».',
    },
  },
  // ── What's new: the chat header's story tools
  {
    id: 'new.chat-header',
    since: '4.63.0',
    target: 'chat.story-tools',
    open: { view: 'chat', narrowPanel: 'chat-menu' },
    title: { en: 'The story tools are in the chat header', uk: 'Інструменти історії — у шапці чату' },
    body: {
      en: 'Author’s note, Memory, World, Meanwhile and What fired are in the Story menu of the chat header, each with its state: a dot when the note has text, how many lorebook entries went into the last reply, how many chapters Memory has, the World DM’s status. What this chat carries, with its size, is there too. On a phone they are tiles at the top of the Menu.',
      uk: '«Нотатка автора», «Пам’ять», «Світ», «Тим часом» і «Що спрацювало» — у меню «Історія» в шапці чату, кожне зі своїм станом: крапка, коли в нотатці є текст, скільки записів лорбука увійшло в останню відповідь, скільки розділів у пам’яті, стан майстра світу. Там же «Що несе цей чат» із його розміром. На телефоні це плитки вгорі меню.',
    },
  },
  // ── What's new: the help list itself
  {
    id: 'new.help',
    since: '4.47.0',
    target: 'nav.help',
    open: { view: 'home' },
    title: { en: 'Help', uk: 'Довідка' },
    body: {
      en: 'The ? in the menu opens short answers about what the app can do. Search it, and press Show me to see the place.',
      uk: 'Знак ? у меню відкриває короткі відповіді про те, що вміє застосунок. Шукайте в ньому й натискайте «Показати», щоб побачити місце.',
    },
  },

  // ── Help list: in a chat
  {
    id: 'help.swipes',
    target: 'chat.swipes',
    open: { view: 'chat' },
    help: 'chat',
    title: { en: 'Other versions of a reply', uk: 'Інші варіанти відповіді' },
    body: {
      en: 'Under the newest reply, the arrows flip between its versions (swipes). The right arrow on the last version asks the model for a new one, and the counter opens the list.',
      uk: 'Під найновішою відповіддю стрілки перемикають її варіанти (свайпи). Права стрілка на останньому варіанті просить у моделі новий, а лічильник відкриває список.',
    },
    keywords: { en: 'swipe regenerate reroll retry alternative version', uk: 'свайп перегенерувати ще раз альтернативна версія' },
  },
  {
    id: 'help.edit-message',
    target: 'chat.actions',
    open: { view: 'chat' },
    help: 'chat',
    title: { en: 'Edit a message', uk: 'Змінити повідомлення' },
    body: {
      en: 'Under a message, press Edit to change its text, then Save. The buttons appear when you point at a message; on a touch screen they are always there.',
      uk: 'Під повідомленням натисніть «Редагувати», щоб змінити текст, і збережіть. Кнопки з’являються, коли навести на повідомлення; на сенсорному екрані вони завжди видні.',
    },
    keywords: { en: 'rewrite fix change text', uk: 'переписати виправити текст' },
  },
  {
    id: 'help.regen-hint',
    target: 'composer.options',
    open: { view: 'chat' },
    help: 'chat',
    title: { en: 'Redo a reply with a hint', uk: 'Переробити відповідь з підказкою' },
    body: {
      en: 'In the + menu, “Regenerate with a hint…” redoes the last reply and lets you say what to change. The hint goes to the model for that one reply and is not saved in the chat.',
      uk: 'У меню + пункт «Перегенерувати з підказкою…» переробляє останню відповідь і дає написати, що змінити. Підказка йде моделі лише для цієї відповіді й не зберігається в чаті.',
    },
    keywords: { en: 'guidance steer direction instruction regenerate', uk: 'напрямок інструкція перегенерувати' },
  },
  {
    id: 'help.message-menu',
    target: 'chat.actions',
    open: { view: 'chat' },
    help: 'chat',
    title: { en: 'More on every message', uk: 'Ще дії для кожного повідомлення' },
    body: {
      en: 'More under a message holds Translate and Speak; Fork here, Bookmark, Save as a scene, Hide from AI, Move up and Move down; under Technical, Generation data and Prompt peek; then Delete this and below and Delete this. Copy stands under the message itself. On a phone the menu is a sheet from the bottom.',
      uk: 'Кнопка «Ще» під повідомленням: перекласти й озвучити; розгалужити тут, додати закладку, зберегти як сцену, сховати від ШІ, посунути вгору чи вниз; у «Технічне» — дані генерації та підглянути промпт; далі «Видалити це й нижче» і «Видалити це». «Копіювати» стоїть під самим повідомленням. На телефоні меню виїжджає знизу.',
    },
    keywords: { en: 'copy translate speak tts bookmark hide delete move exclude', uk: 'копіювати переклад озвучення закладка сховати видалити перемістити' },
  },
  {
    id: 'help.branch',
    target: 'chat.actions',
    open: { view: 'chat' },
    help: 'chat',
    title: { en: 'Try another turn without losing this one', uk: 'Спробувати інший поворот, не втрачаючи цей' },
    body: {
      en: 'Fork here, in a message’s More menu, starts a new chat from that message and leaves the original unchanged. Branches in the chat menu lists this chat’s forks, its siblings and its parent.',
      uk: '«Розгалужити тут» у меню «Ще» повідомлення створює новий чат із цього місця, а оригінал лишається незмінним. «Гілки» у меню чату показує розгалуження цього чату, його суміжні гілки та батьківський чат.',
    },
    keywords: { en: 'fork branch checkpoint what if timeline copy chat', uk: 'гілка форк розгалуження що якби копія чату' },
  },
  {
    id: 'help.peek',
    target: 'chat.actions',
    open: { view: 'chat' },
    help: 'chat',
    title: { en: 'See what the model received', uk: 'Побачити, що отримала модель' },
    body: {
      en: 'Prompt peek, under More > Technical on a message, puts the prompt together as it stands at that message, and Generation data shows the reply’s model, tokens, cost and time. Presets and the Canvas show the prompt of the next reply.',
      uk: 'Пункт «Підглянути промпт» (меню «Ще» > «Технічне») збирає промпт таким, яким він є на цьому повідомленні. «Дані генерації» показують модель, токени, вартість і час відповіді. «Пресети» й Canvas показують промпт наступної відповіді.',
    },
    keywords: { en: 'prompt context tokens debug request cost', uk: 'промпт контекст токени налагодження запит вартість' },
  },
  {
    id: 'help.slash',
    open: { view: 'chat', panel: 'reference' },
    help: 'chat',
    title: { en: 'Commands and macros', uk: 'Команди й макроси' },
    body: {
      en: 'Type / in the message box to see the commands, such as /continue, /impersonate, /regenerate and your own shortcuts. Macros like {{char}}, {{user}} and {{roll:d20}} are filled in by the app. The reference lists them all.',
      uk: 'Введіть / у полі повідомлення, щоб побачити команди: /continue, /impersonate, /regenerate і ваші швидкі відповіді. Макроси на кшталт {{char}}, {{user}} і {{roll:d20}} застосунок підставляє сам. Усі вони є в довіднику команд.',
    },
    keywords: { en: 'slash help macros variables dice roll sillytavern', uk: 'слеш команди макроси змінні кубик' },
  },
  {
    id: 'help.chat-menu',
    target: 'chat.menu',
    open: { view: 'chat', panel: 'chat-menu' },
    help: 'chat',
    title: { en: 'The chat menu', uk: 'Меню чату' },
    body: {
      en: 'The ⋮ button at the top of a chat (Menu on a phone) holds Branches and bookmarks, Looks, Manage chat (Start new chat, Continue in a new chat, Rename chat, Export chat, Manage chat files) and Put away (archive, Delete messages…, Delete chat…). Story and Set up are in the header next to it.',
      uk: 'Кнопка ⋮ вгорі чату («Меню» на телефоні): «Гілки й закладки», «Вигляд», «Керування чатом» (почати новий чат, продовжити в новому, перейменувати, експортувати, файли чату) і «Прибрати» (архів, видалити повідомлення, видалити чат). «Історія» й «Налаштувати» — у шапці поруч.',
    },
    keywords: { en: 'author note bookmarks branches background display convert group delete export import chat files', uk: 'нотатка автора закладки гілки фон відображення група видалити експорт імпорт файли чату' },
  },
  {
    id: 'help.switcher',
    target: 'chat.switch',
    open: { view: 'chat', narrowPanel: 'chat-menu' },
    help: 'chat',
    title: { en: 'Preset, persona and model of a chat', uk: 'Пресет, персона й модель чату' },
    body: {
      en: 'The Generation menu in a chat’s header (on a phone: Menu) switches the preset, your persona, the model and the agents for this chat. A change applies from the next reply.',
      uk: 'Меню «Генерація» в шапці чату (на телефоні: «Меню») перемикає пресет, вашу персону, модель і агентів для цього чату. Зміна діє з наступної відповіді.',
    },
    keywords: { en: 'model preset persona switch connection api', uk: 'модель пресет персона перемкнути підключення' },
  },

  // ── Help list: story and memory
  {
    id: 'help.dashboard',
    target: 'dash.constellation',
    open: { view: 'chat', panel: 'dashboard' },
    help: 'story',
    title: { en: 'Scene dashboard', uk: 'Дашборд сцени' },
    body: {
      en: 'With the dashboard plugin on, it keeps who is present, how each character feels about you and what they know; by default it reads the story after each reply. To open it, click a portrait in the chat and choose Dashboard.',
      uk: 'Коли плагін дашборду ввімкнений, він веде облік: хто присутній, як кожен персонаж ставиться до вас і що знає; за замовчуванням він читає історію після кожної відповіді. Щоб відкрити його, клацніть портрет у чаті й виберіть «Дашборд».',
    },
    keywords: { en: 'relationship stats attitude trust mood scene state sensor constellation', uk: 'стосунки ставлення довіра настрій стан сцени сенсор сузірʼя' },
  },
  {
    id: 'help.dashboard-relations',
    target: 'dash.relations',
    open: { view: 'chat', panel: 'dashboard' },
    help: 'story',
    title: { en: 'Relations between characters', uk: '\u0421\u0442\u043E\u0441\u0443\u043D\u043A\u0438 \u043C\u0456\u0436 \u043F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0430\u043C\u0438' },
    body: {
      en: 'Open Relations in the Dashboard to see how each character stands toward another. Pick a pair to edit either side, or open the map to trace one character\u2019s ties.',
      uk: '\u0412\u0456\u0434\u043A\u0440\u0438\u0439\u0442\u0435 \u00AB\u0421\u0442\u043E\u0441\u0443\u043D\u043A\u0438\u00BB \u0432 \u0434\u0430\u0448\u0431\u043E\u0440\u0434\u0456, \u0449\u043E\u0431 \u043F\u043E\u0431\u0430\u0447\u0438\u0442\u0438, \u044F\u043A \u043F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0456 \u0441\u0442\u0430\u0432\u043B\u044F\u0442\u044C\u0441\u044F \u043E\u0434\u043D\u0435 \u0434\u043E \u043E\u0434\u043D\u043E\u0433\u043E. \u0412\u0438\u0431\u0435\u0440\u0456\u0442\u044C \u043F\u0430\u0440\u0443, \u0449\u043E\u0431 \u0437\u043C\u0456\u043D\u0438\u0442\u0438 \u0441\u0442\u0430\u0432\u043B\u0435\u043D\u043D\u044F \u0437 \u0431\u0443\u0434\u044C-\u044F\u043A\u043E\u0433\u043E \u0431\u043E\u043A\u0443, \u0430\u0431\u043E \u0432\u0456\u0434\u043A\u0440\u0438\u0439\u0442\u0435 \u043A\u0430\u0440\u0442\u0443 \u0437\u0432\u2019\u044F\u0437\u043A\u0456\u0432 \u043F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0430.',
    },
    keywords: { en: 'relations pair ties map closeness', uk: '\u0441\u0442\u043E\u0441\u0443\u043D\u043A\u0438 \u043F\u0430\u0440\u0430 \u0437\u0432\u2019\u044F\u0437\u043A\u0438 \u043A\u0430\u0440\u0442\u0430 \u0431\u043B\u0438\u0437\u044C\u043A\u0456\u0441\u0442\u044C' },
  },
  {
    id: 'help.threads',
    target: 'dash.threads',
    open: { view: 'chat', panel: 'dashboard' },
    help: 'story',
    title: { en: 'Quests', uk: 'Квести' },
    body: {
      en: 'Quests are the open questions and promises that drive the story: main ones (what it is about now), side ones, and small everyday ones that end by themselves. A main quest can have steps. You can add your own, resolve or reopen one. When there is no room for a new one, or the story has left one alone for long, it shows up under Suggestions and waits for your answer.',
      uk: 'Квести — це відкриті питання й обіцянки, що ведуть історію: головні (про що вона зараз), побічні та дрібні буденні, що закриваються самі. Головний квест може мати кроки. Можна додавати свої, закривати й відкривати знову. Коли для нового немає місця або історія давно не торкалася старого, він з’являється серед пропозицій і чекає вашої відповіді.',
    },
    keywords: { en: 'plot quest goal promise open question', uk: 'сюжет квест ціль обіцянка питання' },
  },
  {
    id: 'help.notebook',
    target: 'dash.notebook',
    open: { view: 'chat', panel: 'dashboard' },
    help: 'story',
    title: { en: 'What a character knows about you', uk: 'Що персонаж знає про вас' },
    body: {
      en: 'The notebook lists what a character knows and how: saw it, heard it, or guesses. You can add a note, edit one, pin it or mark it important or everyday, and remove it or bring it back.',
      uk: 'Записник показує, що персонаж знає і звідки: бачив, чув чи здогадується. Можна додати нотатку, змінити її, закріпити чи позначити як важливу або буденну, видалити й повернути.',
    },
    keywords: { en: 'memory knowledge secrets blind spot knows', uk: 'памʼять знання таємниці сліпа пляма знає' },
  },
  {
    id: 'help.nudge',
    target: 'story.nudge',
    open: { view: 'chat' },
    help: 'story',
    title: { en: 'Push the story on', uk: 'Підштовхнути історію' },
    body: {
      en: 'The Story, move button next to Send (with the dashboard plugin) arms a one-time nudge: press it, then Send (an empty box works), and the next reply moves the story on. The arrow beside it picks one open quest to pull on. It appears after your second message. On a phone it is an icon and the quest choices are in the + menu. The nudge is not saved in the chat.',
      uk: 'Кнопка «Історія, рухайся» біля «Надіслати» (з плагіном дашборду) готує одноразовий поштовх: натисніть її, потім «Надіслати» (порожнє поле теж підходить), і наступна відповідь зрушить історію. Стрілка поруч дає вибрати одну відкриту сюжетну лінію. Кнопка з’являється після вашого другого повідомлення. На телефоні це значок, а вибір квесту — у меню +. У чаті поштовх не зберігається.',
    },
    keywords: { en: 'nudge advance plot continue without message', uk: 'поштовх рухати сюжет без повідомлення' },
  },
  {
    id: 'help.soul',
    target: 'soul.chars',
    open: { view: 'chat', panel: 'editor', tab: 'soul' },
    help: 'story',
    title: { en: 'Soul of a character', uk: 'Душа персонажа' },
    body: {
      en: 'A soul describes how a character reacts to you: how they feel at the start (romantic, ally, neutral or hostile), their traits and what triggers events. The dashboard uses it, and traits are fixed once you save.',
      uk: 'Душа описує, як персонаж реагує на вас: ставлення на старті (романтичне, союзник, нейтральне чи вороже), риси й те, що запускає події. Її використовує дашборд, а риси фіксуються після збереження.',
    },
    keywords: { en: 'personality rating psychology attitude traits class', uk: 'особистість оцінка психологія ставлення риси клас' },
  },
  {
    id: 'help.soul-rate',
    target: 'soul.rate',
    open: { view: 'chat', panel: 'editor', tab: 'soul' },
    help: 'story',
    title: { en: 'Let a model rate the soul', uk: 'Доручити моделі оцінити душу' },
    body: {
      en: 'Rate now (Rate again for a character that already has a soul) asks a model to propose a soul from the card. The proposal comes with Review, Accept all and Dismiss; Accept all saves it. Save soul is for one character you edited by hand. You can also add a soul by hand.',
      uk: '«Оцінити зараз» (для персонажа, що вже має душу, — «Оцінити знову») просить модель запропонувати душу за карткою. Пропозиція має кнопки «Переглянути», «Прийняти всі» й «Відхилити»; «Прийняти всі» зберігає її. «Зберегти душу» — для одного персонажа, якого ви змінили вручну. Душу можна додати й вручну.',
    },
    keywords: { en: 'auto rate generate propose', uk: 'автоматично оцінити згенерувати запропонувати' },
  },
  {
    id: 'help.library',
    target: 'litopys.title',
    open: { view: 'litopys' },
    help: 'story',
    title: { en: 'Library: the story record', uk: 'Бібліотека: запис історії' },
    body: {
      en: 'Litopys, the chronicler, writes a chapter after each scene closes and keeps facts about the story. The Library lists your chats with what it has written; open one to read, edit or correct it.',
      uk: 'Літопис, літописець, пише розділ після кожної завершеної сцени й веде факти про історію. Бібліотека показує ваші чати з тим, що він написав; відкрийте чат, щоб прочитати чи виправити запис.',
    },
    keywords: { en: 'memory summary litopys chronicler chapters lorebook record', uk: 'памʼять підсумок літопис літописець розділи запис' },
  },
  {
    id: 'help.library-views',
    target: 'lit.mode',
    open: { view: 'litopys' },
    help: 'story',
    title: { en: 'Overview or Details', uk: 'Огляд чи Деталі' },
    body: {
      en: 'Overview shows a chat’s story as a timeline of chapters with its characters beside it. Details shows the same record as tabs, from Chapters and Facts to Habits and Settings. Both edit the same record.',
      uk: '«Огляд» показує історію чату стрічкою розділів із персонажами поруч. «Деталі» показують той самий запис вкладками: від «Розділів» і «Фактів» до «Звичок» і «Налаштувань». Обидва змінюють один запис.',
    },
  },
  {
    id: 'help.facts',
    open: { view: 'litopys' },
    help: 'story',
    title: { en: 'Facts and proposals', uk: 'Факти й пропозиції' },
    body: {
      en: 'Facts are things the story has established, each with a type, a weight and who knows it; pin the important ones. Proposals are changes Litopys suggests, such as merge, retire, rewrite or pin: you accept or reject each. Switch to Details to see them as tabs.',
      uk: 'Факти — це те, що історія вже встановила, з типом, вагою й тим, хто це знає; важливі можна закріпити. Пропозиції — зміни, які радить Літопис (обʼєднати, зняти, переписати, закріпити): кожну ви приймаєте чи відхиляєте. Перемкніться на «Деталі», щоб побачити їх вкладками.',
    },
    keywords: { en: 'memory pin facts proposals accept reject retire merge', uk: 'памʼять закріпити факти пропозиції прийняти відхилити' },
  },
  {
    id: 'help.chats-map',
    target: 'lit.map',
    open: { view: 'litopys' },
    help: 'story',
    title: { en: 'Map of chats', uk: 'Мапа чатів' },
    body: {
      en: 'The map shows which chats continue which, and it is view-only. A chat linked to an earlier one carries that story over as backstory. To change links, press “Edit links on the canvas”.',
      uk: 'Мапа показує, який чат продовжує який, і призначена лише для перегляду. Чат, повʼязаний із попереднім, отримує його історію як передісторію. Щоб змінити звʼязки, натисніть «Змінити зв\'язки на полотні».',
    },
    keywords: { en: 'link continue backstory sequel previous chat graph', uk: 'звʼязати продовження передісторія попередній чат граф' },
  },
  {
    id: 'help.story-record',
    target: 'chat.story-tools',
    open: { view: 'chat', narrowPanel: 'chat-menu' },
    help: 'story',
    title: { en: 'Memory of this chat', uk: 'Пам’ять цього чату' },
    body: {
      en: 'Memory in the chat header’s Story menu (on a phone: Menu) opens the Library record of this chat in a window: chapters, facts and proposals, with an option to rebuild it from scratch.',
      uk: '«Пам’ять» у меню «Історія» в шапці чату (на телефоні: Меню) відкриває запис цього чату з Бібліотеки у вікні: розділи, факти й пропозиції, а також перебудову з нуля.',
    },
    keywords: { en: 'memory summary litopys rebuild', uk: 'памʼять підсумок літопис перебудувати' },
  },
  {
    id: 'help.world-dm',
    target: 'chat.story-tools',
    open: { view: 'chat', narrowPanel: 'chat-menu' },
    help: 'story',
    title: { en: 'World DM', uk: 'Майстер світу' },
    body: {
      en: 'World in the chat header’s Story menu (on a phone: Menu) switches on a game master for this chat. It keeps the people and places of the story in the chat’s own lorebook, and from Living world up it moves the world and brings events into the next reply. A story chat starts at the Chronicler level; pick Off to switch it off.',
      uk: '«Світ» у меню «Історія» в шапці чату (на телефоні: Меню) вмикає майстра гри для цього чату. Він записує людей і місця історії у власний лорбук чату, а від рівня «Живий світ» рухає світ і приносить події в наступну відповідь. Чат історії починає з рівня «Хроніст»; щоб вимкнути, оберіть «Вимкнено».',
    },
    keywords: { en: 'dm game master gm world lorebook events fronts chaos storyteller director anime fantasy awakening isekai magic', uk: 'майстер гри дм світ лорбук події фронти хаос оповідач режисер аніме фентезі пробудження ісекай магія' },
  },
  {
    id: 'help.author-note',
    target: 'chat.story-tools',
    open: { view: 'chat', narrowPanel: 'chat-menu' },
    help: 'story',
    title: { en: 'Author’s note', uk: 'Нотатка автора' },
    body: {
      en: 'Author’s note, in the chat header’s Story menu (on a phone: Menu), is text added to the request for this chat, at a depth you choose (messages from the end) and with a role. Use it to steer the scene.',
      uk: '«Нотатка автора» в меню «Історія» в шапці чату (на телефоні: Меню) — це текст, який додається до запиту для цього чату на обраній глибині (повідомлень від кінця) і з обраною роллю. Ним зручно скеровувати сцену.',
    },
    keywords: { en: 'authors note a/n steer instruction depth', uk: 'нотатка автора інструкція глибина' },
  },

  // ── Help list: characters and groups
  {
    id: 'help.characters',
    target: 'characters.title',
    open: { view: 'characters', list: true },
    help: 'characters',
    title: { en: 'Your characters', uk: 'Ваші персонажі' },
    body: {
      en: 'Search by name, or press Filter for tags, the creator and the order. Open a card to edit it; the message button on a card starts a new chat. To favorite a card, use ⋯ on its tile or the star in the editor; Favourites is in the folder row.',
      uk: 'Шукайте за іменем або натисніть «Фільтр»: там теги, автор і порядок. Відкрийте картку, щоб її редагувати; кнопка з повідомленням на картці починає новий чат. Щоб додати картку в обрані, скористайтеся ⋯ на її плитці чи зіркою в редакторі; «Улюблені» стоять у рядку папок.',
    },
    keywords: { en: 'cards bots list tags favorites sort', uk: 'картки боти список теги обрані сортування' },
  },
  {
    id: 'help.import',
    target: 'characters.more',
    open: { view: 'characters', list: true },
    help: 'characters',
    title: { en: 'Import cards', uk: 'Імпорт карток' },
    body: {
      en: 'Import brings in PNG or JSON character cards from files, or from a link (Chub, RisuRealm, CharaVault or a direct file link). It is in the ⋯ menu, next to the grid switch, on desktop and on a phone.',
      uk: 'Імпорт додає картки персонажів у PNG чи JSON з файлів або за посиланням (Chub, RisuRealm, CharaVault чи пряме посилання на файл). Він у меню ⋯ поруч із перемикачем вигляду, на комп’ютері й на телефоні.',
    },
    keywords: { en: 'chub png json card tavern import risu janitor download', uk: 'chub png json картка імпорт завантажити' },
  },
  {
    id: 'help.folders',
    target: 'characters.folders',
    open: { view: 'characters', list: true },
    help: 'characters',
    title: { en: 'Folders', uk: 'Папки' },
    body: {
      en: 'The folder row filters your cards: All, Favourites, each folder with its count, and No folder. Tick "folder" for a tag in Manage tags to make it one, or use New folder. To put a card in a folder, use Move to folder in its ⋯ menu or in the selection bar.',
      uk: 'Рядок папок фільтрує ваші картки: Усі, Улюблені, кожна папка з кількістю та Без папки. Щоб тег став папкою, позначте «папка» у керуванні тегами або створіть Нову папку. Щоб покласти картку в папку, скористайтеся Перенести до папки в її меню ⋯ або в панелі вибору.',
    },
    keywords: { en: 'folder folders group sort organize filter', uk: 'папка папки група сортувати фільтр' },
  },
  {
    id: 'help.card-editor',
    target: 'editor.tabs',
    open: { view: 'chat', panel: 'editor', tab: 'core' },
    help: 'characters',
    title: { en: 'The card editor', uk: 'Редактор картки' },
    body: {
      en: 'A card has seven tabs, each with its own color: Core, Profile, Soul, Memory, Lorebook, Look & voice, Advanced. A tab with several parts shows them as a smaller row below. Actions holds translation, versions, export and the rest; Chat starts a conversation with the card.',
      uk: 'У картки сім вкладок, кожна свого кольору: «Головне», «Профіль», «Душа», «Пам’ять», «Лорбук», «Вигляд і голос», «Додатково». Вкладка з кількома частинами показує їх меншим рядком нижче. У «Діях» переклад, версії, експорт та інше; «Чат» починає розмову з карткою.',
    },
    keywords: { en: 'card edit description greeting first message sprites voice core profile soul lorebook look actions export duplicate', uk: 'картка редагувати опис привітання перше повідомлення спрайти голос головне профіль душа лорбук ще' },
  },
  {
    id: 'help.groups',
    target: 'nav.groups',
    open: { view: 'groups', list: true },
    help: 'characters',
    title: { en: 'Groups', uk: 'Групи' },
    body: {
      en: 'Groups have their own section in the menu, right after Characters. A group puts several characters into one chat. Create one with New group; its editor has Overview, Members, Scene, Turns, Direction, Lore and Chats.',
      uk: 'Групи мають власний розділ у меню, одразу після «Персонажів». Група збирає кількох персонажів в один чат. Створіть її кнопкою «Нова група»; у редакторі є вкладки: огляд, учасники, сцена, черги, режисура, книги, чати.',
    },
    keywords: { en: 'multi character party ensemble group chat', uk: 'кілька персонажів компанія ансамбль груповий чат' },
  },
  {
    id: 'help.group-turns',
    open: { view: 'groups', list: true },
    help: 'characters',
    title: { en: 'Who answers in a group', uk: 'Хто відповідає в групі' },
    body: {
      en: 'In a group’s Turns tab, Generation mode is either Narrator (one reply voices everyone) or Each in turn. Who answers (by name and talkativeness, in order, or only the member you pick) applies to Each in turn. “Keep the scene going on its own” lets members keep talking without your messages.',
      uk: 'На вкладці «Черги» групи «Режим генерації» — це «Оповідач» (одна відповідь озвучує всіх) або «По черзі». «Хто відповідає» (за іменем і балакучістю, по порядку чи лише обраний вами учасник) стосується режиму «По черзі». «Сцена йде сама» дозволяє учасникам говорити далі без ваших повідомлень.',
    },
    keywords: { en: 'narrator turn order talkativeness auto mode', uk: 'оповідач черга балакучість авто режим' },
  },
  {
    id: 'help.persona',
    target: 'nav.personas',
    open: { view: 'personas' },
    help: 'characters',
    title: { en: 'Your persona', uk: 'Ваша персона' },
    body: {
      en: 'A persona is who you play: name, pronouns and description. “Use this persona” makes it your default and switches the open chat to it. To start new chats with it for certain characters, set Binding mode to “Lock to character” and tick those characters.',
      uk: 'Персона — це ви в грі: імʼя, займенники й опис. Кнопка «Грати цією персоною» робить її типовою й перемикає на неї відкритий чат. Щоб нові чати з певними персонажами починались із неї, оберіть «Режим прив’язки»: «Прив’язати до персонажа» і позначте цих персонажів.',
    },
    keywords: { en: 'user profile me player self', uk: 'профіль користувача я гравець' },
  },
  {
    id: 'help.marketplace',
    target: 'nav.marketplace',
    open: { view: 'marketplace' },
    help: 'characters',
    title: { en: 'Find new cards', uk: 'Знайти нові картки' },
    body: {
      en: 'The Marketplace searches character cards on several sites, such as Chub and RisuRealm. Open a result to read it, then import it into your characters.',
      uk: 'Маркет шукає картки персонажів на кількох сайтах, зокрема Chub і RisuRealm. Відкрийте результат, прочитайте його й імпортуйте до своїх персонажів.',
    },
    keywords: { en: 'chub risu browse download cards store', uk: 'chub risu огляд завантажити картки магазин' },
  },

  // ── Help list: world and lorebooks
  {
    id: 'help.lorebooks',
    target: 'lorebooks.title',
    open: { view: 'lorebooks' },
    help: 'world',
    title: { en: 'Lorebooks', uk: 'Лорбуки' },
    body: {
      en: 'A lorebook is a set of entries about your world. An entry joins the request when its keywords show up in the chat, or always if you set it so. Create or import books here and link them to a card in its lorebook tab.',
      uk: 'Лорбук — набір записів про ваш світ. Запис потрапляє в запит, коли в чаті зʼявляються його ключові слова, або завжди, якщо ви так налаштували. Створюйте чи імпортуйте книги тут і привʼязуйте їх до картки на вкладці lorebook.',
    },
    keywords: { en: 'world info lore book wi keys entries sillytavern', uk: 'світ інфо лор книга ключі записи' },
  },
  {
    id: 'help.lore-global',
    target: 'lore.global',
    open: { view: 'lorebooks', detail: true },
    help: 'world',
    title: { en: 'Global lorebook', uk: 'Глобальний лорбук' },
    body: {
      en: 'The Global switch adds a book to every chat, whichever character or persona is in it. Leave it off to use the book only where a card or chat links it.',
      uk: 'Перемикач «Глобальна» додає книгу в кожен чат, хоч би який персонаж чи персона там були. Вимкніть його, щоб книга працювала лише там, де її привʼязано до картки чи чату.',
    },
    keywords: { en: 'everywhere all chats always world info', uk: 'скрізь усі чати завжди' },
  },
  {
    id: 'help.lore-test',
    target: 'lore.test',
    open: { view: 'lorebooks', detail: true },
    help: 'world',
    title: { en: 'Test triggers', uk: 'Перевірити тригери' },
    body: {
      en: 'Paste a message to see which entries of a book would fire and why, or what was held back. What fired, in the chat header’s Story menu (on a phone: Menu), shows what really went into the last reply of the chat you have open, and in how many replies.',
      uk: 'Вставте повідомлення, щоб побачити, які записи книги спрацюють і чому, а що буде стримано. «Що спрацювало» в меню «Історія» шапки чату (на телефоні: Меню) показує, що справді потрапило в останню відповідь відкритого чату і в скількох відповідях.',
    },
    keywords: { en: 'keywords not firing debug why activation scan', uk: 'ключові слова не спрацьовує налагодження чому активація' },
  },
  {
    id: 'help.loreSecret',
    open: { view: 'lorebooks', detail: true },
    help: 'world',
    title: { en: 'Secret lorebook entries', uk: 'Таємні записи лорбука' },
    body: {
      en: 'In an entry, open Secret and switch on "Not everyone knows this": name who knows it, write what the others see instead, and add words that reveal it. A character who does not know gets the cover text. In a chat, What fired > Lorebooks shows who knows each secret and lets you change it.',
      uk: 'У записі відкрийте «Таємниця» і ввімкніть «Знають не всі»: вкажіть, хто знає, напишіть, що бачать інші, і додайте слова, які розкривають таємницю. Персонаж, який не знає, отримує текст-прикриття. У чаті What fired > Lorebooks показує, хто знає кожну таємницю, і дає це змінити.',
    },
    keywords: { en: 'secret hidden knows knowledge cover reveal who knows lorebook entry', uk: 'таємниця секрет знає прикриття розкрити хто знає запис лорбук' },
  },
  {
    id: 'help.remoteNote',
    open: { view: 'litopys' },
    help: 'story',
    title: { en: 'Characters in touch from elsewhere', uk: 'Персонажі на зв’язку здалеку' },
    body: {
      en: 'When someone is in touch by text, a call or video, a short line after each of your messages tells the model that only what you send reaches them, and the Dashboard flags a reply that uses more. Switch it off in Library > Litopys settings > "Note on remote contact".',
      uk: 'Коли хтось на зв’язку текстом, дзвінком чи відео, короткий рядок після кожного вашого повідомлення каже моделі, що до нього доходить лише те, що ви надсилаєте, а дашборд позначає відповідь, яка використовує більше. Вимкнути можна у Бібліотека > налаштування Літопису > «Примітка про віддалений зв’язок».',
    },
    keywords: { en: 'remote phone text call video letter elsewhere knows only what you send leak', uk: 'віддалено телефон текст дзвінок відео лист далеко знає лише що надсилаєш витік' },
  },

  // ── Help list: setup
  {
    id: 'help.presets',
    target: 'presets.title',
    open: { view: 'presets' },
    help: 'setup',
    title: { en: 'Presets', uk: 'Пресети' },
    body: {
      en: 'A preset is the set of instructions and settings the model gets with every reply. Pick one for a chat in the Generation menu of its header (on a phone: Menu), or make one the default for new chats. Stock presets are read-only: create an editable copy.',
      uk: 'Пресет — набір інструкцій і налаштувань, які модель отримує з кожною відповіддю. Виберіть його для чату в меню «Генерація» в його шапці (на телефоні: «Меню») або зробіть типовим для нових чатів. Стандартні пресети лише для читання: створіть редаговану копію.',
    },
    keywords: { en: 'prompt template instruct system prompt sillytavern', uk: 'промпт шаблон системний промпт' },
  },
  {
    id: 'help.preset-tabs',
    target: 'presets.tabs',
    open: { view: 'presets', detail: true },
    help: 'setup',
    title: { en: 'Inside a preset', uk: 'Усередині пресету' },
    body: {
      en: 'Prompt manager lists the parts of the instructions, each can be switched off. Samplers are generation settings such as temperature. Shaping is how the chat is packed for the endpoint. Utility prompts, Variables and Regex complete it. Prompt peek shows the final request.',
      uk: '«Менеджер промптів» — частини інструкцій, кожну можна вимкнути. «Семплери» — налаштування генерації, як-от температура. «Формування» — як чат пакується для сервера. Ще є Utility prompts, Variables і «Регекс». «Підглянути промпт» показує підсумковий запит.',
    },
    keywords: { en: 'samplers temperature top p sections regex variables utility', uk: 'семплери температура секції змінні регекс' },
  },
  {
    id: 'help.shortcuts',
    target: 'shortcuts.new',
    open: { view: 'quickreplies' },
    help: 'setup',
    title: { en: 'Shortcuts', uk: 'Швидкі відповіді' },
    body: {
      en: 'A shortcut is a ready-made message on a button above the message box. Make sets of them here; each can send at once or insert into the box, and can run by itself on an event. The bar stays hidden until you switch on Shortcuts in the composer’s + menu (and the set’s Show by the message box). Enabled sets also work as / commands.',
      uk: 'Швидка відповідь — готове повідомлення на кнопці над полем введення. Тут ви складаєте набори; кожна може надсилатись одразу або вставлятись у поле й може запускатись сама за подією. Смуга прихована, доки ви не ввімкнете «Швидкі відповіді» в меню + біля поля введення (і «Показувати біля поля повідомлення» в наборі). Увімкнені набори також працюють як команди з /.',
    },
    keywords: { en: 'quick replies qr buttons canned messages', uk: 'швидкі відповіді кнопки готові повідомлення' },
  },
  {
    id: 'help.tools',
    target: 'nav.extensions',
    open: { view: 'extensions' },
    help: 'setup',
    title: { en: 'Tools', uk: 'Інструменти' },
    body: {
      en: 'Tools collects regex scripts, translation, image generation, voice (TTS), the Data Bank for files, backgrounds, MCP and plugins, in three groups: Tools for the model, Text and voice, System.',
      uk: '«Інструменти» збирають regex-скрипти, переклад, генерацію зображень, озвучення (TTS), Data Bank для файлів, фони, MCP і плагіни, у трьох групах: «Інструменти для моделі», «Текст і голос», «Система».',
    },
    keywords: { en: 'regex translation tts image generation data bank mcp plugins extensions', uk: 'регекс переклад озвучення зображення банк даних плагіни розширення' },
  },
  {
    id: 'help.settings',
    open: { view: 'settings' },
    help: 'setup',
    title: { en: 'Settings', uk: 'Налаштування' },
    body: {
      en: 'Settings hold appearance (language, theme, font, text size, width, text colours, custom CSS, with a sample of a chat beside them), chat behaviour, streaming, Import and My data. Import takes presets, characters, regex, lorebooks and chat JSONL; a backup zip is restored in My data. The search finds settings and jumps to them. Models are in Game setup → Models; connections are set up in the Settings of the shell around this app. The shell’s Settings also list this app under App settings and open these settings.',
      uk: 'У налаштуваннях: вигляд (мова, тема, шрифт, розмір тексту, ширина, кольори тексту, власний CSS, поруч зразок чату), поведінка чату, показ відповідей, «Імпорт» і «Мої дані». «Імпорт» приймає пресети, персонажів, regex, лорбуки й чати у JSONL; zip-копію відновлюють у «Моїх даних». Пошук знаходить налаштування й переходить до них. Моделі — у «Налаштувати гру» → «Моделі»; підключення налаштовуються в «Налаштуваннях» оболонки навколо цього застосунку. Оболонка також показує цей застосунок у групі «Налаштування застосунків» і відкриває ці налаштування.',
    },
    keywords: { en: 'theme font language dark light css import sillytavern api key model connection', uk: 'тема шрифт мова темна світла css імпорт api ключ модель підключення' },
  },

  // ── Help list: help
  {
    id: 'help.molfar',
    target: 'home.ask',
    open: { view: 'home' },
    help: 'help',
    title: { en: 'With Molfar', uk: 'З Мольфаром' },
    body: {
      en: 'The With Molfar button in the Home header opens Molfar, the built-in assistant, with a draft for a new character card: write your idea after it and send. Molfar works in your workshop on characters, dashboards and plugins. In Lorebooks, the With Molfar button builds a lorebook with you.',
      uk: '«З Мольфаром» у заголовку Головної відкриває Мольфара, вбудованого помічника, з чернеткою нової картки персонажа: допишіть свою ідею і надішліть. Мольфар працює у вашій майстерні над персонажами, дашбордами й плагінами. У Лорбуках кнопка «З Мольфаром» створює лорбук разом із вами.',
    },
    keywords: { en: 'assistant agent ai helper build create', uk: 'помічник агент створити допомога' },
  },

  {
    id: 'help.home-customize',
    target: 'home.customize',
    open: { view: 'home' },
    help: 'help',
    keywords: { en: 'customize move resize hide blocks reorder layout home start page', uk: 'налаштувати переставити розмір сховати блоки розташування головна сторінка' },
    title: { en: 'Customize Home', uk: 'Налаштування Головної' },
    body: {
      en: 'Customize moves, resizes and hides the blocks of the start page. Changes are saved as you make them. Hidden blocks wait in the tray, where Restore brings one back, and Reset to default puts the page back as it was. The Marketplace suggestion has its own switch there.',
      uk: 'Налаштувати переставляє, змінює розмір і ховає блоки стартової сторінки. Зміни зберігаються одразу. Приховані блоки чекають у лотку, де «Повернути» повертає один із них, а «Скинути до типового» повертає сторінку як було. Підбірка з Маркетплейсу має власний перемикач.',
    },
    where: { en: 'The Customize button in the Home header.', uk: 'Кнопка «Налаштувати» у заголовку Головної.' },
  },

  // ── Tour steps that are not help items
  {
    id: 'tour.menu.tools',
    target: 'menu.tools',
    title: { en: 'Tools for this chat', uk: 'Інструменти чату' },
    body: {
      en: 'Convert to group, Branches, Bookmarks and the looks of this chat. Author’s note, Memory, World and What fired are in the Story menu of the chat header (on a phone, on top of this menu).',
      uk: 'Перетворення на групу, гілки, закладки й вигляд цього чату. «Нотатка автора», «Пам’ять», «Світ» і «Що спрацювало» — у меню «Історія» в шапці (на телефоні — угорі цього меню).',
    },
  },
  {
    id: 'tour.menu.manage',
    target: 'menu.manage',
    title: { en: 'The chat as a whole', uk: 'Чат загалом' },
    body: {
      en: 'Start a new chat or continue in a new one, rename or export this chat, manage its files; below that, archive it, delete messages or delete the chat.',
      uk: 'Почати новий чат або продовжити в новому, перейменувати чи експортувати цей, керувати його файлами; нижче — архів, видалення повідомлень чи чату.',
    },
  },
  {
    id: 'tour.dash.constellation',
    target: 'dash.constellation',
    title: { en: 'Constellation', uk: 'Сузірʼя' },
    body: {
      en: 'The Constellation names how this character feels about you, for example Friendship or Romance. Further out means warmer.',
      uk: 'Сузірʼя називає, як цей персонаж ставиться до вас, наприклад «Дружба» чи «Романтика». Чим далі від центру, тим тепліше.',
    },
  },
  {
    id: 'tour.dash.settings',
    target: 'dash.settings',
    title: { en: 'Dashboard settings', uk: 'Налаштування панелі' },
    body: {
      en: 'Choose how the state is updated (after each reply, inside the reply, or by hand), which model reads the story and what goes into the prompt.',
      uk: 'Тут обирають, як оновлюється стан (після кожної відповіді, всередині відповіді чи вручну), яка модель читає історію і що потрапляє в промпт.',
    },
  },
  {
    id: 'tour.soul.attitude',
    target: 'soul.attitude',
    title: { en: 'Attitude at the start', uk: 'Ставлення на старті' },
    body: {
      en: 'The class says how the character treats you when the story starts, and the start values (from -20 to +20) say where each feeling begins. The story moves them from there.',
      uk: 'Клас каже, як персонаж ставиться до вас на початку історії, а стартові значення (від -20 до +20) — з чого починається кожне почуття. Далі їх рухає історія.',
    },
  },
  {
    id: 'tour.soul.save',
    target: 'soul.save',
    title: { en: 'Save the soul', uk: 'Зберегти душу' },
    body: {
      en: 'Changes you make by hand count after Save soul (Accept all saves a proposal for you). Changing traits affects the next turns of every chat with this card.',
      uk: 'Зміни, які ви робите вручну, діють після «Зберегти душу» («Прийняти всі» зберігає пропозицію за вас). Зміна рис впливає на наступні ходи в усіх чатах із цією карткою.',
    },
  },
  {
    id: 'tour.lit.settings',
    target: 'lit.settings',
    title: { en: 'How the record is written', uk: 'Як пишеться запис' },
    body: {
      en: 'The gear sets whether chapters are written and placed in the prompt automatically, how many tokens the record may take, and which model writes it.',
      uk: 'Шестерня налаштовує, чи пишуться розділи й чи додаються до промпту автоматично, скільки токенів може займати запис і яка модель його пише.',
    },
  },
  {
    id: 'tour.groups.list',
    target: 'groups.title',
    title: { en: 'Your groups', uk: 'Ваші групи' },
    body: {
      en: 'Open a group to edit its members, scene and turns. The ⋯ on a tile starts a new chat with the group.',
      uk: 'Відкрийте групу, щоб змінити учасників, сцену й черги. Знак ⋯ на плитці починає новий чат із групою.',
    },
  },
  {
    id: 'tour.groups.create',
    target: 'groups.create',
    title: { en: 'Make a group', uk: 'Створити групу' },
    body: {
      en: 'Pick at least two characters; the name is optional. The group opens as a chat. How they answer is set later in the group’s editor, Turns tab.',
      uk: 'Виберіть щонайменше двох персонажів; назва не обов’язкова. Група відкриється як чат. Як вони відповідають, налаштовується потім у редакторі групи, на вкладці «Черги».',
    },
  },
  {
    id: 'tour.lore.new',
    target: 'lore.new',
    title: { en: 'A new lorebook', uk: 'Новий лорбук' },
    body: {
      en: 'The + makes an empty book, builds one together with Molfar, or imports a book from a file.',
      uk: 'Плюс створює порожню книгу, робить її разом із Мольфаром або імпортує з файлу.',
    },
  },
  {
    id: 'tour.preset.peek',
    target: 'presets.peek',
    title: { en: 'Prompt peek', uk: 'Підглянути промпт' },
    body: {
      en: 'Shows the final request this preset builds for a chat, so you can see what the model really gets.',
      uk: 'Показує підсумковий запит, який цей пресет складає для чату, тож видно, що модель справді отримує.',
    },
  },
]

/** The tips as the app uses them: the hand-written ones plus the long articles of help-articles.json. */
export const TIPS: Tip[] = mergeArticles(HAND_TIPS, articles.entries as unknown as ArticleEntry[])

export const TOURS: Tour[] = [
  {
    id: 'canvas.links',
    place: 'canvas.links',
    steps: ['tour.canvas.boards', 'tour.canvas.shelf', 'tour.canvas.board', 'tour.canvas.mode'],
  },
  {
    id: 'canvas.prompt',
    place: 'canvas.prompt',
    steps: ['tour.prompt.chat', 'tour.prompt.part', 'tour.prompt.total', 'tour.prompt.details'],
  },
  {
    id: 'composer',
    place: 'chat',
    auto: true,
    steps: ['tour.composer.input', 'tour.composer.options', 'tour.composer.send'],
  },
  {
    id: 'chat.menu',
    place: 'chat.menu',
    steps: ['tour.menu.tools', 'tour.menu.manage', 'help.switcher'],
  },
  {
    id: 'dashboard',
    place: 'dashboard',
    steps: ['tour.dash.constellation', 'help.threads', 'help.notebook', 'tour.dash.settings'],
  },
  {
    id: 'soul',
    place: 'soul',
    steps: ['help.soul', 'help.soul-rate', 'tour.soul.attitude', 'tour.soul.save'],
  },
  {
    id: 'litopys',
    place: 'litopys',
    steps: ['help.library', 'help.library-views', 'help.chats-map', 'tour.lit.settings'],
  },
  {
    id: 'characters',
    place: 'characters',
    steps: ['help.characters', 'help.import'],
  },
  {
    id: 'groups',
    place: 'groups',
    steps: ['tour.groups.list', 'tour.groups.create'],
  },
  {
    id: 'lorebooks',
    place: 'lorebooks',
    steps: ['help.lorebooks', 'tour.lore.new', 'help.lore-global', 'help.lore-test'],
  },
  {
    id: 'presets',
    place: 'presets',
    steps: ['help.presets', 'help.preset-tabs', 'tour.preset.peek'],
  },
]
