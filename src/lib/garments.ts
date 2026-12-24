// The wardrobe figure (Molfar.Vertep#715): a garment's drawing, picked by code from its name. Every shape is drawn once
// here; the words of a label choose the shape, the colour and a simple pattern. No model call, no request. A name that says
// no colour gives none (the figure draws it grey), and a thing no shape knows is not drawn: the figure never makes things up.
//
// Pure: no React, no store. Drawn by components/character/figure.tsx. The box is 160 x 340, the middle line is x = 80.

import type { SlotKey, WardrobeItem } from '@/lib/wardrobe'

export interface GarmentShape {
  id: string
  /** what picks it: a Latin word is matched whole (or with -s, -es), a Cyrillic one is a stem, "=a+b" needs both */
  words: string
  /** the outline, and the lines drawn over it */
  d: string
  lines?: string
  /** drawn as two halves: the path is the left one, mirrored for the right */
  pair?: true
}

/** Slots the figure can draw: the first shape is the usual one, taken when no word picks another. */
export type DrawnSlot = Exclude<SlotKey, 'makeup' | 'marks' | 'underTop' | 'underBottom'>

/** Slots where an unknown thing is not drawn: a ring and a cat in the arms have no "usual" shape. */
const NO_USUAL: readonly SlotKey[] = ['accessories', 'held']

