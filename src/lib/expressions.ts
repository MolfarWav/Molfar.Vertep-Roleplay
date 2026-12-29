/**
 * Expression detection for character sprites — keyword rules over the latest
 * character message (the classifier-free approach: offline, no token spend).
 *
 * Labels are the sprite-pack naming convention (sprite files are named for
 * the emotion they show), so a pack dropped in unchanged resolves. Each rule
 * also carries synonym stems, which is how informally named sprites
 * ("happy.png", "angry.png") still resolve to the label that fired.
 *
 * Which of the matched labels wins is scored (`readEmotion`): the end of a
 * reply counts more than its start, narration more than speech, and a word
 * under a "not" or about the user ("your smile") does not count. Order here
 * breaks a tie, so narrow emotions come before the broad ones they would
 * otherwise be swallowed by.
 */
const RULES: [string, RegExp, string][] = [
  ['grief', /\b(grief|griev|mourn|bereav|anguish)/i, 'grieving mourning'],
  ['remorse', /\b(remorse|regret|guilt|guilty|apolog|ashamed|shame)/i, 'regret guilt sorry'],
  ['amusement', /\b(burst (?:out|into)|doubled? over|wheez|clutch\w* (?:her|his|their) (?:stomach|sides|belly)|threw (?:her|his|their) head back|haha|lol\b|laugh|chuckl|cackl|snicker|snort|giggl|amused|amusement)/i, 'amused laugh laughing'],
  ['embarrassment', /\b(heat (?:\w+ ){0,2}(?:in|to|into|up|across) (?:her|his|their) (?:cheeks|face|ears)|duck\w* (?:her|his|their) head|(?:gaze|eyes) (?:\w+ )?(?:fell|dropp\w*|drop) to|tips? of (?:her|his|their) ears|could(?:n[’']t| not) meet|embarrass|blush|fluster|sheepish|bashful|shy\b|shyly|shyness|cheeks (?:burn|flush|redden|warm|heat|go pink|turn))/i, 'embarrassed blush shy flustered'],
  ['excitement', /\b(excit|thrill|eager|ecstatic|elated|giddy)/i, 'excited thrilled'],
  ['nervousness', /\b(nervous|anxious|uneasy|fret|jitter|fidget|worr)/i, 'nervous worried anxious'],
  ['confusion', /\b(confus|puzzl|bewilder|baffl|perplex)/i, 'confused puzzled'],
  ['curiosity', /\b(curio|intrigu|inquisit|wonder(?!ful))/i, 'curious intrigued'],
  ['realization', /\b(realiz|realis|dawn(?:s|ed)? on|it clicks)/i, 'realize realization'],
  ['relief', /\b(relief|reliev|unclench|tension (?:leaves|drains|eases))/i, 'relieved'],
  ['gratitude', /\b(thank|grateful|gratitude|appreciat)/i, 'thankful grateful'],
  ['admiration', /\b(admir|awe\b|awed|impress|marvel)/i, 'awe impressed'],
  ['pride', /\b(proud|pride|smug(?!g)|boast|preen)/i, 'proud smug smirk'],
  ['desire', /\b(desire|lust(?!er|re)|crave|yearn|long for|hunger for)/i, 'lust craving'],
  ['disappointment', /\b(disappoint|let down|dishearten|deflat)/i, 'disappointed'],
  ['disapproval', /\b(disapprov|scowl|glare|tsk)/i, 'disapproving frown'],
  ['annoyance', /\b(annoy|irritat|exasperat|huff|scoff)/i, 'annoyed irritated'],
  ['disgust', /\b(lip curl\w*|(?:upper )?lip (?:\w+ )?curled|bad taste|ew+\b|yuck|gross\b|recoil\w* (?:from|at) the (?:smell|stench|sight)|stench|bile\b|disgust|repuls|revolt|nausea|sicken|gag(?:s|ged)\b|wrinkl\w* (?:his|her|their) nose)/i, 'disgusted'],
  ['approval', /\b(approv|nods|nodded|well done)/i, 'approving agree nod'],
  ['caring', /\b(caring|tender|comfort|soothe|nurtur)/i, 'tender comfort'],
  ['optimism', /\b(optimis|hopeful|upbeat|bright side)/i, 'hopeful'],
  ['anger', /\b((?:jaw|teeth) (?:tighten|clench|set|grit)\w*|grit\w* (?:her|his|their) teeth|nostrils|fists? (?:clench|ball|curl)\w*|brows? (?:snapp\w*|drew|slamm\w*) (?:together|down)|eyes (?:narrow|blaz|flash)\w*|through (?:gritted|clenched) teeth|get out(?! of)\b|hiss(?:es|ed|ing)?\b|anger|angry|furious|fury|rage[sd]?\b|raging|yell(?:s|ed|ing)?\b|shout|snarl|growl|seeth|slam(?:s|med|ming)?\b|snap(?:s|ped) (?:at|back)\b|clench\w* (?:his|her|their) (?:fist|jaw|teeth))/i, 'angry mad rage furious'],
  ['fear', /\b((?:face|cheeks) (?:\w+ )?(?:lost|drain\w*|pal\w*|went (?:white|pale))|blood (?:drain|ran|froze)\w*|held (?:her|his|their) breath|(?:back|stumbl)\w* away|heart (?:\w+ )?(?:hammer|pound|rac|thud|leap)\w*|cold (?:wave|sweat|dread)|every muscle (?:rigid|tense)|could(?:n[’']t| not) move|shrank|shrink|scare|fear(?!less)|afraid|terrif|frighten|trembl|shiver|panic|dread(?!lock)|cower|flinch)/i, 'scared afraid terror'],
  ['surprise', /\b(eyebrows? (?:\w+ )?(?:shot|shoot\w*|rose|flew|climb\w*)|blink(?:s|ed) (?:twice|once|several|a few)|mouth (?:fell|falls|hung|hangs|dropp\w*) open|froze mid|stopped (?:halfway|mid|short)|double.take|simply stared|speechless|surpris|shock|astonish|gasp|wide.?eye|eyes? (?:\w+ )?wide|startl|stun(?:s|ned)?\b|jaw drop)/i, 'surprised shock startled stunned'],
  ['sadness', /\b(voice (?:broke|crack\w*|caught)|swallow\w* hard|shoulders (?:slump|sag|droop|shook)\w*|lump in (?:her|his|their) throat|sting (?:in|behind) (?:her|his|their) eyes|lip (?:quiver|trembl|wobbl)\w*|(?:light|life) (?:\w+ )?(?:gone from|left|drained from) (?:her|his|their) eyes|sniffl|sad(?!dl)|sorrow|cry\b|cries|cried|crying|tears|teary|weep|wept|sob(?:s|bed|bing)?\b|melanchol|heartbroken)/i, 'sad sorrow crying tears'],
  ['love', /\b((?:tuck|brush)\w* (?:a |the )?(?:\w+ )?(?:strand|lock|hair) |press\w* (?:her|his|their) lips to|forehead (?:to|against) (?:her|his|theirs|hers)|(?:lac|intertwin|entwin)\w* (?:her|his|their) fingers|held? (?:her|him|them) close|hug(?:s|ged|ging)?\b|love|loving|adore|affection|kiss|embrace|cherish|nuzzl)/i, 'affection heart'],
  ['smirk', /\b((?:one )?(?:side|corner) of (?:her|his|their) (?:mouth|lips?) (?:\w+ )?(?:curv|curl|twitch|quirk|tug|tilt|lift|tick|hitch)\w*|half.smile|crooked (?:smile|grin)|lopsided|arch\w* (?:an|one) (?:eye)?brow|told you so|wink(?:s|ed|ing)?\b|smirk|sly(?:ly)?\b|coy(?:ly)?\b|cocky|wry(?:ly)?\b|mischiev|teas(?:es|ed|ing)\b)/i, 'smirking sly cocky teasing'],
  ['joy', /\b(corners of (?:her|his|their) (?:mouth|lips|eyes) (?:\w+ )?(?:lift|curv|turn|crinkl|tug)\w*|eyes (?:lit|light|crinkl|sparkl|shone)\w*|face (?:lit|brighten)\w*|happy|happi|joy|smil|grin(?:s|ned|ning)?\b|cheer|delight|beam(?:s|ed|ing)?\b)/i, 'happy smile cheerful delight grin'],
  // outside the common pack naming, but frequently authored by hand
  ['thinking', /\b(think|ponder|consider(?!at|abl)|contemplat|muse[sd]?\b|hmm)/i, 'thoughtful ponder'],
  ['determined', /\b(determin|resolv|steadfast|unwaver|resolute)/i, 'resolve determination'],
  ['hurt', /\b(hurt|pain(?!t)|wound|winc|grimac|ache|suffer)/i, 'pain wounded'],
  ['sleepy', /\b(blink\w* (?:heavily|slowly|sleep\w*)|head (?:\w+ )?(?:bobb|droop|loll|nodd)\w*|rubb?(?:s|ed|ing)? (?:at )?(?:her|his|their) eyes|stifl\w* (?:a )?yawn|unfocused|blanket (?:\w+ ){0,3}(?:chin|shoulders)|five more minutes|eyes (?:\w+ )?(?:slid|drift|flutter)\w* (?:shut|closed)|sleepy|sleepily|drows|yawn|doz(?:es|ed|ing)\b|nod(?:s|ded|ding) off|exhausted|half.?asleep|eyelids)/i, 'tired drowsy asleep yawning'],
]

/** Ukrainian and Russian stems for the same labels: a stem matches the START
 *  of a word (`\b` does not see Cyrillic letters, so the start is checked
 *  with \p{L}). Each stem sits under one label only, and short or ambiguous
 *  stems are spelled out ("злий", not "зл", which also starts "злива").
 *  `stem!a|b` = not before those letters ("біль!ш": pain, never "більше");
 *  `_` = the next word, or the one after it ("очі_розшир": "очі її розширились"). */
const CYRILLIC: Record<string, string> = {
  grief: 'скорбот скорб оплак втрат траур утрат погребальн горе!т|л|ц|ст',
  remorse: 'каятт розкаян провин винн перепрош вибач раская виноват винов совест извин прости сожале угрыз позор',
  amusement: 'хаха хихи смішн смішк смію регоч регіт жартів забавн смешн смеюсь смеёт смеет хохоч шутл сміх засмі розсмі сміє сміял хіхік захихот смех засмея рассмея смеял посмеив захохот хихик пирсн зарег регот реготн розрегот покотилася_зі покотився_зі зі_сміху від_сміху за_живіт расхохот прысну смешок покатился_со покатилась_со от_смеха со_смеху за_живот',
  embarrassment: 'сором ніяков почервон червоніє зашарі соромл збентеж смущ стыдл краснее покрасн застенч неловк робко конфуз щоки_спалах щоки_запал щоки_горі рум’ян рум\'ян зарум щёки_вспых щеки_вспых щёки_горя щеки_горя румян зардел потупи палають_щок палали_щок щоки_пала щоки_рожев відвела_погляд відвів_погляд опустив_очі опустила_очі опустив_погляд опустила_погляд сховала_обличч сховав_обличч затулил_обличч зіщул м\'яла_край краєчок_рукав щёки_пыла щеки_пыла щёки_розов щеки_розов отвела_взгляд отвёл_взгляд отвел_взгляд опустила_глаза опустил_глаза опустила_взгляд опустил_взгляд спрятала_лиц кончики_ушей кінчики_вух',
  excitement: 'захопл збудж схвильов піднесен ентузіаз нетерпляч трепет возбужд взволнов восторг энтузиаз нетерпел воодушев трепещ ',
  nervousness: 'нервов нервув тривож хвилю занепоко метушл нервн тревож волнует волнуюсь беспоко суетл',
  confusion: 'розгубл спантел заплута непорозум розгублен растерян озадач запутан недоуме сконфуж',
  curiosity: 'цікав заінтриг допитл розпиту любопыт заинтриг пытлив интересу расспраш',
  realization: 'усвідом осяян осінил раптом зрозум прозрі здогада осозна озарен осенил прозре догада внезапно понял',
  relief: 'полегш відлягл розслаб видихн облегч отлегл расслаб выдохн ',
  gratitude: 'дякую дякує вдячн подяк ціную благодар спасиб признательн ценю',
  admiration: 'захоплен вражен благогов замилув восхищ впечатл благогов любуется любуясь',
  pride: 'пишаю пишає горд зарозум хвальк чванл самовдоволен горж хваст тщеслав самодовол чван важнича зазна!ч|в|л',
  desire: 'жадан жадає пристрасн пожадл хтив прагне жажд страстн похот вожделе томлен',
  disappointment: 'розчаров пригнічен пригноб зневір засмуч похмур прикро разочаров удруч отчаян расстро опустош мрачн',
  disapproval: 'несхвальн осуд насуп нахмур зневажл докірл неодобр осужда хмур презрит укоризн',
  annoyance: 'дратує дратуєт роздрат подразн бурч фирк обурю незадовол раздраж досад бурч фырк возмущ недовол',
  disgust: 'огид відраз нудот мерзен мерзот бридк гидлив отвращ омерз брезг тошнот противн гадк мерзк скриви морщить_ніс зморщи_ніс поморщ сморщи_нос скривил нудить тошнит гидот гидк морщачи_ніс морщачи_нос скривив_губ скривила_губ відвернула_ніс затулив_ніс затулила_ніс мерзость брезглив зажал_нос зажала_нос морща_нос',
  approval: 'схвальн схвал погодж кива кивну згодн молодець одобр соглаша кивает кивнул кивну согласн похвал молодец',
  caring: 'турбот заспокоює втіша пестл піклу забот утеша успокаива ласков опека опекает жалеет',
  optimism: 'оптиміст надія надію сподіва вірю оптимист надежд надеюсь верю',
  anger: 'гнів злий зліст злюс розлюч гарч скажен гнев злой злоб злост ярост бешен кричит рычит взбешен злюсь разозл лют!ий|ого|ому|нев крич закрич розсерд серди роздратован гримн грюкн гаркн злісн стисну_кулак рассерд рявкн закричал сжал_кулак сквозь_зуб крізь_зуб щелеп стиснув_кулак стиснула_кулак стиснуті_кулак ніздр жовна звузил_очі процідив процідила гуркотом_відлет ударив_кулак ударила_кулак грюкнул челюст ноздр желвак процедил ударил_кулак хлопнул_двер хлопнула_двер сжатые_кулак перешёл_черту перешел_черту убирайся забирайся',
  fear: 'страх боюс боїт боязк жах лякає ляка переляк тремт тряс паніку панік ужас испуг боюсь боит дрож паник пуга!л злякал злякан налякан затремт затряс здригн испуган задрож вздрагив зблід поблід притиснулась_спин притиснувшись_спин позадкув затамув серце_калат серце_закалат серце_впал холодний_піт затаїв_подих затаїла_подих похолол задкува побледн вжал попятил затаил_дыхан затаила_дыхан сердце_заколот сердце_ушло холодный_пот похолодел зажмур отпрян відсахн',
  surprise: 'здивов подив!ив|ил|ля|ис|ит|лю ахну ошелеш приголомш вражено удивл изумл остолбен ошелом вздрогн поражен шок!о очі_розшир очі_округл очі_кругл роззяв остовп глаза_расшир глаза_округл глаза_распахн разину ахает піднялися_бров підняв_бров підняла_бров брови_злетіл брови_підня відкритим_рот рота_відкри не_вірячи витріщ кліпнул завмер_з завмерла_з приоткрыл_рот приоткрыла_рот с_открытым_рот поднял_бров подняла_бров брови_взлет брови_полез брови_подня не_веря уставил вытаращ моргнул_нескольк застыл_на застыла_на',
  sadness: 'сумн сумує сумом журб сльоз схлип плач рида печал меланхол груст слез слёз всхлип рыда тоск уныл уныни смутн заплака розплака сліз зажур розплач заплак расплак слезин голос_надлом голос_зірв плечі_опуст плечі_поник опустились_плеч ком_у_горл клубок_у_горл важко_зітхн важкий_видих погляд_згас очі_згас голос_дрогнул голос_сорвал плечи_опуст плечи_поник комок_в_горл ком_в_горл тяжело_вздохн взгляд_потух глаза_потух очі_защип',
  love: 'любл коха ніжн обійм поцілу цілує прихильн любим нежн обним поцелу целует привязан пригорн притул!ився|илась|илася поцілув закохан обня обійня прижал влюбл влюблён поцело до_губ до_своїх_губ ніжніст притисну_до погладив погладила пасмо_за_вухо прядь_за_ухо переплела_пальц переплів_пальц моє_все к_губам теплотой теплом_дивив погладил прижалась_к прижался_к переплел',
  joy: 'щаст радісн радіє радий радо усміх усміш посміх весел счаст радост радуе обрадов улыб всміх всміш зрад засяя сяє просия засия сияет посмішк усмішк радощ куточк_губ_підня куточк_рот_підня задоволен примружився_задовол очі_заблищ очі_засяя уголк_губ_приподн глаза_засия глаза_заблест',
  thinking: 'дума обдум роздум розмірков замисл прикида размышл задум обдум раздум',
  determined: 'рішуч наполегл твердо непохитн цілеспрям решит решимост настойчив твёрдо непоколеб целеустрем',
  hurt: 'болить боля поранен рана скавч стогн мучу стражда гримас больно ранен ранит стон страда біль!ш боль!ш скулит скулил',
  smirk: 'ухмил вишкір усміх_кутик хитро_посмі хитро_всмі хитро_усмі лукав_посмі лукав_всмі лукав_усмі криво_посмі криво_всмі криво_усмі єхидн глузлив підморг ухмыл усмех хитро_улыб лукав_улыб криво_улыб ехидн подмиг хмикнул_сам крива_посмішк кривою_посмішк крива_усмішк кутик_губ_сіпн кутик_рот_сіпн куток_рот_підня підняв_одну_бров підняла_одну_бров усмішк_кутик уголок_рта_дерн уголок_губ_дерн уголком_рта уголок_рта_пополз кривая_улыбк кривую_ухмылк',
  sleepy: 'позіх сонно сонн!и|я сонний засина засну дрімає дрімот задріма задрім повіки зева!к зевн сонлив засыпа заснул дремл дремот задрем веки заплющувал злипал склепил голова_впал клює_носом клював_носом клювала_носом хилило п\'ять_хвилин напівсон крізь_сон слипал клевал_носом клевала_носом глаза_закрыва полусонн сквозь_сон пять_минут ещё_пять потёр_глаза потерла_глаза потёрла_глаза тер_очі потер_очі потерла_очі',
}
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** One stem of the table as a pattern (see the notes above it). */
const stemRe = (stem: string): string => {
  const [word, not] = stem.split('!')
  const body = word!.split('_').map(escapeRe).join('\\p{L}*(?:\\s+\\p{L}+)?\\s+')
  return not ? `${body}(?!${not.split('|').map(escapeRe).join('|')})` : body
}
const CYRILLIC_RE: Record<string, RegExp> = Object.fromEntries(
  Object.entries(CYRILLIC).map(([label, stems]) => [
    label,
    new RegExp(`(?<!\\p{L})(?:${[...new Set(stems.split(/\s+/).filter(Boolean))].map(stemRe).join('|')})`, 'iu'),
  ]),
)

/** The pack naming a sprite set is expected to use. Offered as the starting
 *  slot list in the editor so a pack drops in without hand-typing names. */
export const STANDARD_EXPRESSIONS: string[] = [...RULES.map(([label]) => label), 'neutral']

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

// ── Reading the emotion ──

/** Words a Dashboard mood uses and prose rarely means as an emotion ("warm", "content"): read in a mood only. */
const MOOD_WORDS: [string, RegExp][] = [
  ['nervousness', /\b(wary|tense|guarded|cautious|on edge|restless|apprehens|uncertain|hesita|insecure|stress)/i],
  ['embarrassment', /\b(awkward|self.conscious|timid|vulnerable)/i],
  ['amusement', /\b(playful|entertained)/i],
  ['smirk', /\b(flirt|sarcas|triumph|confident)/i],
  ['desire', /\b(seduc|arous|passion|heated|needy|hungry)/i],
  ['love', /\b(warm|fond|devoted|intimate|smitten)/i],
  ['joy', /\b(content(?:ed)?\b|pleased|bright|glad|friendly|light.?hearted|satisf)/i],
  ['sadness', /\b(lonely|gloom|somber|wistful|nostalg|subdued|downcast|dejected|hopeless)/i],
  ['annoyance', /\b(frustrat|impatient|grump|defensive|resent|bitter)/i],
  ['anger', /\b(hostile|outraged|livid|wrath)/i],
  ['disgust', /\b(contempt|scorn)/i],
  ['sleepy', /\b(tired|weary|exhaust|fatigu)/i],
  ['confusion', /\b(torn|conflicted|disorient)/i],
  ['thinking', /\b(pensive|reflective|focused|distract)/i],
  ['determined', /\b(stubborn|firm\b|defiant)/i],
  ['neutral', /\b(calm|compos|neutral|seren|peaceful|relax|quiet|collected|indifferent|stoic)/i],
]

/** Right before an emotion word: it is denied ("not afraid", "більше не злиться"), or it is the user's ("your smile"). */
const DENIED = /(?:(?<!\p{L})(?:not|never|no|nor|without|hardly|isn[’']t|wasn[’']t|aren[’']t|weren[’']t|don[’']t|doesn[’']t|didn[’']t|won[’']t|не|ні|ані|без|нет|ни)\s+(?:(?:longer|a|an|any|the|so|too|very|really|even|feel|дуже|надто|зовсім|такий|така|очень|совсем|слишком|жодного|жодної)\s+){0,2})$/iu
/** A double denial says yes: "не могла не всміхнутися". */
const DOUBLE = /(?<!\p{L})(?:не\s+(?:м[іо][гж]\p{L}*|удержал\p{L}*,?\s+чтобы)\s+не|(?:could|can)(?:n[’']t| ?not) (?:help )?but)\s+$/iu
const YOURS = /(?<!\p{L})(?:your|тво\p{L}{1,3}|ваш\p{L}{0,3})\s+$/iu

/** A mood the Dashboard read for a reply: its words, and whether that reply changed it. */
export interface MoodRead { text: string; changed: boolean }

const SPEECH_WEIGHT = 0.5
/** What one sentence further from the end is worth, and the least any sentence is. */
const FADE = 0.8
const FADE_MIN = 0.2

/** The parts of a message that are speech: in quotes, or outside the *actions* when it has no quotes. */
function speechSpans(text: string): [number, number][] {
  const quoted = [...text.matchAll(/"[^"\n]+"|“[^”\n]+”|«[^»\n]+»|„[^“”\n]+[“”]/g)].map((m): [number, number] => [m.index, m.index + m[0].length])
  if (quoted.length) return quoted
  const acts = [...text.matchAll(/\*[^*\n]+\*/g)].map((m): [number, number] => [m.index, m.index + m[0].length])
  if (!acts.length) return []
  const out: [number, number][] = []
  let from = 0
  for (const [a, b] of acts) { if (a > from) out.push([from, a]); from = b }
  if (from < text.length) out.push([from, text.length])
  return out
}

/** Every rule with the global flag, for `matchAll`. */
const SCAN: { label: string; res: RegExp[] }[] = RULES.map(([label, re]) => ({
  label,
  res: [re, CYRILLIC_RE[label]].filter((r): r is RegExp => !!r).map((r) => new RegExp(r.source, r.flags.includes('g') ? r.flags : `${r.flags}g`)),
}))
const ORDER = new Map<string, number>([...RULES.map(([l], i): [string, number] => [l, i]), ['neutral', RULES.length]])

/** A second and a third word for the same emotion in one sentence add a little; more add nothing. */
const REPEAT_WEIGHT = 0.25

/** What the words of a text weigh per label: per sentence its strongest word, plus a little for others beside it. */
function weigh(text: string): Map<string, number> {
  const score = new Map<string, number>()
  // where each sentence ends
  const ends = [...text.matchAll(/[.!?…]+["”»*)]*(?=\s|$)|\n+/g)].map((m) => m.index + m[0].length)
  if (ends[ends.length - 1] !== text.length && text.slice(ends[ends.length - 1] ?? 0).trim()) ends.push(text.length)
  let speech: [number, number][] | null = null
  for (const { label, res } of SCAN) {
    const per = new Map<number, { w: number; n: number }>()
    for (const re of res) {
      for (const m of text.matchAll(re)) {
        const at = m.index
        const before = text.slice(Math.max(0, at - 40), at)
        if (YOURS.test(before) || (DENIED.test(before) && !DOUBLE.test(before))) continue
        speech ??= speechSpans(text)
        const i = ends.findIndex((e) => at < e)
        const far = i < 0 ? 0 : ends.length - 1 - i
        const w = Math.max(FADE_MIN, FADE ** far) * (speech.some(([a, b]) => at >= a && at < b) ? SPEECH_WEIGHT : 1)
        const had = per.get(i)
        per.set(i, { w: Math.max(had?.w ?? 0, w), n: (had?.n ?? 0) + 1 })
      }
    }
    if (per.size) score.set(label, [...per.values()].reduce((a, b) => a + b.w * (1 + REPEAT_WEIGHT * Math.min(2, b.n - 1)), 0))
  }
  return score
}

/**
 * The emotions of a reply, strongest first (the resolver walks the list until one has a sprite). `mood` is what the
 * Dashboard's sensor wrote for this very reply, when it has read it: its first word weighs more than one plain sentence,
 * most when this reply changed the mood, so it decides where the prose only hints and gives way where the prose is loud.
 */
export function readEmotion(text: string, mood?: MoodRead | null): string[] {
  const score = weigh(text)
  if (mood?.text) {
    let weight = mood.changed ? 2 : 1.2
    for (const part of mood.text.split(/\s*(?:[,;/]|\band\b|\bbut\b)\s*/).filter(Boolean).slice(0, 3)) {
      const hits = new Set([...weigh(part).keys(), ...MOOD_WORDS.filter(([, re]) => re.test(part)).map(([l]) => l)])
      for (const l of hits) score.set(l, (score.get(l) ?? 0) + weight)
      weight /= 2
    }
  }
  return [...score].sort((a, b) => b[1] - a[1] || ORDER.get(a[0])! - ORDER.get(b[0])!).map(([l]) => l)
}

/** The emotions the words of a text show, strongest first. */
export const detectExpressionLabels = (text: string): string[] => readEmotion(text)

/** Names a resting face goes by. Social's sets call it Calm. */
const NEUTRAL_NAMES = ['neutral', 'calm', 'default', 'normal', 'idle', 'base', 'спокій', 'спокійна', 'спокійний', 'спокойствие', 'нейтрально']

/**
 * The nearest faces of an emotion a set has no picture for, best first. A set of a dozen faces (Social's: calm, smile,
 * shy, sad, angry, surprised, laugh, sleepy, smirk, love, scared, disgust) then answers every label.
 */
const NEAR: Record<string, string[]> = {
  grief: ['sadness', 'hurt'], remorse: ['sadness', 'embarrassment'], amusement: ['joy', 'smirk', 'excitement'],
  embarrassment: ['nervousness'], excitement: ['joy', 'amusement'], nervousness: ['fear', 'embarrassment'],
  confusion: ['surprise', 'thinking'], curiosity: ['thinking', 'confusion'], realization: ['surprise'], relief: ['joy'],
  gratitude: ['joy', 'love'], admiration: ['joy', 'love', 'surprise'], pride: ['smirk', 'joy'], desire: ['love', 'smirk', 'embarrassment'],
  disappointment: ['sadness'], disapproval: ['annoyance', 'anger', 'disgust'], annoyance: ['anger', 'disapproval'],
  disgust: ['disapproval', 'annoyance', 'anger'], approval: ['joy'], caring: ['love', 'joy'], optimism: ['joy'],
  anger: ['annoyance', 'disapproval'], fear: ['nervousness', 'surprise'], surprise: ['realization', 'confusion', 'excitement'],
  sadness: ['grief', 'disappointment', 'hurt', 'remorse'], love: ['caring', 'desire', 'joy'],
  joy: ['amusement', 'optimism', 'excitement', 'approval', 'gratitude', 'relief'], thinking: ['curiosity'],
  determined: ['pride'], hurt: ['sadness', 'fear'], smirk: ['pride', 'amusement', 'joy'], sleepy: ['relief'],
}

const stemsOf = (label: string): string[] => {
  if (label === 'neutral') return NEUTRAL_NAMES
  const rule = RULES.find(([l]) => l === label)
  return [label, ...(rule ? rule[2].split(/\s+/) : [])].map(norm).filter((s) => s.length >= 3)
}

/** The emotion a sprite's own name says in words ("засмучена", "blushing shyly"), read once per name. */
const nameLabel = new Map<string, string>()
const labelOfName = (name: string): string => {
  let l = nameLabel.get(name)
  if (l === undefined) { l = detectExpressionLabels(name.replace(/[_-]+/g, ' '))[0] ?? ''; nameLabel.set(name, l) }
  return l
}

/** Whether a reply can ever lead to a sprite of this name: a label or one of its synonyms ("smile", "scared"), a resting
 *  face, or a name that says an emotion in words. The add window marks the others. */
export function isKnownEmotion(name: string): boolean {
  const n = norm(name)
  return n.length > 0 && (['neutral', ...RULES.map(([l]) => l)].some((l) => stemsOf(l).includes(n)) || labelOfName(name) !== '')
}

/** Resolve matched labels against the sprites that exist: for each label,
 *  exact/synonym stem match (either direction), then the emotion the sprite's
 *  name says in words, then the nearest faces (`NEAR`) → then the next label;
 *  when nothing matches → default → a resting face → a smile → first sprite. */
export function resolveExpressionSprite<T extends { name: string; url: string | null }>(
  labels: string[] | null,
  sprites: readonly T[],
  defaultExpression?: string,
): (T & { url: string }) | null {
  const have = sprites.filter((s): s is T & { url: string } => Boolean(s.url))
  if (!have.length) return null
  const byName = (n: string) => have.find((s) => norm(s.name) === norm(n))
  const faceOf = (label: string) => {
    const stems = stemsOf(label)
    for (const stem of stems) {
      const exact = have.find((s) => norm(s.name) === stem)
      if (exact) return exact
    }
    for (const stem of stems) {
      const fuzzy = have.find((s) => { const n = norm(s.name); return n.length >= 3 && (n.includes(stem) || stem.includes(n)) })
      if (fuzzy) return fuzzy
    }
    return have.find((s) => labelOfName(s.name) === label)
  }
  for (const label of labels ?? []) {
    for (const l of [label, ...(NEAR[label] ?? [])]) {
      const face = faceOf(l)
      if (face) return face
    }
  }
  return (defaultExpression && byName(defaultExpression)) || faceOf('neutral') || faceOf('joy') || have[0]!
}

/** The expression a sprite FILE is for, from its name: "joy.png" → "joy",
 *  "Aria-joy.png" → "joy", "expressions/joy (1).png" → "joy". Sprite packs
 *  ship one file per emotion, and matching on the name is what lets a whole
 *  folder be dropped in at once. Returns the cleaned stem when nothing is
 *  recognized, so unnamed emotions still become slots the user can rename. */
export function expressionNameFromFile(filename: string): string {
  const stem = filename.replace(/\.[^.]+$/, '').replace(/\s*\(\d+\)$/, '')
  const parts = stem.split(/[^a-zA-Z0-9]+/).filter(Boolean)
  const known = [...STANDARD_EXPRESSIONS]
  // last segment first: packs prefix with the character name, never suffix
  for (const part of [...parts].reverse()) {
    const n = norm(part)
    const hit = known.find((k) => norm(k) === n)
    if (hit) return hit
  }
  for (const part of [...parts].reverse()) {
    const n = norm(part)
    if (n.length < 3) continue
    const hit = known.find((k) => norm(k).startsWith(n) || n.startsWith(norm(k)))
    if (hit) return hit
  }
  return (parts[parts.length - 1] ?? stem).toLowerCase()
}

// ── Outfits and characters (a sprite set per character and per outfit) ─────────────────────────────

/** How much of the character a sprite shows: head and shoulders, a cut between chest and knees, the whole body. */
export const SPRITE_VIEWS = ['portrait', 'bust', 'full'] as const
export type SpriteView = (typeof SPRITE_VIEWS)[number]

/** A sprite as the card keeps it (`studio.expressions`). `character` names one of the card's `voices`
 *  (absent: the card itself, or sprites shared by everyone); `outfit` names a set of clothes (absent: "default");
 *  `view` says how much of the character the picture shows (absent: not said, as every sprite before views).
 *  The identity of a sprite is (character, outfit, view, name), all compared without case. */
export interface SpriteLike { name: string; url: string | null; character?: string; outfit?: string; view?: string }

export const DEFAULT_OUTFIT = 'default'

const low = (s: string | undefined) => (s ?? '').trim().toLowerCase()

/** The outfit a sprite is in: its own, else "default". */
export const outfitName = (s: { outfit?: string }): string => s.outfit?.trim() || DEFAULT_OUTFIT

/** A sprite's view when it is one of `SPRITE_VIEWS`, else '' (not said). */
export const viewOf = (s: { view?: unknown }): SpriteView | '' => {
  const v = typeof s.view === 'string' ? low(s.view) : ''
  return (SPRITE_VIEWS as readonly string[]).includes(v) ? (v as SpriteView) : ''
}

/** Two sprites with the same key are the same slot: the later one replaces the earlier. A waist-up `joy` and a
 *  full-length `joy` are two slots. */
export const spriteKey = (s: { name: string; character?: string; outfit?: string; view?: string }): string =>
  `${low(s.character)}\u0001${low(outfitName(s))}\u0001${viewOf(s)}\u0001${low(s.name)}`

/** Does the card have sprites that tell characters, outfits or views apart? An old card does not. */
export const hasSpriteSets = (sprites: readonly SpriteLike[]): boolean =>
  sprites.some((s) => !!s.character?.trim() || (!!s.outfit?.trim() && low(s.outfit) !== DEFAULT_OUTFIT) || !!viewOf(s))

/** The views of a set of sprites in the order they first appear; '' stands for sprites that do not say one. */
export function viewsIn(sprites: readonly SpriteLike[]): (SpriteView | '')[] {
  const seen: (SpriteView | '')[] = []
  for (const s of sprites) if (!seen.includes(viewOf(s))) seen.push(viewOf(s))
  return seen
}

/** What stands in for a view a character has no sprites in: the closest framing first. */
const NEAR_VIEWS: Record<SpriteView, SpriteView[]> = { portrait: ['bust', 'full'], bust: ['full', 'portrait'], full: ['bust', 'portrait'] }

/** The view to show from a list: the wanted one, else sprites that say none (the old behaviour), else the closest, else the first. */
export function pickView(views: readonly (SpriteView | '')[], wanted?: string): SpriteView | '' | null {
  const w = viewOf({ view: wanted })
  if (w && views.includes(w)) return w
  if (views.includes('')) return ''
  return (w && NEAR_VIEWS[w].find((v) => views.includes(v))) || (views[0] ?? null)
}

/** The two places a chat shows a sprite: the portrait beside a reply, and the sprite windows. */
export type SpritePlace = 'avatar' | 'window'
/** A chat's own choice for a place, kept in `Chat.spriteViews` beside the per-character ones. */
export const placeKey = (place: SpritePlace): string => `#${place}`
/** What the app uses until Settings says otherwise. */
export const DEFAULT_PLACE_VIEW: Record<SpritePlace, SpriteView> = { avatar: 'portrait', window: 'bust' }

/**
 * The view a place shows: the choice made for this one character (windows only: `own` is their key), else the
 * chat's choice for the place, else the app's setting, else the default.
 */
export function placeView(place: SpritePlace, views: Record<string, string> | undefined, setting: string | undefined, own?: string): SpriteView {
  return viewOf({ view: own === undefined ? '' : views?.[own] }) || viewOf({ view: views?.[placeKey(place)] }) || viewOf({ view: setting }) || DEFAULT_PLACE_VIEW[place]
}

/** The sprites a character can show: its own, else the shared ones (no `character`). `character` '' = the card itself. */
export function spritePool<T extends SpriteLike>(sprites: readonly T[], character = ''): T[] {
  const withImage = sprites.filter((s) => s.url)
  const key = low(character)
  if (!key) return withImage.filter((s) => !low(s.character))
  const own = withImage.filter((s) => low(s.character) === key)
  return own.length ? own : withImage.filter((s) => !low(s.character))
}

/** The outfits of a set of sprites, in the order they first appear. */
export function outfitsIn(sprites: readonly SpriteLike[]): string[] {
  const seen = new Map<string, string>()
  for (const s of sprites) if (!seen.has(low(outfitName(s)))) seen.set(low(outfitName(s)), outfitName(s))
  return [...seen.values()]
}

/** The outfit to show from a list: the wanted one, else "default", else the first. */
export function pickOutfit(outfits: readonly string[], wanted?: string): string | null {
  return outfits.find((o) => !!wanted && low(o) === low(wanted)) ?? outfits.find((o) => low(o) === DEFAULT_OUTFIT) ?? outfits[0] ?? null
}

/**
 * The sprite for a speaker: the character's pool, inside it the wanted outfit (else "default", else any), and
 * inside that outfit the view (the wanted one, else sprites that say none, else the first), and inside that the emotion (the plain resolver: matched labels, then default, neutral, first). The outfit
 * wins over the emotion: a girl in pyjamas stays in pyjamas when the pyjama set lacks "love".
 * `outfit` is a parameter, never read from anywhere: the chat's choice today, the Dashboard's record later.
 */
export function resolveSprite<T extends SpriteLike>(
  labels: string[] | null,
  sprites: readonly T[],
  opts: { character?: string; outfit?: string; view?: string; defaultExpression?: string } = {},
): (T & { url: string }) | null {
  const pool = spritePool(sprites, opts.character)
  if (!pool.length) return null
  const chosen = pickOutfit(outfitsIn(pool), opts.outfit)
  const worn = pool.filter((s) => low(outfitName(s)) === low(chosen ?? ''))
  // the view wins over the emotion as the outfit does: a full-length set stays full-length when it lacks "love"
  const view = pickView(viewsIn(worn), opts.view)
  const set = worn.filter((s) => viewOf(s) === view)
  return resolveExpressionSprite(labels, set, opts.defaultExpression)
}

// ── Reading a sprite file's name ──

/** Words in a file name that say nothing about the emotion, the character or the outfit. */
const NOISE = new Set(['sprite', 'sprites', 'expression', 'expressions', 'emotion', 'emotions', 'face', 'faces', 'img', 'image', 'char', 'character'])
/** The words in a file name that say the view. "full body", "waist up" are read as one word. */
const VIEW_WORDS: Record<string, SpriteView> = { portrait: 'portrait', avatar: 'portrait', bust: 'bust', waist: 'bust', waistup: 'bust', full: 'full', fullbody: 'full' }
/** The same for a folder, where the plural is usual. */
const VIEW_FOLDERS: Record<string, SpriteView> = { ...VIEW_WORDS, portraits: 'portrait', avatars: 'portrait', busts: 'bust', fulllength: 'full' }
/** Folders that say nothing: where a pack keeps its files, or the everyday clothes. */
const PLAIN_FOLDERS = new Set(['ready', 'out', 'output', 'export', 'final', 'png', 'webp', 'images', 'pictures', 'assets', 'art', 'pack', 'cut', 'everyday', 'casual', 'default', 'main'])
/** Clothes a dropped folder may be named after even when it is the only one (else the top folder is the pack's name). */
const OUTFIT_FOLDERS = new Set(['formal', 'home', 'swim', 'swimsuit', 'swimwear', 'underwear', 'lingerie', 'pyjamas', 'pajamas', 'sleepwear', 'uniform', 'dress', 'suit', 'armor', 'armour', 'winter', 'summer', 'nude'])
/** The informal words (happy, angry…) that name an emotion as well as the labels do. */
const SYNONYMS = new Set([...RULES.flatMap(([, , syn]) => syn.split(/\s+/).map(norm)), 'calm'].filter((w) => w.length >= 3))

/** Someone a sprite can belong to: `label` is how a file name says them, `key` what the sprite stores ('' = the card itself). */
export interface SpriteOwner { label: string; key: string }

export interface ParsedSpriteFile {
  /** the emotion slot ("joy"); the file's last word when no emotion is recognized */
  emotion: string
  /** the owner's key from `owners` ('' = the card itself or nobody) */
  character: string
  /** the outfit, '' = default */
  outfit: string
  /** the view the name says ("portrait", "avatar", "bust", "waist", "full", "fullbody"), '' = none */
  view: SpriteView | ''
  /** "joy2", "joy (1)", "joy_2": a duplicate marker, not an outfit */
  copy: number | null
  /** was an emotion word recognized? */
  known: boolean
}

const tokensOf = (s: string) => s.split(/[^\p{L}\p{N}]+/u).filter(Boolean)

/**
 * What a sprite file's name says: "Aria_joy_dress.png" → Aria / dress / joy, "joy_pyjamas" → default character,
 * pyjamas, joy; plain "joy.png" → joy. Words are split on anything that is not a letter or digit. The emotion is the
 * LAST recognized emotion word (as `expressionNameFromFile` does); a word that is one of `owners` (a voice of the card,
 * or the card's own name) is the character; the words left over are the outfit. A trailing number is a duplicate marker.
 */
export function parseSpriteFile(filename: string, owners: readonly SpriteOwner[] = []): ParsedSpriteFile {
  const base = filename.replace(/^.*[\\/]/, '')
  let stem = base.replace(/\.[a-z0-9]{2,5}$/i, '')
  let copy: number | null = null
  const paren = /\s*\((\d+)\)$/.exec(stem)
  if (paren) { copy = Number(paren[1]); stem = stem.slice(0, paren.index) }
  let tokens = tokensOf(stem)
  const last = tokens[tokens.length - 1]
  if (last && /^\d+$/.test(last)) {
    if (copy === null) copy = Number(last)
    tokens = tokens.slice(0, -1)
  } else if (last) {
    const m = /^(.*\D)(\d+)$/u.exec(last)
    if (m) {
      if (copy === null) copy = Number(m[2])
      tokens = [...tokens.slice(0, -1), m[1]!]
    }
  }
  tokens = tokens.filter((t) => !/^\d+$/.test(t)).map((t) => t.toLowerCase())

  // the character: the longest owner label found as a run of words, if a word is left for the emotion
  let character = ''
  const labels = owners
    .flatMap((o) => {
      const all = tokensOf(o.label.toLowerCase())
      return [{ words: all, key: o.key }, ...(all.length > 1 ? [{ words: all.slice(0, 1), key: o.key }] : [])]
    })
    .filter((o) => o.words.length)
    .sort((a, b) => b.words.length - a.words.length)
  for (const o of labels) {
    const at = tokens.findIndex((_, i) => o.words.every((w, j) => tokens[i + j] === w))
    if (at < 0 || tokens.length - o.words.length < 1) continue
    character = o.key
    tokens = [...tokens.slice(0, at), ...tokens.slice(at + o.words.length)]
    break
  }

  // the view: a view word, if a word is left for the emotion ("portrait.png" stays an emotion slot named portrait)
  let view: SpriteView | '' = ''
  const vi = tokens.findIndex((t) => t in VIEW_WORDS)
  if (vi >= 0) {
    const next = tokens[vi + 1]
    const span = (tokens[vi] === 'full' && next === 'body') || (tokens[vi] === 'waist' && next === 'up') ? 2 : 1
    if (tokens.length - span >= 1) { view = VIEW_WORDS[tokens[vi]!]!; tokens = [...tokens.slice(0, vi), ...tokens.slice(vi + span)] }
  }

  const rest = tokens.filter((t) => !NOISE.has(t))
  let at = -1
  let emotion = ''
  for (let i = rest.length - 1; i >= 0 && at < 0; i--) {
    const n = norm(rest[i]!)
    const hit = STANDARD_EXPRESSIONS.find((k) => norm(k) === n)
    if (hit) { at = i; emotion = hit } else if (SYNONYMS.has(n)) { at = i; emotion = rest[i]! }
  }
  for (let i = rest.length - 1; i >= 0 && at < 0; i--) {
    const n = norm(rest[i]!)
    if (n.length < 3) continue
    const hit = STANDARD_EXPRESSIONS.find((k) => norm(k).startsWith(n) || n.startsWith(norm(k)))
    if (hit) { at = i; emotion = hit }
  }
  const known = at >= 0
  if (!known && rest.length) { at = rest.length - 1; emotion = rest[at]! }
  if (!emotion) emotion = (stem.trim().replace(/\s+/g, '_') || 'sprite').toLowerCase()
  const outfit = rest.filter((_, i) => i !== at).join(' ')
  return { emotion, character, outfit: outfit === DEFAULT_OUTFIT ? '' : outfit, view, copy, known }
}

export interface ParsedSpritePath extends ParsedSpriteFile {
  /** the file lies in a folder of uncut sheets: not a sprite */
  sheet: boolean
  /** the folder's word for the view ("avatar", "portrait"), '' when the view came from the file name or is not said */
  viewFolder: string
}

/**
 * A sprite dropped with its folders: "yae/formal/full/smile.png" → formal, full, smile. What the file's own name says
 * wins; its folders fill in the rest: a view, one of `owners`, else the clothes. The top folder is the pack's name
 * unless it is a known word for clothes. Without folders this is `parseSpriteFile`.
 */
export function parseSpritePath(path: string, owners: readonly SpriteOwner[] = []): ParsedSpritePath {
  const segments = path.split(/[\\/]/).filter(Boolean)
  const out: ParsedSpritePath = { ...parseSpriteFile(segments[segments.length - 1] ?? path, owners), sheet: false, viewFolder: '' }
  const dirs = segments.slice(0, -1)
  for (let i = dirs.length - 1; i >= 0; i--) {
    const name = dirs[i]!.trim().toLowerCase()
    const word = norm(name)
    if (word === 'sheet' || word === 'sheets') { out.sheet = true; continue }
    const view = VIEW_FOLDERS[word]
    if (view) { if (!out.view) { out.view = view; out.viewFolder = word.replace(/s$/, '') } continue }
    if (NOISE.has(word) || PLAIN_FOLDERS.has(word)) continue
    const owner = owners.find((o) => norm(o.label) === word)
    if (owner) { out.character ||= owner.key; continue }
    if (!out.outfit && (i > 0 || OUTFIT_FOLDERS.has(word))) out.outfit = tokensOf(name).join(' ')
  }
  return out
}

// ── The sprite's name inside a CHARX package ──

const flat = (s: string) => s.trim().replace(/_{2,}/g, '_')

/** The name an emotion asset gets in a CHARX: the emotion alone for the plain case, `<outfit>__<emotion>` in an
 *  outfit, `<character>__<outfit>__<emotion>` for a character's sprite. A view rides on the outfit part:
 *  `<outfit>@<view>` (`default@full__joy`). Other tools see a harmless name. */
export function emotionAssetName(s: { name: string; character?: string; outfit?: string; view?: string }): string {
  const character = flat(s.character ?? '')
  const view = viewOf(s)
  let outfit = low(outfitName(s)) === DEFAULT_OUTFIT ? '' : flat(s.outfit ?? '')
  if (view) outfit = `${outfit || DEFAULT_OUTFIT}@${view}`
  const name = flat(s.name)
  if (character) return `${character}__${outfit || DEFAULT_OUTFIT}__${name}`
  return outfit ? `${outfit}__${name}` : name
}

/** The inverse of `emotionAssetName`: a name with `__` in it carries an outfit (two parts) or a character and an
 *  outfit (three); an outfit part ending in `@<view>` carries the view. */
export function parseEmotionAssetName(asset: string): { name: string; character?: string; outfit?: string; view?: SpriteView } {
  const parts = asset.split('__')
  if (parts.length < 2 || parts.some((p) => !p.trim())) return { name: asset }
  const outfitOf = (raw: string) => {
    const m = /^(.*)@([a-z]+)$/i.exec(raw.trim())
    const view = m ? viewOf({ view: m[2] }) : ''
    const o = view ? m![1]! : raw
    return { ...(low(o) === DEFAULT_OUTFIT || !o.trim() ? {} : { outfit: o.trim() }), ...(view ? { view } : {}) }
  }
  if (parts.length === 2) return { name: parts[1]!.trim(), ...outfitOf(parts[0]!) }
  return { name: parts.slice(2).join('__').trim(), character: parts[0]!.trim(), ...outfitOf(parts[1]!) }
}

/** Whether a card has sprites (an expression with a picture): a summary card counts them, a whole card lists them.
 *  The Characters list and the Marketplace's Emotions badge read it (Molfar.Vertep#432). */
export const cardHasSprites = (c: { stub?: true; spriteCount?: number; expressions: readonly { url: string | null }[] }): boolean =>
  c.stub ? (c.spriteCount ?? 0) > 0 : c.expressions.some((e) => !!e.url)