export const GARMENTS: Record<DrawnSlot, { box: string; shapes: GarmentShape[] }> = {
  hair: { box: '42 2 76 156', shapes: [
    { id: 'long', words: '', d: 'M58 38Q56 10 80 10T102 38Q106 80 114 116L98 108L95 48Q90 30 80 30T65 48L62 108L46 116Q54 80 58 38Z' },
    { id: 'shrt', words: 'short cropped коротк стриж', d: 'M58 46Q52 10 80 10T102 46L96 47Q92 30 80 30T64 47Z' },
    { id: 'bob', words: 'bob каре', d: 'M58 38Q56 10 80 10T102 38L107 74H95V48Q90 30 80 30T65 48V74H53Z' },
    { id: 'bra', words: 'braid braided plait pigtail кос косичк', d: 'M58 46Q52 10 80 10T102 46L107 74Q118 106 108 156L99 154Q106 106 95 78V48Q90 30 80 30T64 47Z', lines: 'M97 88L110 92M101 102L113 104M102 118L113 120M101 134L111 137' },
    { id: 'bun', words: 'bun updo пучок пучк гульк', d: 'M58 46Q54 14 72 11Q68-2 80-2T88 11Q106 14 102 46L96 47Q92 30 80 30T64 47Z', lines: 'M71 12Q80 16 89 12' },
  ] },
  head: { box: '40 -4 80 92', shapes: [
    { id: 'hat', words: 'hat капелюх шляп', d: 'M46 28Q80 38 114 28Q110 20 98 20Q96 2 80 2T62 20Q50 20 46 28Z', lines: 'M62 20Q80 26 98 20' },
    { id: 'cap', words: 'cap кепк бейсболк картуз', d: 'M58 34Q58 12 80 12T102 34L122 39Q118 43 102 41L58 40Z', lines: 'M58 34H102' },
    { id: 'bean', words: 'beanie шапк', d: 'M57 34Q56 8 80 8T103 34V44H57ZM80 9Q73 9 73 3T80-3T87 3T80 9Z', lines: 'M57 35H103' },
    { id: 'ker', words: 'headscarf kerchief scarf hood bandana хустк платок платк капюшон каптур бандан', d: 'M80 14Q50 14 54 60L62 80Q62 34 80 32T98 80L106 60Q110 14 80 14Z' },
    { id: 'crow', words: 'crown tiara diadem корон тіар тиар діадем диадем', d: 'M60 30L57 8L70 19L80 3L90 19L103 8L100 30Z', lines: 'M60 25H100' },
    { id: 'wre', words: 'wreath circlet вінок вінк венок венк', d: 'M51 27a6 6 0 1 0 12 0a6 6 0 1 0-12 0ZM59 23a6 6 0 1 0 12 0a6 6 0 1 0-12 0ZM68 21a6 6 0 1 0 12 0a6 6 0 1 0-12 0ZM77 21a6 6 0 1 0 12 0a6 6 0 1 0-12 0ZM86 22a6 6 0 1 0 12 0a6 6 0 1 0-12 0ZM95 26a6 6 0 1 0 12 0a6 6 0 1 0-12 0Z' },
    { id: 'helm', words: 'helmet helm шолом шлем', d: 'M55 62V40Q55 6 80 6T105 40V62H94V46H66V62Z', lines: 'M80 6V46' },
    { id: 'ber', words: 'beret берет', d: 'M55 32Q50 10 86 10Q116 12 106 32Q80 24 55 32Z' },
  ] },
  face: { box: '54 28 52 42', shapes: [
    { id: 'gla', words: 'glasses spectacles goggles monocle окуляр очки очок', d: 'M62 40H77V50H62ZM83 40H98V50H83Z', lines: 'M77 43H83' },
    { id: 'mask', words: 'mask маск', d: 'M61 46H99Q98 65 80 65T61 46Z' },
    { id: 'veil', words: 'veil вуал', d: 'M59 32H101L106 72H54Z' },
  ] },
  outer: { box: '14 70 132 236', shapes: [
    { id: 'coat', words: 'coat overcoat trench raincoat пальт свит', d: 'M56 86L70 80L75 264H34L46 150L41 192L25 188L36 108Z', lines: 'M70 80L64 112L74 130M44 200H56', pair: true },
    { id: 'jack', words: 'jacket blazer cardigan parka windbreaker куртк жакет піджак пиджак кардиган', d: 'M56 86L70 80L77 190H50V142L41 193L25 188L36 108Z', lines: 'M70 80L64 104L75 122M54 164H66', pair: true },
    { id: 'cloa', words: 'cloak cape mantle плащ накидк манті', d: 'M58 80L74 84L64 304H18L36 106Z', lines: 'M56 110L40 300M74 88H80', pair: true },
    { id: 'fur', words: 'fur шуб кожух', d: 'M54 82L70 76L76 252Q68 258 62 252Q54 258 48 252Q40 258 32 252L44 152L43 196Q32 200 22 192L30 108Z', lines: 'M70 76Q60 96 68 118Q60 130 70 144', pair: true },
    { id: 'vest', words: 'vest waistcoat жилет', d: 'M60 88L71 82L78 184H56V130Z', lines: 'M60 158H70', pair: true },
  ] },
  top: { box: '18 70 124 124', shapes: [
    { id: 'shirt', words: 'shirt blouse сороч блуз рубаш', d: 'M62 88L74 82Q80 90 86 82L98 88L118 104L132 188L120 191L104 132V178H56V132L40 191L28 188L42 104Z', lines: 'M80 90V178M70 84L80 98L90 84' },
    { id: 'emb', words: 'embroidered вишиванк вишит вышит вышиванк', d: 'M62 88L74 82Q80 90 86 82L98 88L118 104L134 186L118 191L104 132V184H56V132L42 191L26 186L42 104Z', lines: 'M72 88V140H88V88M76 96L84 104L76 112L84 120L76 128L84 136M30 178L42 182M130 178L118 182' },
    { id: 'tee', words: 'tee t-shirt tshirt футболк', d: 'M62 88L74 82Q80 92 86 82L98 88L118 104L112 142L102 138V176H58V138L48 142L42 104Z' },
    { id: 'tank', words: 'tank camisole singlet майк', d: 'M66 88L71 84Q80 110 89 84L94 88Q96 108 103 116L102 176H58L57 116Q64 108 66 88Z' },
    { id: 'crop', words: 'top crop топ', d: 'M64 96L68 86Q80 108 92 86L96 96L102 112L101 138H59L58 112Z' },
    { id: 'swe', words: 'sweater jumper pullover turtleneck светр свитер кофт водолазк джемпер', d: 'M66 76H94V86L102 88Q122 92 126 112L138 186L121 192L107 136V188H53V136L39 192L22 186L34 112Q38 92 58 88L66 86Z', lines: 'M53 180H107M66 85H94M24 178L41 184M136 178L119 184' },
    { id: 'hood', words: 'hoodie sweatshirt худі худи толстовк', d: 'M56 78Q80 104 104 78L108 90Q122 94 126 112L138 186L121 192L107 136V188H53V136L39 192L22 186L34 112Q38 94 52 90Z', lines: 'M64 188L68 156H92L96 188M75 96V116M85 96V116M53 180H107' },
    { id: 'cor', words: 'corset bustier корсет', d: 'M60 106Q70 94 80 106Q90 94 100 106L97 140L105 178L80 186L55 178L63 140Z', lines: 'M75 112L85 120M85 112L75 120M75 128L85 136M85 128L75 136M75 144L85 152M85 144L75 152M66 108L68 176M94 108L92 176' },
    { id: 'tun', words: 'tunic тунік туник', d: 'M62 88L74 82L80 100L86 82L98 88L118 104L126 158L110 162L104 134L110 222H50L56 134L50 162L34 158L42 104Z', lines: 'M56 150H104' },
  ] },
  bottom: { box: '18 164 124 152', shapes: [
    { id: 'trou', words: 'trousers pants jeans slacks штан брюк джинс', d: 'M57 172H103L107 314H86L80 206L74 314H53Z', lines: 'M57 180H103' },
    { id: 'skin', words: 'leggings skinny tight лосин легінс леггинс вузьк узк', d: 'M57 172H103L97 316H84L80 208L76 316H63Z' },
    { id: 'wide', words: 'wide flared bell-bottoms кльош клеш широк шаровар', d: 'M57 172H103L122 316H84L80 212L76 316H38Z', lines: 'M57 180H103' },
    { id: 'shor', words: 'shorts шорт', d: 'M57 172H103L108 228H83L80 208L77 228H52Z', lines: 'M57 180H103' },
    { id: 'skir', words: 'skirt спідниц юбк', d: 'M58 170H102L120 256H40Z', lines: 'M58 178H102' },
    { id: 'smin', words: '=short+skirt =mini+skirt miniskirt =коротк+спідниц =коротк+юбк =міні+спідниц =мини+юбк', d: 'M58 170H102L114 214H46Z', lines: 'M58 178H102M68 180L62 213M80 180V213M92 180L98 213' },
    { id: 'slon', words: '=long+skirt =maxi+skirt =довг+спідниц =длинн+юбк', d: 'M58 170H102L128 312H32Z', lines: 'M58 178H102M70 186L58 310M90 186L102 310' },
  ] },
  full: { box: '12 72 136 250', shapes: [
    { id: 'midi', words: 'dress gown сукн плать платт', d: 'M62 88L74 82Q80 92 86 82L98 88L112 102L106 128L101 126L104 168L122 276H38L56 168L59 126L54 128L48 102Z', lines: 'M58 160Q80 168 102 160' },
    { id: 'mini', words: 'short mini коротк міні мини', d: 'M64 90L72 84Q80 98 88 84L96 90L101 126L102 156L118 222H42L58 156L59 126Z', lines: 'M58 154Q80 162 102 154' },
    { id: 'maxi', words: 'long maxi довг длинн максі макси', d: 'M64 90L72 84Q80 98 88 84L96 90L101 126L103 158L120 316H40L57 158L59 126Z', lines: 'M57 156Q80 164 103 156M70 190L64 312M92 190L98 312' },
    { id: 'gown', words: 'gown ball ballgown бальн пишн пышн вечірн вечерн весільн свадебн', d: 'M58 100Q70 92 80 102Q90 92 102 100L100 128L98 152Q142 190 146 318H14Q18 190 62 152L60 128Z', lines: 'M62 152Q80 160 98 152M70 162Q50 220 44 314M90 162Q110 220 116 314M80 160V314' },
    { id: 'robe', words: 'robe bathrobe kimono yukata халат кімоно кимоно юкат', d: 'M60 86L72 82L80 122L88 82L100 86L120 104L134 172L112 180L105 142L110 298H50L55 142L48 180L26 172L40 104Z', lines: 'M80 122L74 298M54 148H106V160H54Z' },
    { id: 'jump', words: 'jumpsuit overall overalls dungarees комбінезон комбинезон', d: 'M62 88L74 82Q80 90 86 82L98 88L118 104L112 142L102 138L104 176L103 312H84L80 206L76 312H57L56 176L58 138L48 142L42 104Z', lines: 'M57 160H103M80 90V160' },
    { id: 'arm', words: 'armour armor plate cuirass обладунк брон лат', d: 'M58 84L72 78H88L102 84Q126 88 124 116L106 118L103 158L114 216L96 210L80 222L64 210L46 216L57 158L54 118L36 116Q34 88 58 84Z', lines: 'M80 84V156M56 158H104M60 184H100M62 118Q80 134 98 118' },
  ] },
  legwear: { box: '44 172 72 150', shapes: [
    { id: 'sock', words: 'sock шкарпет носк носок', d: 'M61 284H77L76 320H63Z', lines: 'M61 290H77', pair: true },
    { id: 'stoc', words: 'stocking панчох чулк чулок', d: 'M57 226H79L76 320H63Z', lines: 'M57 234H79', pair: true },
    { id: 'tigh', words: 'tights pantyhose колгот', d: 'M55 178H80V212L76 320H63Z', pair: true },
  ] },
  feet: { box: '44 254 72 88', shapes: [
    { id: 'shoe', words: 'shoe loafer flats взутт обув', d: 'M62 317H77V336H52Q52 328 62 326Z', lines: 'M52 333H77', pair: true },
    { id: 'ankl', words: 'boot черевик ботин', d: 'M61 298H77V336H53Q53 326 62 324Z', lines: 'M66 306H77M66 313H77M66 320H77M53 333H77', pair: true },
    { id: 'high', words: '=high+boot =knee+boot =riding+boot чобот чоб сапог ботфорт', d: 'M57 258H79L77 336H52Q52 326 62 324Z', lines: 'M57 266H79M52 333H77', pair: true },
    { id: 'snea', words: 'sneaker trainer кросівк кроссовк кед', d: 'M62 314H77V336H50Q50 324 62 324Z', lines: 'M50 331H77M64 320L70 324', pair: true },
    { id: 'heel', words: 'heel pump stiletto туфл підбор каблук', d: 'M60 317Q68 327 77 317V337H74V329L59 337H50Z', pair: true },
    { id: 'sand', words: 'sandal slipper flip-flop сандал босоніж босонож капц тапоч тапк', d: 'M52 332H78V337H52Z', lines: 'M58 322L76 332M76 322L58 332', pair: true },
  ] },
  hands: { box: '18 134 124 90', shapes: [
    { id: 'glo', words: 'glove mitten gauntlet рукавич перчат рукавиц', d: 'M27 190L41 193L39 214Q31 220 25 212Z', pair: true },
    { id: 'long', words: 'long elbow opera довг длинн', d: 'M35 138L51 146L39 214Q31 220 25 212Z', lines: 'M35 146L49 153', pair: true },
  ] },
  accessories: { box: '20 70 120 130', shapes: [
    { id: 'pen', words: 'pendant amulet locket medallion brooch charm кулон підвіск подвеск медальйон медальон амулет оберіг оберег брошк хрестик крестик', d: 'M80 104L87 113L80 122L73 113Z', lines: 'M67 84L80 104L93 84' },
    { id: 'neck', words: 'necklace bead chain choker pearl намист бус кольє колье ланцюж цепочк чокер перл', d: 'M61 87a4 4 0 1 0 8 0a4 4 0 1 0-8 0ZM65 95a4 4 0 1 0 8 0a4 4 0 1 0-8 0ZM70 101a4 4 0 1 0 8 0a4 4 0 1 0-8 0ZM76 104a4 4 0 1 0 8 0a4 4 0 1 0-8 0ZM82 101a4 4 0 1 0 8 0a4 4 0 1 0-8 0ZM87 95a4 4 0 1 0 8 0a4 4 0 1 0-8 0ZM91 87a4 4 0 1 0 8 0a4 4 0 1 0-8 0Z' },
    { id: 'scar', words: 'scarf шарф', d: 'M60 76Q80 90 100 76L101 91Q94 98 89 98L94 152H80L78 100Q66 98 59 91Z', lines: 'M80 146H94' },
    { id: 'shaw', words: 'shawl stole шал палантин', d: 'M60 82Q80 98 100 82L122 106L114 138Q80 162 46 138L38 106Z', lines: 'M50 130Q80 150 110 130' },
    { id: 'belt', words: 'belt sash girdle пояс ремін ремен кушак', d: 'M56 150H104V160H56Z', lines: 'M74 147H86V163H74Z' },
    { id: 'bag', words: 'bag backpack satchel purse сумк торб рюкзак', d: 'M98 160H128V190H98Z', lines: 'M62 88L112 160M98 170H128' },
    { id: 'ear', words: 'earring сереж серьг серег кульчик', d: 'M57 52L61 62H53Z', pair: true },
    { id: 'ring', words: 'ring bracelet каблучк персте кольц браслет', d: 'M27 184L41 188L40 194L26 190Z' },
    { id: 'tie', words: 'tie necktie краватк галстук', d: 'M76 86H84L87 130L80 139L73 130Z', lines: 'M76 93H84' },
  ] },
  held: { box: '112 110 46 226', shapes: [
    { id: 'obj', words: 'bag bundle parcel box sack case згорток пакунок пакет сумк мішок мішк мешок мешк коробк скриньк валіз чемодан', d: 'M124 216H146V242H124Z', lines: 'M129 216Q135 202 141 216' },
    { id: 'lan', words: 'lantern lamp torch ліхтар фонар лампа', d: 'M127 220H143V244H127ZM124 244H146V249H124ZM129 220L135 212L141 220Z', lines: 'M135 226V240' },
    { id: 'bas', words: 'basket кошик корзин', d: 'M119 226H151L146 248H124Z', lines: 'M122 226Q135 196 148 226M121 233H149M123 240H147' },
    { id: 'book', words: 'book notebook diary книг книж зошит щоденник тетрад дневник', d: 'M122 212H148V242H122Z', lines: 'M127 212V242M132 221H143' },
    { id: 'cup', words: 'cup mug goblet glass чашк кухол кухл келих кружк бокал склянк стакан', d: 'M125 214H143V234H125Z', lines: 'M143 218Q152 223 143 229' },
    { id: 'swo', words: 'sword knife dagger blade меч шабл сабл ніж нож кинджал кинжал', d: 'M133 208H137V224H133ZM125 224H145V229H125ZM131 229H139V302L135 311L131 302Z', lines: 'M135 232V298' },
    { id: 'sta', words: 'staff cane spear посох ціпок палиц тростин спис копь', d: 'M133 116H138V332H133Z' },
  ] },
}

// ── words ──

const wordsOf = (s: string): string[] => s.toLowerCase().split(/[^\p{L}\p{N}-]+/u).flatMap((w) => (w.includes('-') ? [w, ...w.split('-')] : [w])).filter(Boolean)

/** A Latin word is whole ("tan" is not "tank"); a Cyrillic stem takes an ending (сукн: сукня, сукнею; a 3-letter one is stricter). */
const stemHit = (word: string, stem: string, room = stem.length <= 3 ? 2 : 5): boolean =>
  /^[a-z-]+$/.test(stem) ? word === stem || word === `${stem}s` || word === `${stem}es` : word.startsWith(stem) && word.length - stem.length <= room

const anyHit = (words: string[], stem: string): boolean =>
  stem.startsWith('=') ? stem.slice(1).split('+').every((s) => anyHit(words, s)) : words.some((w) => stemHit(w, stem))

/** The part that names the thing itself: "red dress with a black belt" is a red dress. */
function mainPart(label: string): string {
  const cut = label.split(/[,;(]|\s(?:with|without|and|over|under|з|із|зі|без|та|й|і|поверх|с|со|и)\s/i)[0]!.trim()
  return cut || label
}

// ── shape ──

export const isDrawn = (slot: SlotKey): slot is DrawnSlot => slot in GARMENTS

/** The shape the words of a label pick. Null: this slot is not drawn, or the thing is unknown and the slot has no usual shape. */
export function autoShape(slot: SlotKey, label: string): GarmentShape | null {
  if (!isDrawn(slot)) return null
  // the usual shape is asked last: "long dress" is the long one, though both words fit
  const [usual, ...rest] = GARMENTS[slot].shapes
  for (const words of [wordsOf(mainPart(label)), wordsOf(label)]) {
    const hit = (pair: boolean) => [...rest, usual!].find((s) => s.words.split(' ').some((w) => w && w.startsWith('=') === pair && anyHit(words, w)))
    // two words together say more than one: "long skirt" before "skirt"
    const found = hit(true) ?? hit(false)
    if (found) return found
  }
  return NO_USUAL.includes(slot) ? null : usual!
}

/** The shape an item is drawn with: the one picked by hand, else the one its words pick. */
export function shapeOf(slot: SlotKey, item: Pick<WardrobeItem, 'label' | 'shape'>): GarmentShape | null {
  const own = item.shape && isDrawn(slot) ? GARMENTS[slot].shapes.find((s) => s.id === item.shape) : undefined
  return own ?? autoShape(slot, item.label)
}

// ── colour and pattern ──

const COLORS: [string, string][] = [
  ['black чорн черн чёрн', '#30323a'],
  ['white ivory біл бел', '#eceae3'],
  ['grey gray сір сив серый серая серое серые серого серой серую', '#8d929b'],
  ['red scarlet crimson червон красн багрян ал', '#c23b31'],
  ['burgundy maroon wine бордов вишнев', '#7d2236'],
  ['pink рожев розов', '#e08fae'],
  ['orange помаранч оранж', '#dd7f35'],
  ['yellow жовт желт жёлт', '#e3bd40'],
  ['gold golden золот', '#cda33c'],
  ['green emerald зелен зелён смарагд изумруд', '#3f8c58'],
  ['olive khaki оливк хакі хаки', '#7a7b45'],
  ['navy син', '#3357a8'],
  ['blue azure блакит голуб', '#5b9dda'],
  ['teal turquoise бірюз бирюз', '#2fa39b'],
  ['purple violet фіолет фиолет', '#7d55ad'],
  ['lilac lavender бузк лаванд сирен', '#b49bd9'],
  ['brown коричнев', '#7c5439'],
  ['beige cream tan бежев кремов', '#d9c7a6'],
  ['silver сріб сереб', '#c2c8d0'],
  ['ginger auburn redhead руд рыж', '#b9592b'],
  ['blond blonde русяв білявк блонд русы', '#dcbf80'],
  ['chestnut каштан', '#6f4329'],
]
/** Materials with a colour of their own, used when no colour is named. */
const MATERIALS: [string, string][] = [
  ['leather шкірян кожан', '#7c5439'],
  ['denim jeans джинс', '#486d9f'],
  ['linen лляна лляне лляні лляний льнян', '#d9c7a6'],
  ['steel iron сталев залізн стальн железн', '#a3abb5'],
  ['wooden wood деревян дерев', '#a37547'],
  ['straw солом', '#dabf78'],
]
/** Words a colour stem would catch by mistake: underwear is not "white". */
const NOT_COLOR = /^(білизн|белье|бельё|бельи|алкогол|синтет)/

const colorIn = (words: string[]): string | null => {
  for (const w of words) {
    if (NOT_COLOR.test(w)) continue
    const hit = COLORS.find(([stems]) => stems.split(' ').some((s) => (s === 'ал' ? /^ал(ий|а|е|і|ый|ая|ое|ые|у|ую)$/.test(w) : stemHit(w, s, 5))))
    if (hit) return hit[1]
  }
  return null
}

const channel = (hex: string, i: number) => Number.parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16)
const toward = (hex: string, target: number, part: number): string =>
  `#${[0, 1, 2].map((i) => Math.round(channel(hex, i) * (1 - part) + target * part).toString(16).padStart(2, '0')).join('')}`

/** The colour a label names (the first one), a shade darker or lighter when it says so; else its material's; null: not said. */
export function colorOf(label: string): string | null {
  const words = wordsOf(mainPart(label).replace(/(\p{L})['’ʼ](\p{L})/gu, '$1$2'))
  const named = colorIn(words)
  if (!named) return MATERIALS.find(([stems]) => stems.split(' ').some((s) => anyHit(words, s)))?.[1] ?? null
  if (words.some((w) => w === 'dark' || w.startsWith('темн'))) return toward(named, 0, 0.38)
  if (words.some((w) => w === 'light' || w === 'pale' || /^(світл|светл|блід|бледн)/.test(w))) return toward(named, 255, 0.4)
  return named
}

export type Pattern = 'plaid' | 'stripes' | 'dots'
const PATTERNS: [Pattern, RegExp][] = [
  ['plaid', /(^|[^\p{L}])(plaid|tartan|checked|checkered|chequered|картат|клітинк|клетчат|клетк)/iu],
  ['stripes', /(^|[^\p{L}])(striped|stripes|pinstripe|смугаст|смужк|полосат|полоск)/iu],
  ['dots', /(^|[^\p{L}])(polka|dotted|spotted|горош|крапк|крапинк)/iu],
]
export const patternOf = (label: string): Pattern | null => PATTERNS.find(([, re]) => re.test(label))?.[0] ?? null
