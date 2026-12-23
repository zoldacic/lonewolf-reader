// Action Chart changes the text asks for: "Record this Platinum Amulet as a Special Item on your
// Action Chart", "You hand over the 10 Gold Crowns (erase these from your Action Chart)", "Remember
// to erase the Sabito Root". Plain instructions are applied on arriving at a section; ones the reader
// may decline ("If you wish to take this Silver Rod, mark it...") are offered as a button.
import type { Character } from './character';
import { checkChoice, choiceCondition, hasItem, itemWords, type ChoiceCheck, type ChoiceCondition } from './choices';
import { goldAmount } from './randompick';
import { RULES } from './rules';

export type Slot = 'weapons' | 'backpack' | 'specialItems' | 'meals';

export type ChartEffect =
  /** `count`: several of it, e.g. Laumspur "enough for two such Meals" is two entries. */
  | { kind: 'add'; item: string; slot: Slot; optional: boolean; count?: number; /** Gold Crowns it costs: "It can be yours for only 12 Gold Crowns". */ price?: number; /** Sold "for however many you have, including 0 Crowns". */ priceUpTo?: boolean; /** One of several alike ("2 Spears"): the 1st of 2, taken even if you already carry one. */ each?: [number, number] }
  | { kind: 'remove'; item: string; optional: boolean }
  | { kind: 'gold'; delta: number; optional: boolean }
  /**
   * "Lose 2 ENDURANCE points", "restore 3 ENDURANCE points". `cond`: only when the character meets it
   * ("Unless you possess Healing, ..."); `optional` when the text's condition can't be judged.
   */
  /** `half`: "restore half of any points you have lost", half of what is missing (rounded down), not `delta`. */
  | { kind: 'endurance'; delta: number; optional: boolean; cond?: ChoiceCondition; half?: boolean }
  /** "You have lost your Backpack and everything it contained", "erase all your Gold Crowns". */
  /** `itemsOnly`: the Backpack is kept, just emptied ("Any Weapons and Backpack Items ... have been lost"). */
  | { kind: 'clear'; slot: 'gold' | 'backpack' | 'weapons'; optional: boolean; itemsOnly?: boolean }
  /** "Erase the first item on your list of Backpack Items" (`at`), or `count` of the reader's choosing. */
  | { kind: 'drop'; slot: 'backpack' | 'weapons' | 'specialItems'; count: number; at?: number; optional: boolean }
  /** "The weaponsmith will also buy any Weapons that you may already have for 1 Gold Crown less": one of it, for `price`. */
  | { kind: 'sell'; item: string; price: number; optional: boolean }
  /** "Note the fact that you have applied Baknar oil on your Action Chart": a line in the notes, taking no space. */
  | { kind: 'note'; text: string; optional: boolean }
  /** "You must now eat a Meal or lose 3 ENDURANCE points": the reader picks. `hunting`: Hunting may stand in. */
  /** `price`: no Meal of your own means paying for one ("which will cost you 1 Gold Crown unless you have a Meal"), not `loss`. */
  | { kind: 'meal'; count: number; loss: number; hunting: boolean; optional: true; price?: number;
    /** Nothing to eat or lose if the section before fed you ("Unless you have just eaten"). */ unlessFed?: boolean };

export interface ParagraphEffects {
  paragraph: Element;
  effects: ChartEffect[];
}

/** Most Gold Crowns a Belt Pouch can hold. */
export const MAX_GOLD = 50;

const WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50 };
const NUM = `\\d+|${Object.keys(WORDS).join('|')}`;
const toNumber = (s: string) => (/^\d+$/.test(s) ? Number(s) : WORDS[s.toLowerCase()]);

const WORD = `\\p{Lu}[\\p{L}\\p{N}’'-]*`;
const NAME = `${WORD}(?:\\s+(?:of|the|de|from)\\s+${WORD}|\\s+${WORD})*`;
/** Capitalised phrases that are parts of the Action Chart or rules, not items. */
const GENERIC = /^(Action Chart|Special Items?|Backpack Items?|Backpacks?|Weapons?(?: List)?|Belt Pouch|Meals?|Gold Crowns?|Crowns?|ENDURANCE|COMBAT SKILL|Kai|Lone Wolf|Random Number Table|Item|Items|Quiver|Arrows?|Lune|Ren|Kika|Nobles?)$/;
const WEAPONS = /\b(Sword|Broadsword|Short Sword|Axe|Dagger|Spear|Mace|Warhammer|Quarterstaff|Bow|Sabre|Scimitar|Lance|Staff|Halberd)$/;
/** Words that make the instruction something the reader may decline or that depends on them. */
const OPTIONAL = /\b(if|may|can|could|wish|want|choose|choice|decide|either|any of|should you|prefer|accept)\b/i;

const clean = (s: string) => s.replace(/ /g, ' ').replace(/\s+/g, ' ').trim();

function sentencesOf(text: string): string[] {
  return clean(text)
    .replace(/\b(e\.g|i\.e|etc)\./gi, (m) => m.replace(/\./g, '․'))
    .split(/(?<=[.!?])\s+|(?<=\))\s+(?=\p{Lu})|\s+(?=\()/u)
    .map((s) => s.replace(/․/g, '.').replace(/^\(|\)$/g, '').trim())
    // A footnote mark on its own ("...to your total. 4 (Remember to add this...") isn't a sentence.
    .filter((s) => s && !/^\d+$/.test(s));
}

/** Item names in a phrase, e.g. "the Nza’pok Amulet, the Künae Ring, and the Scarab" -> three names. */
function namesIn(s: string): string[] {
  const out: string[] = [];
  // A name, and any listed straight after it: "the Robe and Mask".
  for (const m of s.matchAll(new RegExp(`\\b(?:this|these|the|a|an|your|some|one)\\s+(${NAME}(?:\\s*(?:,\\s*and|,|and)\\s+(?:the\\s+|a\\s+|an\\s+)?${NAME})*)`, 'gu'))) {
    for (const n of m[1].split(/\s*(?:,\s*and|,|\band)\s+(?:the\s+|a\s+|an\s+)?/)) if (!GENERIC.test(n)) out.push(n);
  }
  return out;
}

/** The last item named before this sentence, for "mark it on your Action Chart". */
function lastNamed(before: string[]): string | undefined {
  for (let i = before.length - 1; i >= Math.max(0, before.length - 3); i--) {
    // Places aren't things to carry: "much sought after in the Lastlands".
    const things = namesIn(before[i]).filter((n) => !new RegExp(`\\b(?:in|into|to|from|across|through|towards?|near)\\s+the\\s+${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(before[i]));
    // What the sentence is about: "Laumspur is a delicious herb".
    const subject = new RegExp(`^(${NAME})\\s+(?:is|are)\\s+(?:a|an|the)\\b`, 'u').exec(before[i])?.[1]?.replace(/^(?:The|A|An)\s+/, '');
    const isThing = subject && !GENERIC.test(subject) && !/^(There|Here|It|This|That|These|Those|He|She|They|You|We|What|Which|Who)$/.test(subject);
    const names = isThing && !things.includes(subject) ? [subject, ...things] : things;
    if (names.length) return names.length === 1 ? names[0] : undefined;
  }
  return undefined;
}

function slotOf(s: string, item: string, context = ''): Slot {
  if (/Special Items?/.test(s)) return 'specialItems';
  if (/Backpack Items?/.test(s)) return 'backpack';
  if (/\bWeapons?\b/.test(s)) return 'weapons';
  if (/\bMeals?\b/.test(s)) return 'meals';
  if (WEAPONS.test(item)) return 'weapons';
  // "a White Pass", "a Red Pass": Special Items.
  if (/\bPass$/.test(item)) return 'specialItems';
  // Things you wear are Special Items: "place the chain around your neck".
  if (/\b(around|round) your (neck|wrist|waist)|on your (finger|wrist|head)|\byou (wear|put on|don)\b/i.test(`${context} ${s}`)) return 'specialItems';
  return 'backpack';
}

const CHART = /\b(Action Chart|Special Items? list|Weapons list)\b/;

function itemEffects(sentence: string, before: string[], optionalContext: boolean): ChartEffect[] {
  // "(mark this as a Special Item; you need not discard another...)": the rest is about something else.
  const s = sentence.split(';')[0];
  const optional = optionalContext || OPTIONAL.test(s);
  if (/\b(need not|not need|do not|don['’]t|no need|not have to)\b/i.test(s)) return [];
  // "If you are wearing a Chainmail Waistcoat, you must discard this now": gone if you have it, nothing otherwise.
  const ifHave = /^[Ii]f you (?:are wearing|are carrying|carry|wear|possess|have) (?:a |an |the )?([A-Z][\w'’-]*(?: (?:of )?[A-Z][\w'’-]*)*),? you must (?:discard|erase|drop|remove|abandon|throw away) (?:it|this|them)\b/.exec(s);
  if (ifHave) return [{ kind: 'remove', item: ifHave[1], optional: false }];
  // "You sheathe the Sommerswerd in its jewelled scabbard": the sword the King gave you is yours now.
  if (/\byou sheathe the Sommerswerd in its\b/i.test(s)) return [{ kind: 'add', item: 'Sommerswerd', slot: 'specialItems', optional: false }];
  // "Note the fact that you have applied Baknar oil on your Action Chart although it does not take up any space
  // and only applies for the duration of this adventure": a note, not an item.
  const fact = /\bNote the fact that you have (.+?) on your Action Chart\b/i.exec(s);
  if (fact) {
    const text = `${fact[1][0].toUpperCase()}${fact[1].slice(1)}${/\bduration of this adventure\b/i.test(s) ? ' (this adventure)' : ''}`;
    return [{ kind: 'note', text, optional: false }];
  }
  // Removals: "Remember to erase the Sabito Root from your Action Chart."
  if (/\b(erase|delete|remove|cross off|discard)\b/i.test(s) && (CHART.test(s) || /^remember\b/i.test(s))) {
    if (/\bGold\b|\bCrowns?\b|\ball\b|\bany\b|\bfirst\b|\bsecond\b|\bthird\b|\bchoice\b/i.test(s)) return [];
    const target = s.replace(/\bfrom (the \w+ section of )?your Action Chart.*$/i, '');
    if (/\bor\b/.test(target)) return [];
    let names = namesIn(target);
    if (!names.length && /\b(it|this)\b/i.test(target)) {
      const n = lastNamed(before);
      names = n ? [n] : [];
    }
    return names.map((item) => ({ kind: 'remove', item, optional }));
  }
  // "Kneeling down, you pick a handful of Laumspur and place it in your Backpack."
  const pack = PACK.exec(s);
  if (pack && !CHART.test(s)) return packEffects(s, pack.index, before, optional);
  // Additions: "Record this Tracker-Gem as a Special Item on your Action Chart."
  if (!/\b(mark|record|note|add|enter)\b/i.test(s) || !CHART.test(s)) return [];
  if (/\b(ENDURANCE|COMBAT SKILL|number|margin|code|word|x)\b|‘/.test(s)) return [];
  // "...enough fruit in the cellar for one Meal. You may mark this on your Action Chart."
  const meals = mealsBefore(s, before);
  if (meals) return Array.from({ length: meals }, () => ({ kind: 'add', item: 'Meal', slot: 'meals', optional }) as ChartEffect);
  if (/\b(them|these|those|any|all|either)\b/i.test(s)) return [];
  const asName = new RegExp(`\\bas\\s+(${NAME})`, 'u').exec(s)?.[1];
  let item: string | undefined = namesIn(s)[0] ?? (asName && !GENERIC.test(asName) ? asName : undefined);
  // "You pocket the ticket (mark this as a Special Item on your Action Chart)": the thing just before.
  // (Not "...in your belt (mark this...)": that's where it goes.)
  // (The bracket starts a sentence of its own, so the thing ends the one before.)
  const joined = /^\(/.test(s) ? `${before.at(-1) ?? ''} ${s}` : /^[^(]*\)/.test(s) ? `${before.at(-1) ?? ''} (${s}` : s;
  const just = /\b(?:the|a|an)\s+((?:[a-z][a-z-]*\s+){0,2}[a-z][a-z-]*)\s*\(\s*(?:mark|record|note)\s+(?:this|it)\b/.exec(joined)?.[1];
  if (!item && just) item = just.replace(/\b[a-z]/g, (c) => c.toUpperCase());
  // "...a potent Laumspur potion that will restore 5 ENDURANCE points. (Mark this under Backpack Items...)"
  const potion = /\b(?:a|an|the)\s+(?:[a-z]+\s+)?(\p{Lu}[\p{L}’'-]*)\s+(potion|elixir|tincture|draught)\b/u.exec(/\b(it|this)\b/i.test(s) ? `${before.at(-1) ?? ''} ${s}` : s);
  if (!item && potion && !GENERIC.test(potion[1])) item = `${potion[2][0].toUpperCase()}${potion[2].slice(1)} of ${potion[1]}`;
  // "...they have stolen all your gold! You will have to mark this": a loss, not a thing to add.
  if (!item && /\b(stolen|stole|steal|lost|lose|taken|took)\b/i.test(before.at(-1) ?? '')) return [];
  if (!item && /\b(it|this)\b/i.test(s)) item = lastNamed(before);
  if (!item) return [];
  // "the Crystal Star", named in full earlier as "a small Crystal Star Pendant".
  const full = before.flatMap((b) => [...b.matchAll(new RegExp(NAME, 'gu'))].map((m) => m[0])).find((n) => n.startsWith(`${item} `));
  if (full && !GENERIC.test(full)) item = full;
  const slot = slotOf(s, item, before.slice(-2).join(' '));
  return [{ kind: 'add', item: slot === 'meals' ? 'Meal' : item, slot, optional }];
}

/** "Mark this/it/them" right after "...for one Meal" / "...enough for two Meals": that many Meals. */
function mealsBefore(s: string, before: string[]): number | undefined {
  if (namesIn(s).length || !/\b(it|this|them|these)\b/i.test(s)) return undefined;
  const prev = before.at(-1) ?? '';
  const m = new RegExp(`\\b(${NUM})\\s+(?:such\\s+)?Meals?\\b`, 'i').exec(prev);
  // Not "...or eat one Meal": food found, not food eaten or paid for.
  if (!m || /\b(eat|eats|eaten|ate|buy|cost|pay|price)\b/i.test(prev)) return undefined;
  return toNumber(m[1]) ?? 1;
}

/** Putting something away yourself: "place it in your Backpack", "slip this Vordak Gem into your Backpack". */
const PACK = /\b(place|places|placed|put|puts|slip|slips|slipped|stow|stows|stowed|store|stores|stored|tuck|tucks|tucked|pack|packs|packed|drop|drops|dropped)\b[^.;]*?\b(?:in|into|inside)\s+your\s+Backpack\b/i;
const MEAL_FOOD = /\b(fruit|food|berries|bread|rations?|meat|fish|nuts|roots)\b/i;

function packEffects(s: string, at: number, before: string[], optional: boolean): ChartEffect[] {
  // Rules and lists ("These must be stored in your Backpack", "any of the following items"), not something you do.
  if (!/\byou\b/i.test(s.slice(0, at + 1)) && !/^(place|put|slip|stow|store|tuck)\b/i.test(s)) return [];
  if (/\b(must be|following|another|maximum|counts? as|instead of)\b/i.test(s)) return [];
  const head = s.slice(0, at + 40);
  // "a handful of Laumspur", "a sprig of Laumspur", or a named thing: "this Vordak Gem", "the Taunor Water".
  let item: string | undefined = namesIn(head).find((n) => !/^Backpack$/.test(n))
    ?? new RegExp(`\\b(?:handful|sprig|bunch|pinch|flask|vial|jar|bottle|phial|piece|pouch|bag|sack)\\s+of\\s+(${NAME})`, 'u').exec(head)?.[1];
  if (!item && /\b(it|them|this|these)\b/i.test(head)) item = lastNamed(before);
  // The full name used earlier: "Water" -> "Taunor Water", "Tome" -> "Tome of Darkness".
  const short = item;
  const full = short && [...before, s].flatMap((b) => [...b.matchAll(new RegExp(NAME, 'gu'))].map((m) => m[0]))
    .find((n) => n !== short && !/^The /.test(n) && (n.startsWith(`${short} `) || n.endsWith(` ${short}`)) && !GENERIC.test(n));
  if (full) item = full;
  if (item) return [{ kind: 'add', item, slot: WEAPONS.test(item) ? 'weapons' : 'backpack', optional }];
  // "You pick enough fruit for 2 Meals and store it in your Backpack."
  if (MEAL_FOOD.test(s)) {
    const n = new RegExp(`\\b(${NUM})\\s+Meals?\\b`, 'i').exec(s);
    const count = n ? toNumber(n[1]) ?? 1 : 1;
    return Array.from({ length: count }, () => ({ kind: 'add', item: 'Meal', slot: 'meals', optional }) as ChartEffect);
  }
  return [];
}

/** "6 Gold Crowns", "five gold coins", "3 Crowns". */
const BUY = /\b(?:buy|purchase|bought|purchased)\b/i;
/** Papers carried without a Backpack: "These papers need not be marked on your Action Chart (and thus do not require a Backpack)". */
const PAPERS = /^(Documents?|Papers?|Pass(?:es)?|Tickets?|Letters?|Maps?)$/i;
const BUY_PAY = new RegExp(`\\bif you (?:wish|want|decide|choose) to (?:buy|purchase) (?:the|a|an|these|this) ([\\p{L}’'-]+(?:\\s+of\\s+[\\p{L}’'-]+)?)(?=[\\s,])[^.;]*?\\bpay\\b[^.;]*?\\b(${NUM})\\s+Gold Crowns?\\b`, 'iu');
/** "If you wish to buy the documents, pay the boy 6 Gold Crowns": a Buy button for it, at that price. */
export function boughtThing(sentence: string): ChartEffect | undefined {
  const m = BUY_PAY.exec(sentence);
  if (!m) return undefined;
  const item = m[1][0].toUpperCase() + m[1].slice(1);
  return { kind: 'add', item, slot: PAPERS.test(item) ? 'specialItems' : WEAPONS.test(item) ? 'weapons' : 'backpack', optional: true, price: toNumber(m[2]) ?? 0 };
}
const PRICE = new RegExp(`\\b(?:yours for|sells? (?:it |them )?for|costs?|price (?:of|is)|for)\\s+(?:only |just |a mere |merely )?(${NUM})\\s+Gold Crowns?\\b`, 'gi');
/** The price named last before (or in) the sentence that buys: "It can be yours for only 12 Gold Crowns." */
export function priceIn(sentences: string[]): number | undefined {
  for (const s of [...sentences].reverse()) {
    const m = [...s.matchAll(PRICE)].at(-1);
    if (m) return toNumber(m[1]);
  }
  return undefined;
}
const GOLD_SUM = new RegExp(`\\b(${NUM})\\s+(?:Gold Crowns?|gold coins?|Crowns)\\b`, "i");
/** Picking money up: "reveals", "nets you", "you scoop up", "pocketing", "help yourself to". */
const TAKE_GOLD = /\b(reveal(s|ed|ing)?|nets? you|yields?|earn(s|ed)? you|scoop(s|ed|ing)? up|pocket(s|ed|ing)?|pick(s|ed|ing)? up|collect(s|ed|ing)?|gather(s|ed|ing)?|grab(s|bed|bing)?|help yourself|discover(s|ed)?|uncover(s|ed)?|finds?|found|takes? (it|them|the)|(you|and) take)\b/i;

function goldEffects(s: string, before: string[], optionalContext: boolean, counted: Set<string> = new Set()): ChartEffect[] {
  const m = GOLD_SUM.exec(s);
  const optional = optionalContext || OPTIONAL.test(s);
  if (!m) {
    // "Pocketing the coins, you...", "You take the Crowns": the sum was given just before.
    if (/^(?!.*\b(his|her|their|pay|give|hand)\b).*\b(pocket(s|ed|ing)?|scoop(s|ed|ing)? up|take|pick(s|ed|ing)? up|collect(s|ed|ing)?|gather(s|ed|ing)?|grab(s|bed|bing)?)\b[^.]*\b(coins|Crowns|gold|money)\b/i.test(s)) {
      for (let i = before.length - 1; i >= Math.max(0, before.length - 3); i--) {
        const g = GOLD_SUM.exec(before[i]);
        // Already given a button where the sum was found ("...reveals a Mace and 3 Gold Crowns." "You take the Mace and Crowns").
        if (g && counted.has(before[i])) return [];
        if (g && !/\b(pay|price|cost|fee|fare|toll|asks|demands|bet|wager|stake)\b/i.test(before[i])) return [{ kind: 'gold', delta: toNumber(g[1]), optional: true }];
      }
    }
    // "The hostel-keeper pockets your Crowns (erase these from your Action Chart)": the sum came earlier.
    if (/\b(erase|deduct)\b.*\bthese\b|\bCrowns\b.*\b(erase|deduct)\b/i.test(s) && /Action Chart/.test(s)) {
      for (let i = before.length - 1; i >= Math.max(0, before.length - 2); i--) {
        const g = GOLD_SUM.exec(before[i]);
        if (g && /\b(pay|price|cost|fee|fare|toll|hand|give|place|count)/i.test(before[i])) return [{ kind: 'gold', delta: -toNumber(g[1]), optional }];
      }
    }
    return [];
  }
  const n = toNumber(m[1]);
  // "12 Gold Crowns in the robber’s purse and another 4 Gold Crowns in a wooden box".
  const found = [...s.matchAll(new RegExp(GOLD_SUM.source, 'gi'))].reduce((t, g) => t + (toNumber(g[1]) ?? 0), 0);
  if (!n) return [];
  // Selling by the item, gambling: depends on what the reader does.
  if (/\b(per|each|apiece)\b|\bif\b.*\b(win|wins|won|lose|total|score)\b|\b(win|wins|won|lose)\b.*\bif\b/i.test(s)) return [];
  const pre = s.slice(0, m.index);
  // Prices, offers you haven't taken up, bets, exchange rates: not a change yet.
  if (/\b(will|would|could|cost|costs|costing|price|worth|equivalent|equals|limit|minimum|bet|wager|stake|asks|demands|want|fare|fee|toll|each|per|apiece)\b|=|‘/i.test(s) && !/\b(erase|deduct)\b/i.test(s)) {
    if (/\boffers? you\b/i.test(pre)) return [{ kind: 'gold', delta: n, optional: true }];
    return [];
  }
  if (/\boffers? you\b/i.test(pre)) return [{ kind: 'gold', delta: n, optional: true }];
  if (!/\babout to\b/i.test(pre) && /\byou\b[^.]*\b(hand over|hand (him|her|them|it)|give (him|her|them|it)|pay|place|count out|tip|spend|toss|slip)\b|\b(erase|deduct)\b/i.test(pre + ' ' + s.slice(m.index))
      && !/\b(gives? you|hands? you|pays? you)\b/i.test(pre)) {
    return [{ kind: 'gold', delta: -n, optional }];
  }
  if (/\b(you (also )?(find|found|discover|uncover|count|collect|receive|win|won)|contain(s|ing)?|gives? you|hands? you|pays? you|add)\b/i.test(pre)) {
    return [{ kind: 'gold', delta: found, optional }];
  }
  // Money lying there to be picked up: a Take button. Not coins taken out of your own pouch.
  if (TAKE_GOLD.test(pre) && !/\b(take|takes|took) out\b|\bfrom (your|his|her) (money |belt )?(pouch|purse)\b/i.test(s) && !/\b(he|she|they|it) (finds?|found|discovers?|takes?|pockets?)\b|\bif you\b/i.test(pre)) {
    return [{ kind: 'gold', delta: found, optional: true }];
  }
  return [];
}

/** Action Chart changes asked for in a section, by paragraph. */
export function chartEffects(section: Element): ParagraphEffects[] {
  const out: ParagraphEffects[] = [];
  const paragraphs = Array.from(section.querySelectorAll('p')).filter((p) => !/\b(combat|choice)\b/.test(p.className));
  let previous: string[] = [];
  const counted = new Set<string>();
  for (const p of paragraphs) {
    const sentences = sentencesOf(p.textContent ?? '');
    const effects: ChartEffect[] = [];
    let goldBefore = false;
    const packed: ChartEffect[] = [];
    sentences.forEach((s, i) => {
      const before = [...previous, ...sentences.slice(0, i)];
      // "You may take it if you wish. Mark it on your Action Chart..." is still optional.
      const optionalContext = sentences.slice(Math.max(0, i - 2), i).some((x) => /\b(if you wish|you may|if you want|if you decide)\b/i.test(x)) && /\b(it|them|this)\b/i.test(s);
      // "(erase these from your Action Chart)" right after the sum was already counted.
      // "...8 Gold Crowns and a Brass Whistle. You may take these if you wish."
      const next = sentences[i + 1] ?? '';
      const offeredAfter = (/\b(you may|if you wish|take what)\b/i.test(next) && /\b(these|them|any|what you|Crowns|Gold)\b/.test(next)) || /\b(?:those|the|any) items (?:that )?you (?:take|keep)\b/i.test(next);
      // "If you wish to buy the documents, pay the boy 6 Gold Crowns": something bought, not just gold paid.
      const bought = boughtThing(s);
      if (bought) { effects.push(bought); counted.add(s); goldBefore = false; return; }
      const gold = goldEffects(s, before, optionalContext, counted).map((e) => (e.kind === 'gold' && e.delta > 0 && offeredAfter ? { ...e, optional: true } : e));
      if (gold.length) counted.add(s);
      const repeat = goldBefore && !GOLD_SUM.test(s);
      goldBefore = gold.length > 0;
      const price = BUY.test(s) ? priceIn([...before, s]) : undefined;
      const items = itemEffects(s, before, optionalContext).map((e) => (price && e.kind === 'add' && e.slot !== 'meals' ? { ...e, price } : e));
      // Stowing it is only a fallback for when the text doesn't also say to mark it on the chart.
      if (PACK.test(s) && !CHART.test(s)) packed.push(...items);
      else effects.push(...items);
      effects.push(...(repeat ? [] : gold));
      effects.push(...enduranceEffects(s, [...out.flatMap((o) => o.effects), ...effects], sentences, sentences[i - 1]));
      effects.push(...lossEffects(s, sentences[i - 1]));
    });
    // "...offers you some food for your journey ahead. There is enough for two Meals.": a gift of Meals.
    const fed = new RegExp(`\\b(?:offers?|gives?|hands?) you (?:some |a little |a parcel of |a bag of )?(?:food|provisions|rations)\\b[^.!?]*[.!?]\\s+There is enough (?:food )?for (${NUM}) Meals?\\b`, 'iu').exec(p.textContent ?? '');
    if (fed && !effects.some((e) => e.kind === 'add' && e.slot === 'meals')) {
      effects.push(...Array.from({ length: toNumber(fed[1]) ?? 1 }, () => ({ kind: 'add', item: 'Meal', slot: 'meals', optional: true }) as ChartEffect));
    }
    if (!effects.some((e) => e.kind === 'add')) {
      // "...and you have gathered enough for two such Meals": one entry per Meal of it.
      const servings = new RegExp(`\\benough for (${NUM}) (?:such )?Meals\\b`, 'i').exec(p.textContent ?? '');
      const n = servings ? toNumber(servings[1]) ?? 1 : 1;
      effects.push(...packed.map((e) => (e.kind === 'add' && e.slot !== 'meals' && n > 1 ? { ...e, count: n } : e)));
    }
    // "If the number picked is 7–9, ... Lose 3 ENDURANCE points": the whole paragraph is one outcome of several.
    if (/^(if|unless)\b/i.test(sentences[0] ?? '') && conditionOf(sentences[0]) === null) {
      effects.forEach((e) => { if (e.kind === 'endurance' && !e.cond) e.optional = true; });
    }
    // "Pick a number ... This equals the number of Gold Crowns that you win ... you hand over 1 Gold Crown":
    // paid out of the winnings, so it waits for the pick (a button) rather than happening on arrival.
    const upTo = [...previous, ...sentences];
    if (upTo.some((x, k) => /Random Number Table/i.test(x) && !!goldAmount(upTo.slice(k).join(' ')))) {
      effects.forEach((e) => { if (e.kind === 'gold') e.optional = true; });
    }
    // A price paid by the text itself ("pay him 5 Gold Crowns and mark the Rope"): not charged twice.
    if (effects.some((e) => e.kind === 'gold' && e.delta < 0)) effects.forEach((e, k) => { if (e.kind === 'add' && e.price) { const { price: _, ...rest } = e; effects[k] = rest; } });
    if (effects.length) out.push({ paragraph: p, effects });
    previous = sentences;
  }
  return out;
}

const EP = 'ENDURANCE\\s+points?';
const LOSS = new RegExp(`\\b(?:lose|deduct)\\s+(only\\s+)?(?:a further\\s+|an?\\s+(?:extra|additional)\\s+|another\\s+)?(${NUM})\\s+(?:more\\s+)?${EP}`, 'i');
const GAIN = new RegExp(`\\b(?:restore|regain|recover|gain|add)\\s+(?:a further\\s+|another\\s+)?(${NUM})\\s+(?:lost\\s+|extra\\s+|bonus\\s+)?(?:${EP}|points? to your (?:current )?ENDURANCE)`, 'i');
const FULL = /\brestore\b[^.;]*\bENDURANCE\b[^.;]*\b(original|initial|full|maximum)\b|\brestore all (?:of )?(?:your |the )?lost ENDURANCE\b/i;
/** Not a change to make now: per round, to an enemy, hypothetical, or the outcome of a choice. */
const NOT_NOW = /\b(each|every|per|rounds?|enemy|enemies|opponents?|foes?|adversary|its ENDURANCE|their ENDURANCE|would|could|might|will|turn to|if you lose|instead of|when (?:eaten|consumed|used)|Meals?)\b|\b(?:he|she|it|they|creature)\s+(?:loses|lose)\b/i;
/** Plus as much as it takes to fill up again. */
export const FULL_ENDURANCE = 999;

/** A condition turned around: "lose only 3 if you have a Psychic Ring" makes the full loss apply without one. */
function negate(c: ChoiceCondition): ChoiceCondition {
  return c.kind === 'gold' ? c : { ...c, negated: !c.negated, all: false };
}

/** Whether a sentence's condition can be judged: disciplines and items, not e.g. "If you survive". */
function conditionOf(clause: string): ChoiceCondition | null | undefined {
  const m = /\b(?:if|unless)\b[^;:()]*?(?=,\s*(?:you|lose|deduct|restore|add|then)\b|[;:()]|$)/i.exec(clause);
  if (!m) return undefined;
  const c = choiceCondition(m[0]);
  // "Unless you possess a Platinum Amulet, a Talisman of Ishir, or the Discipline of Grand Nexus": too mixed to judge.
  if (c && !c.kind && /\b(a|an)\s+\p{Lu}/u.test(m[0])) return null;
  return c && c.kind !== 'gold' ? c : null;
}

const MEAL = new RegExp(`\\beat\\s+(${NUM})\\s+Meals?\\b[^.;]*?\\bor\\s+(?:you (?:must|will)\\s+)?(?:lose|deduct)\\s+(?:an?\\s+(?:additional|further)\\s+)?(${NUM})\\s+${EP}`, 'i');
/** "Unless you eat a Meal now you must lose 3 ENDURANCE points." */
// "Unless you have food in your Backpack, the poor meal leaves you hungry and you lose 2 ENDURANCE points."
const UNLESS_MEAL = new RegExp(`\\bunless you (?:eat\\s+(${NUM})\\s+Meals?|have (?:a Meal|food) in your Backpack)\\b[^.;]*?\\b(?:lose|deduct)\\s+(${NUM})\\s+${EP}`, 'i');
/** "You must eat a Meal here which will cost you 1 Gold Crown unless you have a Meal in your Backpack". */
const PAID_MEAL = new RegExp(`\\bmust\\s+(?:\\w+\\s+)?eat\\s+(${NUM})\\s+Meals?\\b[^.;]*?\\bcosts?\\s+(?:you\\s+)?(${NUM})\\s+Gold Crowns?\\b[^.;]*?\\bunless you have (?:a Meal|food|Meals?)\\b`, 'i');
const MUST_EAT = new RegExp(`\\bmust\\s+(?:now\\s+|soon\\s+|also\\s+)?eat\\s+(${NUM})\\s+Meals?\\b`, 'i');
/** What going without a Meal costs when you are told to eat one. */
const MEAL_LOSS = 3;
/** "you cannot use Grand Huntmastery in this instance", "unable to use it within the Maaken Mines to hunt for food". */
const NO_HUNTING = /(?=[^.]*\bHunt)(?=[^.]*\b(cannot|unable|not be used|may not|can['’]t|not able)\b)(?=[^.]*\b(food|Meals?|forage|eat|eating|instance|occasion)\b)/i;

/**
 * "Unless you have just eaten, you lose 3 ENDURANCE points from hunger" (Book 3, §132). Its footnote gives the
 * Collector's Edition's rule: a Meal you carry may be eaten to avoid the loss.
 */
const UNLESS_FED = new RegExp(`\\bunless you have just eaten\\b[^.;]*?\\b(?:lose|deduct)\\s+(${NUM})\\s+${EP}`, 'i');

/** The section feeds you: "You are very hungry and quickly consume the cooked animal". */
export function feedsYou(section: Element): boolean {
  return Array.from(section.querySelectorAll('p')).some((p) => !p.classList.contains('choice')
    && /\b(?:you|and)\s+(?:you\s+)?(?:quickly|hungrily|eagerly|greedily)\s+(?:consume|eat|devour)\b/i.test((p.textContent ?? '').replace(/\s+/g, ' ')));
}

function enduranceEffects(sentence: string, effects: ChartEffect[], sentences: string[], prev = ''): ChartEffect[] {
  const meal = MEAL.exec(sentence) ?? UNLESS_MEAL.exec(sentence);
  // Food from the Backpack only: Hunting doesn't stand in.
  const hunting = !sentences.some((x) => NO_HUNTING.test(x)) && !(meal && /\bin your Backpack\b/i.test(meal[0]));
  if (meal) return [{ kind: 'meal', count: (meal[1] && toNumber(meal[1])) || 1, loss: toNumber(meal[2]) ?? 0, hunting, optional: true }];
  const unfed = UNLESS_FED.exec(sentence);
  if (unfed) return [{ kind: 'meal', count: 1, loss: toNumber(unfed[1]) ?? MEAL_LOSS, hunting: false, optional: true, unlessFed: true }];
  const paid = PAID_MEAL.exec(sentence);
  if (paid) return [{ kind: 'meal', count: toNumber(paid[1]) ?? 1, loss: 0, price: toNumber(paid[2]) ?? 1, hunting: false, optional: true }];
  // "You are hungry and must eat a Meal during your ride": without food, the rules take 3 ENDURANCE points.
  // (Not a meal you pay for: "You must eat a Meal here which will cost you 1 Gold Crown".)
  const must = MUST_EAT.exec(sentence);
  if (must && !/\b(cost|pay|Gold|Crowns?|if you (decide|choose|prefer))\b/i.test(sentence)) {
    return [{ kind: 'meal', count: toNumber(must[1]) ?? 1, loss: MEAL_LOSS, hunting, optional: true }];
  }
  // "If you have the Kai Discipline of Healing, any ENDURANCE points that you may have lost on your adventure so
  // far are restored ... If you do not possess the skill, restore half of any points you have lost in combat."
  // "He restores all the ENDURANCE points you may have lost so far on your adventure", too.
  if (/\bENDURANCE points?\b[^.;]*\blost\b[^.;]*\b(?:are|is) restored\b|\b(?:restores?|heals?) (?:all|any) (?:of )?(?:the |your )?ENDURANCE points (?:that )?you (?:may )?have lost\b/i.test(sentence)) {
    // "..., and he gives you a potion that will restore 5 ENDURANCE points if swallowed": another matter.
    const cond = conditionOf(sentence.split(/,\s+and\s+(?:he|she|they|it)\s+gives?\b/i)[0]);
    return [cond ? { kind: 'endurance', delta: FULL_ENDURANCE, optional: false, cond } : { kind: 'endurance', delta: FULL_ENDURANCE, optional: cond === null }];
  }
  if (/\brestore half (?:of )?(?:any |all )?(?:(?:your|the) )?(?:ENDURANCE )?points (?:that )?you have lost\b/i.test(sentence)) {
    // "If you do not possess the skill": the one named just before.
    const earlier = [...effects].reverse().find((e) => e.kind === 'endurance' && e.cond);
    const cond = /^\s*if you do not (?:possess|have) (?:the|this) (?:skill|Discipline)\b/i.test(sentence) && earlier?.kind === 'endurance' && earlier.cond ? negate(earlier.cond) : conditionOf(sentence);
    return [cond ? { kind: 'endurance', delta: 1, half: true, optional: false, cond } : { kind: 'endurance', delta: 1, half: true, optional: cond === null }];
  }
  const out: ChartEffect[] = [];
  sentence.split(/;\s*/).forEach((clause, ci) => {
    // "If the number is even (0, 2, 4, 6, 8), deduct 10...": the condition was cut off before the bracket.
    const context = ci === 0 && /^[^(]*\)/.test(clause) ? `${prev} ${clause}` : clause;
    const loss = LOSS.exec(clause);
    const gain = GAIN.exec(clause);
    const full = FULL.test(clause);
    if ((!loss && !gain && !full) || NOT_NOW.test(clause)) return;
    // "There is enough Kourshah in the bottle to restore a further 4": what an item does, not a change now.
    if (!loss && /\bto (restore|regain|recover|gain)\b/i.test(clause)) return;
    const delta = loss ? -(toNumber(loss[2]) ?? 0) : full ? FULL_ENDURANCE : toNumber(gain![1]) ?? 0;
    if (!delta) return;
    const cond = conditionOf(context);
    // "(you may restore 3 ENDURANCE points)" after a night's sleep is yours to take; "if you wish to drink
    // this potion you can restore..." is up to the reader. "You may lose" is hypothetical.
    if (/\b(may|can)\b/i.test(clause) && !(delta > 0 && cond === undefined && /^you may (restore|regain|recover)\b/i.test(clause))) {
      if (delta > 0) out.push({ kind: 'endurance', delta, optional: true });
      return;
    }
    const effect: ChartEffect = cond === null ? { kind: 'endurance', delta, optional: true }
      : cond ? { kind: 'endurance', delta, optional: false, cond } : { kind: 'endurance', delta, optional: false };
    // "Lose 5 ENDURANCE points. If you possess a Shield, lose only 2": the first is for those without.
    if (loss?.[1] || /\binstead\b/i.test(clause)) {
      const all = [...effects, ...out];
      const before = all.reverse().find((e) => e.kind === 'endurance' && !e.cond && !e.optional);
      if (before && before.kind === 'endurance') {
        if (effect.kind === 'endurance' && effect.cond) before.cond = negate(effect.cond);
        else if (cond !== undefined) { before.optional = true; effect.optional = true; }
      }
    }
    out.push(effect);
  });
  return out;
}

const ORDINAL: Record<string, number> = { first: 0, second: 1, third: 2, fourth: 3, fifth: 4, last: -1 };
const LIST_SLOT = (s: string) => (/Special Items?/i.test(s) ? 'specialItems' : /Weapons?/i.test(s) ? 'weapons' : 'backpack') as 'backpack' | 'weapons' | 'specialItems';

/**
 * Losing things: "you lose all of your Gold Crowns", "you have lost your Backpack and everything it contained",
 * "you have lost your weapon(s)", "erase the first item on your list of Backpack Items", "lose 1 Backpack Item of
 * your choice". Conditional ones ("If the number is 0–4, ...") are left to the reader.
 */
function lossEffects(sentence: string, prev = ''): ChartEffect[] {
  const s = sentence;
  if (/\b(would|could|might|unless|until|except|exception|asterisk|temporarily|if you (?:wish|want|decide|choose)|if you lose)\b/i.test(s)) return [];
  if (/\bconfiscat/i.test(s)) return [];
  // "If the number is 5–9, he has stolen..." (and "It the number...", a misprint) depends on the pick.
  const optional = /^\s*(?:if|should)\b/i.test(s) || /\bthe number\b/i.test(s) || (/^[^(]*\)/.test(s) && /\bif\b/i.test(prev));
  const out: ChartEffect[] = [];
  if (/\b(?:lose|lost|erase|delete|stolen|steals?|takes?|took)\b[^.;]*\ball (?:of )?(?:(?:your|the) Gold Crowns|your (?:gold|money))\b|\byour Belt Pouch (?:is|has been) (?:stolen|lost|empty)/i.test(s)) {
    out.push({ kind: 'clear', slot: 'gold', optional });
  }
  if (/\b(?:lost|lose) your Backpack\b|\bripped away your Backpack\b|\berase (?:everything|all the items) in your Backpack\b|\berase all (?:of )?your Backpack Items\b|\berase all (?:your )?Weapons and Backpack Items\b|\b(?:lost|lose) your weapons?(?:\(s\))? and (?:your )?Backpack\b|\byour Backpack (?:is|has been) (?:lost|stolen|destroyed)\b/i.test(s)) {
    out.push({ kind: 'clear', slot: 'backpack', optional });
  }
  if (/\b(?:lost|lose) your weapons?(?:\(s\))?\b|\b(?:lost|lose) your Backpack and (?:your )?weapons?\b|\berase all (?:of )?your Weapons\b|\berase all Weapons\b/i.test(s)) {
    out.push({ kind: 'clear', slot: 'weapons', optional });
  }
  // "Any Weapons and Backpack Items that you possessed before the storm have been lost."
  const lostKinds = /\b(?:any|all)(?: (?:of )?your)? (Weapons|Backpack Items)(?: and (?:your |all |any )?(Weapons|Backpack Items))?\b[^.;]*?\b(?:have been|has been|are|were) lost\b/i.exec(s);
  if (lostKinds && !out.length) {
    for (const k of [lostKinds[1], lostKinds[2]].filter(Boolean)) {
      out.push(/^Weapons$/i.test(k) ? { kind: 'clear', slot: 'weapons', optional } : { kind: 'clear', slot: 'backpack', optional, itemsOnly: true });
    }
  }
  const at = new RegExp(`\\b(?:erase|delete|stolen|steals?|lose|lost|remove)\\b[^.;]*?\\bthe (first|second|third|fourth|fifth|last) (?:item|one)\\b[^.;]*?\\b(?:list of|your) (Backpack Items|Special Items|Weapons)`, 'i').exec(s);
  if (at) out.push({ kind: 'drop', slot: LIST_SLOT(at[2]), count: 1, at: ORDINAL[at[1].toLowerCase()], optional });
  // "lose 1 Special Item and 1 Backpack Item of your choice", "Erase any two Backpack Items", "any Weapon of your choice".
  if (/\b(?:lose|erase|delete|remove|discard)\b/i.test(s) && !/\b(need not|needn['’]t|not need|no need|may|can)\b/i.test(s) && /\bof your (?:own )?(?:choice|choosing)\b|\b(?:erase|delete|discard)\b[^.;]*\bany\b/i.test(s)) {
    for (const m of s.matchAll(new RegExp(`\\b(?:any\\s+)?(${NUM}|any)\\s+(Backpack Items?|Special Items?|Weapons?)\\b`, 'gi'))) {
      const n = /^any$/i.test(m[1]) ? 1 : toNumber(m[1]) ?? 1;
      const slot = LIST_SLOT(m[2]);
      if (!out.some((e) => e.kind === 'drop' && e.slot === slot && e.at === undefined)) out.push({ kind: 'drop', slot, count: n, optional: true });
    }
  }
  return out;
}

/** Whether a conditional ENDURANCE change applies to this character, and why; undefined if it can't be told. */
export function enduranceCheck(e: ChartEffect, c: Character): ChoiceCheck | undefined {
  return e.kind === 'endurance' && e.cond ? checkChoice(e.cond, c) : undefined;
}

/** The character's discipline that finds food instead of eating a Meal: Hunting, Huntmastery, Grand Huntmastery. */
export function huntingDiscipline(c: Character): string | undefined {
  return c.disciplines.find((d) => /Hunt/.test(d) && RULES[c.series].disciplines.includes(d));
}

/**
 * Whether this item is already on the chart, for adding it: the same name, or the full name of which
 * the text uses the start ("the Tome" for the Tome of Darkness). "Laumspur" is not a "Potion of Laumspur".
 */
function carries(list: string[], name: string): boolean {
  const want = itemWords(name);
  if (!want.length) return false;
  return list.some((entry) => {
    const have = itemWords(entry);
    return have.length >= want.length && want.every((w, i) => have[i] === w);
  });
}

/** The Backpack itself, bought or found: "Backpack—1 Gold Crown". */
const isBackpack = (e: ChartEffect) => e.kind === 'add' && e.item === 'Backpack';

/** Whether this would put something in a Backpack you no longer have. */
export function needsBackpack(c: Character, e: ChartEffect): boolean {
  return !!c.noBackpack && e.kind === 'add' && !isBackpack(e) && (e.slot === 'backpack' || (e.slot === 'meals' && (e.count ?? 1) > 0));
}

const inventory = (c: Character) => [...c.weapons, ...c.backpack, ...c.specialItems];

/** Whether the effect is already reflected on the chart (an item is there or gone). */
export function isApplied(c: Character, e: ChartEffect): boolean {
  // Anywhere on the chart: "stow the Tome in your Backpack" when it's already a Special Item.
  if (isBackpack(e)) return !c.noBackpack;
  if (e.kind === 'add') return e.slot === 'meals' ? false : carries(inventory(c), e.item);
  if (e.kind === 'note') return noteLines(c).includes(e.text);
  if (e.kind === 'remove') return !hasItem(inventory(c), e.item) && !c.specialItems.some((x) => shortName(x, e.item));
  return false;
}

export function applyEffect(c: Character, e: ChartEffect): Character {
  if (e.kind === 'endurance' && e.half) return { ...c, endurance: c.endurance + Math.floor(Math.max(0, c.maxEndurance - c.endurance) / 2) };
  if (e.kind === 'endurance') return { ...c, endurance: Math.max(0, Math.min(c.maxEndurance, c.endurance + e.delta)) };
  if (e.kind === 'clear') {
    if (e.slot === 'gold') return { ...c, gold: 0 };
    return e.slot === 'backpack' ? { ...c, backpack: [], meals: 0, ...(e.itemsOnly ? {} : { noBackpack: true }) } : { ...c, weapons: [] };
  }
  if (e.kind === 'drop') {
    if (e.at === undefined) return c;
    const list = c[e.slot];
    const i = e.at < 0 ? list.length - 1 : e.at;
    return i >= 0 && i < list.length ? { ...c, [e.slot]: list.filter((_, j) => j !== i) } : c;
  }
  if (e.kind === 'sell') {
    if (!carries(c.weapons, e.item) && !carries(c.backpack, e.item) && !carries(c.specialItems, e.item)) return c;
    return { ...applyEffect(c, { kind: 'remove', item: e.item, optional: true }), gold: Math.min(MAX_GOLD, c.gold + e.price) };
  }
  if (e.kind === 'meal' && e.price) return c.meals >= e.count ? { ...c, meals: c.meals - e.count } : { ...c, gold: Math.max(0, c.gold - e.price) };
  if (e.kind === 'meal') return c.meals >= e.count ? { ...c, meals: c.meals - e.count } : applyEffect(c, { kind: 'endurance', delta: -e.loss, optional: true });
  if (e.kind === 'gold') return { ...c, gold: Math.max(0, Math.min(MAX_GOLD, c.gold + e.delta)) };
  if (e.kind === 'note') return noteLines(c).includes(e.text) ? c : { ...c, notes: [c.notes.trim(), e.text].filter(Boolean).join('\n') };
  if (e.kind === 'add') {
    if (isBackpack(e)) return c.noBackpack ? { ...c, noBackpack: false, gold: e.price ? Math.max(0, c.gold - e.price) : c.gold } : c;
    if (needsBackpack(c, e)) return c;
    if (e.slot === 'meals') return { ...c, meals: Math.max(0, c.meals + (e.count ?? 1)) };
    if (!e.each && carries(inventory(c), e.item)) return c;
    const gold = e.price ? Math.max(0, c.gold - e.price) : c.gold;
    return { ...c, gold, [e.slot]: [...c[e.slot], ...Array.from({ length: e.count ?? 1 }, () => e.item)] };
  }
  // Remove the first entry that is this item, from wherever it is: the same name first, then a looser match.
  const same = (x: string) => itemWords(x).join(' ') === itemWords(e.item).join(' ');
  for (const match of [same, (x: string) => hasItem([x], e.item)]) {
    for (const slot of ['specialItems', 'backpack', 'weapons'] as const) {
      const i = c[slot].findIndex(match);
      if (i >= 0) return { ...c, [slot]: c[slot].filter((_, j) => j !== i) };
    }
  }
  // A shorter name for it among the Special Items: "Seal" for the Seal of Hammerdal.
  const i = c.specialItems.findIndex((x) => shortName(x, e.item));
  if (i >= 0) return { ...c, specialItems: c.specialItems.filter((_, j) => j !== i) };
  return c;
}

/** "Seal" is a shorter name for the "Seal of Hammerdal": its words all come from the full name, head word first. */
function shortName(entry: string, full: string): boolean {
  const have = itemWords(entry);
  const want = itemWords(full);
  return have.length > 0 && have.length < want.length && have[0] === want[0] && have.every((w) => want.includes(w));
}

/** The notes on the Action Chart, a line each. */
export const noteLines = (c: Character) => (c.notes ?? '').split('\n').map((l) => l.trim()).filter(Boolean);

const SLOT_LABEL: Record<Slot, string> = { weapons: 'Weapon', backpack: 'Backpack Item', specialItems: 'Special Item', meals: 'Meal' };

const LIST_NAME = { backpack: 'Backpack Item', weapons: 'Weapon', specialItems: 'Special Item' } as const;

export function describe(e: ChartEffect): string {
  if (isBackpack(e) && e.kind === 'add') return `+ Backpack (to carry Backpack Items and Meals)${e.price ? ` · −${e.price} Gold Crown${e.price === 1 ? '' : 's'}` : ''}`;
  if (e.kind === 'clear') return e.slot === 'gold' ? 'all Gold Crowns lost' : e.slot === 'backpack' ? (e.itemsOnly ? 'all Backpack Items lost' : 'Backpack lost, with everything in it') : 'all Weapons lost';
  if (e.kind === 'drop') {
    const what = LIST_NAME[e.slot];
    return e.at !== undefined ? `− the ${['first', 'second', 'third', 'fourth', 'fifth'][e.at] ?? 'last'} ${what}` : `− ${e.count} ${what}${e.count > 1 ? 's' : ''} of your choice`;
  }
  if (e.kind === 'endurance' && e.half) return '+ half of lost ENDURANCE';
  if (e.kind === 'endurance') return e.delta >= FULL_ENDURANCE ? 'ENDURANCE restored to full' : `${e.delta > 0 ? '+' : '−'}${Math.abs(e.delta)} ENDURANCE`;
  if (e.kind === 'meal') return `Eat ${e.count > 1 ? `${e.count} Meals` : 'a Meal'} or ${e.price ? `pay ${e.price} Gold Crown${e.price === 1 ? '' : 's'}` : `−${e.loss} ENDURANCE`}`;
  if (e.kind === 'gold') return `${e.delta > 0 ? '+' : '−'}${Math.abs(e.delta)} Gold Crown${Math.abs(e.delta) === 1 ? '' : 's'}`;
  if (e.kind === 'sell') return `Sell ${e.item} · +${e.price} Gold Crown${e.price === 1 ? '' : 's'}`;
  if (e.kind === 'remove') return `− ${e.item}`;
  if (e.kind === 'note') return `Note: ${e.text}`;
  return e.slot === 'meals' ? `${(e.count ?? 1) < 0 ? '−' : '+'}${Math.abs(e.count ?? 1)} Meal${Math.abs(e.count ?? 1) > 1 ? 's' : ''}` : `+ ${e.count && e.count > 1 ? `${e.count} × ` : ''}${e.item} (${SLOT_LABEL[e.slot]})${e.price ? ` · −${e.price} Gold Crown${e.price === 1 ? '' : 's'}` : ''}`;
}

/** The changes to make on arriving at a section: the ones the text doesn't leave to the reader. */
export function arrivalEffects(section: Element, c?: Character): ChartEffect[] {
  return chartEffects(section).flatMap((p) => p.effects).filter((e) => !e.optional && (e.kind !== 'endurance' || !e.cond || (!!c && enduranceCheck(e, c)?.met === true)));
}

const COUNT = '(?:[Aa]|[Aa]n|[Ss]ome|[Oo]ne|[Tt]wo|[Tt]hree|[Ff]our|[Ff]ive|[Ss]ix|[Ss]even|[Ee]ight|[Nn]ine|[Tt]en|\\d+|[Aa]nother|(?:[Aa]|[Oo]ne) pair of|[Aa] set of|[Aa] bag of|[Aa] flask of|[Aa] vial of|[Aa] jar of)';
/** Capitalised words that name people, peoples or places rather than things you can carry. */
const NOT_THING = /^(Lord|Lady|King|Queen|Prince|Princess|Captain|Sergeant|Master|Brother|Sister|Father|Mother|Sir|Mount|Port|River|Lake|Forest|City|Kai|Magnakai|Giaks?|Kraan|Drakkarim|Darklords?|Sommlending|Sommerlund)\b/;

/**
 * Items a paragraph offers without saying exactly what to record ("Next to the chest are a Short Sword and
 * a Tinderbox. You may take them and a Torch if you wish"): every capitalised thing introduced by "a", "an",
 * "some" or a number.
 */
/** The text leaves it to you to take what's there: "You may take these items", "Take what you wish". */
export const OFFER = /\b(you may (also )?(take|keep|pick up)|take what(ever)? you (wish|want)|take any\b|if you (wish|want|decide) to (take|keep)|you can take|(?:those|the|any) items (?:that )?you (?:take|keep|wish to (?:take|keep)))/i;

export function offeredItems(paragraph: Element): ChartEffect[] {
  const text = clean(paragraph.textContent ?? '');
  const out: ChartEffect[] = [];
  // A paragraph about losing or handing over things offers nothing.
  // ("Lose 2 ENDURANCE points" and "you had not lost it" don't count.)
  if (/\b(erase|delete|discard|hand (it )?over|confiscat|stake|gamble|neither)\w*|\blose (all|your|the|it|them|this|these|one|a|an)\b/i.test(text)) return [];
  const special = /\bas (a )?Special Items?\b/.test(text);
  const onlyOne = /\b(keep|take|choose|select) (only |just )?(one|either)\b/i.test(text);
  // "a fine Sword": one describing word may come first, before a weapon.
  for (const m of text.matchAll(new RegExp(`\\b(${COUNT})\\s+(?:([a-z][\\p{L}-]*)\\s+)?(${NAME})`, 'gu'))) {
    if (m[2] && !WEAPONS.test(m[3].replace(/s$/, ''))) continue;
    // "five Torches" -> 5 × Torch, "2 Potions of Laumspur" -> 2 × Potion of Laumspur.
    // "...three Swords. You may keep one if you wish": only one of them.
    const said = /^\d+$/.test(m[1]) ? Number(m[1]) : WORDS[m[1].toLowerCase()] ?? 1;
    const n = onlyOne ? 1 : said;
    let item = m[3].replace(/\s+\d+$/, '');
    if (said > 1 && !/^Meals?$/.test(item)) item = singular(item);
    // "a Durenese herbwarden", "a V-shaped joint": a describing word, not a thing.
    const next = /^\s+([a-z][\p{L}-]*)/u.exec(text.slice(m.index! + m[0].length))?.[1];
    if (next && !/^(and|or|of|on|in|at|to|from|with|that|which|who|for|by|under|lying|hanging|tucked|propped|standing|attached|before|but|if|as|bearing|bears|containing|made|carved|wrapped|slung|inside|beside|among|near|nor)$/.test(next)) continue;
    if (GENERIC.test(item) || (NOT_THING.test(item) && !WEAPONS.test(item)) || out.some((e) => e.kind === 'add' && e.item === item)) continue;
    if (/^Gold\b|Crowns?$|ENDURANCE|COMBAT/.test(item)) continue;
    const slot: Slot = /^Meals?$/.test(item) ? 'meals' : WEAPONS.test(item.replace(/s$/, '')) ? 'weapons' : special ? 'specialItems' : 'backpack';
    out.push({ kind: 'add', item: slot === 'meals' ? 'Meal' : item, slot, optional: true, ...(n > 1 ? { count: n } : {}) });
  }
  const sentences = sentencesOf(text);
  // "You discover 5 Gold Crowns, a Dagger, and to your great relief the Seal of Hammerdal on his finger": a
  // thing named with "the" among things counted.
  for (const sentence of sentences) {
    const found = /\byou (?:\w+ )?(?:discover|find|found|uncover)\b(.*)$/i.exec(sentence);
    if (!found || /\b(no|not|nor|never|fail\w*)\b|n['’]t\b/i.test(sentence) || !new RegExp(`\\b(?:${COUNT})\\s+${NAME}`, 'u').test(found[1])) continue;
    for (const part of found[1].split(/\s*,\s*(?:and\s+)?|\s+and\s+/)) {
      if (new RegExp(`^(?:${COUNT})\\s`, 'u').test(part.trim())) continue;
      const m = new RegExp(`\\bthe\\s+(${NAME})`, 'u').exec(part);
      if (!m) continue;
      const item = m[1].trim();
      if (GENERIC.test(item) || (NOT_THING.test(item) && !WEAPONS.test(item)) || /^Gold\b|Crowns?$/.test(item) || out.some((e) => e.kind === 'add' && e.item === item)) continue;
      const worn = /\bon (?:his|her|its|their|your) (?:finger|wrist|head)|\b(?:a)?round (?:his|her|its|their|your) (?:neck|wrist|waist)/i.test(part) || /\b(Seal|Ring|Amulet|Medallion|Talisman|Pendant|Brooch)\b/.test(item);
      out.push({ kind: 'add', item, slot: WEAPONS.test(item) ? 'weapons' : worn || special ? 'specialItems' : 'backpack', optional: true });
    }
  }
  // "You may take both the Dagger and the Crowns", "take either the Dagger or a Spear": named with "the".
  for (const [si, sentence] of sentences.entries()) {
    if (!/\b(may|wish|can|if you)\b/i.test(sentence)) continue;
    // "The Prince’s Sword lies at your feet. You may pick up and use this weapon if you wish."
    if (/\b(take|keep|pick up)\b[^.]*\b(it|this (weapon|item))\b/i.test(sentence) && !new RegExp(`\\b(?:take|keep)\\s+(?:the|this)\\s+${NAME}`, 'u').test(sentence)) {
      const earlier = sentences.slice(Math.max(0, si - 2), si).reverse()
        .map((x) => [...x.matchAll(new RegExp(NAME, 'gu'))].map((m) => m[0].replace(/^(The|A|An|This)\s+/, '')).filter((n) => !GENERIC.test(n) && (!NOT_THING.test(n) || WEAPONS.test(n)) && !/^(You|Your|If|When)$/.test(n)).at(-1))
        .find(Boolean);
      // Only weapons: "it" too often points at a place or a person.
      if (earlier && WEAPONS.test(earlier) && !out.some((e) => e.kind === 'add' && e.item === earlier)) {
        out.push({ kind: 'add', item: earlier, slot: WEAPONS.test(earlier) ? 'weapons' : special ? 'specialItems' : 'backpack', optional: true });
      }
    }
    for (const m of sentence.matchAll(new RegExp(`\\b(?:take|keep)\\s+(?:both\\s+|either\\s+|also\\s+)?((?:the|this)\\s+${NAME}(?:\\s*(?:,\\s*(?:and|or)\\b|,|\\band\\b|\\bor\\b)\\s*(?:the\\s+|a\\s+|an\\s+)?${NAME})*)`, 'gu'))) {
    for (const raw of m[1].split(/\s*(?:,|\band\b|\bor\b)\s*/)) {
      let item = raw.replace(/^(the|this|a|an)\s+/, '').trim();
      if (!item || GENERIC.test(item) || NOT_THING.test(item) || /^Gold\b|Crowns?$|Gold$/.test(item)) continue;
      // The full name used earlier: "the Pendant" -> "Crystal Star Pendant".
      // (Not a capitalised sentence start: "Sufficient Oede herb remains".)
      const full = [...text.matchAll(new RegExp(NAME, 'gu'))].filter((x) => x.index! > 0 && !/[.!?]\s*$/.test(text.slice(0, x.index))).map((x) => x[0]).find((x) => x !== item && x.endsWith(` ${item}`) && !GENERIC.test(x) && !/^(The|This|These|A|An|You|Your)\s/.test(x));
      if (full) item = full;
      if (out.some((e) => e.kind === 'add' && (e.item === item || singular(e.item) === singular(item) || e.item.startsWith(`${item} `)))) continue;
      out.push({ kind: 'add', item, slot: WEAPONS.test(item) ? 'weapons' : special ? 'specialItems' : 'backpack', optional: true });
    }
    }
  }
  return out;
}

/** The first word made singular: "Torches" -> "Torch", "Potions of Laumspur" -> "Potion of Laumspur". */
function singular(name: string): string {
  return name.replace(/^(\p{L}+)/u, (w) =>
    /(ch|sh|x|ss)es$/.test(w) ? w.slice(0, -2) : /[^aeiou]ies$/.test(w) ? `${w.slice(0, -3)}y` : /[^s]s$/.test(w) ? w.slice(0, -1) : w);
}

/** ENDURANCE gained or lost in a passage ("lose a further 4 ENDURANCE points"), leaving out per-round and enemy losses. */
export function enduranceDeltaIn(text: string): number {
  let sum = 0;
  for (const clause of sentencesOf(text).flatMap((x) => x.split(/;\s*/))) {
    if (/\b(each|every|per|rounds?|enemy|enemies|opponents?|if you lose|would|could|might|will|than)\b/i.test(clause)) continue;
    const loss = LOSS.exec(clause);
    const gain = GAIN.exec(clause);
    // "reduce your current ENDURANCE points total by 4", "you are drained of 7 ENDURANCE points".
    const reduce = new RegExp(`\\breduce your (?:current )?ENDURANCE[^.;]*?\\bby (${NUM})\\b|\\bdrained of (${NUM}) ${EP}|\\b(?:costs? you|lose) (${NUM}) ENDURANCE\\b(?!\\s+points?)|\\bcosts? you (${NUM}) ${EP}`, 'i').exec(clause);
    if (reduce) sum -= toNumber(reduce[1] ?? reduce[2] ?? reduce[3] ?? reduce[4]) ?? 0;
    else if (loss) sum -= toNumber(loss[2]) ?? 0;
    else if (FULL.test(clause)) sum += FULL_ENDURANCE;
    else if (gain && !/\bto (restore|regain|recover|gain)\b/i.test(clause)) sum += toNumber(gain[1]) ?? 0;
  }
  return sum;
}

const FEE = new RegExp(`\\b(?:(?:fee|price|charge|cost|toll|fare|payment)\\s+(?:of|is|will be)|(?:a (?:room|bed|meal|passage|ride|seat)[^.]*?\\s+)costs|(?:asks?|demands?|charges?)(?:\\s+you)?(?:\\s+for)?|in return for)\\s+(${NUM})\\s+Gold Crowns?\\b|\\boffers?\\b[^.]*?\\bfor (?:a fee of )?(${NUM})\\s+Gold Crowns?\\b|\\bfor\\s+(${NUM})\\s+Gold Crowns?,?\\s+(?:I|I['’]ll|we|we['’]ll|he|she|they)\\b|\\b(${NUM})\\s+Gold Crowns?\\s+will\\s+(?:make|buy|get|see|let|grant)\\b`, 'i');

/** A price the story names for a service: "offers to row you across the lake for a fee of 2 Gold Crowns". */
export function feeIn(text: string): number | undefined {
  const m = FEE.exec(clean(text));
  return m ? toNumber(m[1] ?? m[2] ?? m[3] ?? m[4]) : undefined;
}

/** Gold someone offers you for something of yours: "As you turn to leave, she offers you 40 Gold Crowns." */
export function goldOfferIn(text: string): number | undefined {
  const m = new RegExp(`\\boffers? you\\s+(${NUM})\\s+Gold Crowns?\\b`, 'i').exec(clean(text));
  return m ? toNumber(m[1]) : undefined;
}

/** A choice that takes up an offer: "If you wish to accept her offer". */
export function acceptsOffer(choice: string): boolean {
  return /\baccept (?:[\p{L}’']+ ){0,3}offer\b/iu.test(choice);
}

/** A choice to bribe someone, which takes money: "If you decide to offer them a bribe". Not with Lune, Kika or a Medal. */
export function offersBribe(choice: string): boolean {
  const cond = clean(choice).split(/\bturn(?:ing)? to\b/i)[0];
  return /\bbrib(?:e|ing)\b/i.test(cond)
    && !/\b(not|no|don['’]t|cannot|can['’]t|insufficient|increase)\b/i.test(cond)
    && !/\b(Lune|Kika|Ren|Nobles?|Medal|Special Item)\b/.test(cond);
}

/** The choice for those who can't pay: "If you cannot, turn to 25", "If you do not have enough money". */
export function declinesFee(choice: string): boolean {
  const cond = clean(choice).split(/\bturn(?:ing)? to\b/i)[0];
  return /^\s*if you (?:cannot|can['’]t|do not have enough|don['’]t have enough|cannot afford|can['’]t afford)\b/i.test(cond)
    && !/\b(?:wish|want|choose|decide)\b/i.test(cond);
}

/** A choice that takes up that offer without naming the sum: "If you accept the offer", "pay the toll", "If you can pay for the room". */
export function acceptsFee(choice: string): boolean {
  return (/\baccept (?:[\p{L}’']+ ){0,3}offer\b|\bpay (?:the |this |that |his |her )?(?:fee|toll|price|charge|fare|bribe)\b|\bpay (?:him|her|them)\b|\b(?:pay|afford) (?:for )?(?:the|a|your) (?:room|bed|meal|passage|ride|seat|fare)\b/iu.test(choice)
    // "If you wish to sign the forms and purchase a White Pass": the thing that fee is for.
    || /\b(?:[Pp]urchase|[Bb]uy) (?:a|an|the) \p{Lu}/u.test(choice))
    && !/\bGold Crowns?\b/i.test(choice);
}

/**
 * What taking a choice costs or gives: "pay the driver 3 Gold Crowns and turn to 56", "Lose 2 ENDURANCE
 * points and turn to 140", "If you choose to eat a Meal from your Backpack instead, turn to 217".
 */
export function choiceEffects(text: string, fee?: number): ChartEffect[] {
  const t = clean(text);
  const out: ChartEffect[] = [];
  // "If you wish to give him your Magic Spear ..., or if you do not possess a Magic Spear": it goes, if you have it.
  const given = new RegExp(`\\bwish to (?:give|hand over|hand) (?:him|her|them) (?:your|the) (${NAME})`, 'u').exec(t);
  if (given && !GENERIC.test(given[1])) return [{ kind: 'remove', item: given[1].trim(), optional: false }];
  // Declining ("if you choose not to pay") costs nothing, except a Meal it still asks for: "If you do not want
  // to eat this food, you must eat a Meal or lose 3 ENDURANCE points and turn to 178".
  if (/\b(not|unable|cannot|can['’]t|refuse|decline|without)\b/i.test(t.split(/\bturn(?:ing)? to\b/i)[0])) {
    const m = MEAL.exec(t);
    return m ? [{ kind: 'meal', count: toNumber(m[1]) ?? 1, loss: toNumber(m[2]) ?? 0, hunting: true, optional: true }] : out;
  }
  // "If you accept the offer": the fee named earlier in the section.
  if (fee && acceptsFee(t)) out.push({ kind: 'gold', delta: -fee, optional: false });
  // "If you have 20 Gold Crowns and wish to purchase a ticket": the sum you need is the price.
  const pay = new RegExp(`\\b(?:pay|give|hand over|hand|spend|erase|offer|afford)\\b[^.;]*?\\b(${NUM})\\s+Gold Crowns?\\b`, 'i').exec(t)
    ?? new RegExp(`\\b(?:have|possess)\\s+(${NUM})\\s+Gold Crowns?\\s+and\\s+(?:wish|want|choose|decide)\\s+to\\s+(?:buy|purchase)\\b`, 'i').exec(t);
  // "If you give them less than three Gold Crowns", "deduct the appropriate amount": not a set price.
  if (out.length) { /* the fee */ } else if (pay && !/=|\b(less than|more than|or more|or less|appropriate|any)\b/i.test(t)) out.push({ kind: 'gold', delta: -(toNumber(pay[1]) ?? 0), optional: false });
  else if (/\b(?:pay|give|hand over|hand)\b[^.;]*\ball (?:of )?your Gold Crowns\b/i.test(t)) out.push({ kind: 'gold', delta: -MAX_GOLD, optional: false });
  // A Meal from the Backpack, capitalised: "order and eat a meal in the taproom" is bought there.
  // "If you wish to purchase the Ring, pay the merchant...": the thing bought, too.
  const bought = new RegExp(`\\b(?:buy|purchase)\\s+(?:a|an|the|this|one)\\s+(${NAME})`, 'u').exec(t);
  if (bought && out.some((e) => e.kind === 'gold') && !GENERIC.test(bought[1])) {
    const item = bought[1].trim();
    out.push({ kind: 'add', item, slot: slotOf(t, item), optional: false });
  }
  const meal = new RegExp(`\\b[Ee]at (${NUM}) Meals?\\b(?![^.;]*\\bor\\s+(?:you (?:must|will) )?lose)`).exec(t);
  if (meal) out.push({ kind: 'add', item: 'Meal', slot: 'meals', optional: false, count: -(toNumber(meal[1]) ?? 1) });
  const mealOrLose = MEAL.exec(t);
  if (mealOrLose) out.push({ kind: 'meal', count: toNumber(mealOrLose[1]) ?? 1, loss: toNumber(mealOrLose[2]) ?? 0, hunting: true, optional: true });
  else {
    const ep = enduranceDeltaIn(t.replace(/\bturn(?:ing)? to\b.*$/i, ''));
    if (ep) out.push({ kind: 'endurance', delta: ep, optional: false });
  }
  return out.filter((e) => e.kind !== 'gold' || e.delta !== 0);
}

/** "Short Swords" -> "Short Sword", "Potions of Laumspur" -> "Potion of Laumspur": the head word made singular. */
function singularName(name: string): string {
  const one = (w: string) => (/^Quarterstaves$/.test(w) ? 'Quarterstaff' : /^(Axes|Knives)$/.test(w) ? (w === 'Axes' ? 'Axe' : 'Knife') : /(ch|sh|x|ss)es$/.test(w) ? w.slice(0, -2) : /[^aeiou]ies$/.test(w) ? `${w.slice(0, -3)}y` : /[^s]s$/.test(w) ? w.slice(0, -1) : w);
  return / of /.test(name) ? name.replace(/^(\p{L}+)/u, one) : name.replace(/(\p{L}+)$/u, one);
}

const ENTRY_SLOT: [RegExp, Slot][] = [[/\(Weapons?(?: list)?\)/i, 'weapons'], [/\(Special Items?\)/i, 'specialItems'], [/\(Backpack Items?\)/i, 'backpack'], [/\(Meals?\)/i, 'meals']];
/** Lists that are for sale or priced, not there for the taking. */
const PRICED = new RegExp(`[—–-]\\s*(?:${NUM})\\s+(?:Gold Crowns?|Lune|Kika|Ren|Nobles?)\\b|\\b(?:${NUM})\\s+(?:Gold Crowns?|Lune)\\s+(?:each|per)\\b`, 'i');
/** The text around the list says you may take from it. */
const LIST_OFFER = /\b(take|keep|choose|select|choice of|offers you|rearm|mark (?:them|any)|record them|adjust(?:ments)? (?:to )?your Action Chart|you wish to keep|take your choice|of use|useful|discover|find|found|reveals?|uncovers?|contains?|sift through)\b/i;
const LIST_NOT = /\b(purchase|buy|costs?|prices?|for sale|sell|merchandise|pay the following)\b/i;

/** One entry of a list of things found: "2 Spears", "6 Gold Crowns", "Enough food for 2 Meals", "Gaoler’s Keys (Special Item)". */
export function listedEffects(entry: string, allBackpack = false): ChartEffect[] {
  const t = clean(entry).replace(/\s+\d+$/, '');
  // "28 Lune (equivalent to 7 Gold Crowns)", "200 Kika (20 Gold Crowns)", "6 Gold Crowns".
  const gold = new RegExp(`^(?:(?:a\\s+)?Leather Pouch containing\\s+)?(?:(?:${NUM})\\s+(?:Lune|Kika|Ren|Nobles?)\\s*\\((?:equivalent to\\s+)?(${NUM})\\s+Gold Crowns?\\)|(${NUM})\\s+Gold Crowns?\\b)`, 'i').exec(t);
  if (gold) return [{ kind: 'gold', delta: toNumber(gold[1] ?? gold[2]) ?? 0, optional: true }];
  if (/^(?:\d+\s+)?(?:Lune|Kika|Ren|Nobles?)\b|^\d+\s+(?:Lune|Kika|Ren|Nobles?)\b/i.test(t)) return [];
  // "Enough food for 3 Meals", "Enough food for 1–5 Meals", "Enough dried meat for 1 Meal".
  const meals = new RegExp(`^(?:Enough [\\p{L} ]+? for|Food \\(enough for) (?:up to )?(?:(?:${NUM})\\s*[–-]\\s*)?(${NUM}) Meals?\\b`, 'iu').exec(t);
  if (meals) return [{ kind: 'add', item: 'Meal', slot: 'meals', optional: true, count: toNumber(meals[1]) ?? 1 }];
  const slot = ENTRY_SLOT.find(([re]) => re.test(t))?.[1];
  // "Quiver with 4 Arrows", "Quiver containing 5 Arrows", "Quiver (containing 3 Arrows)", "1 Quiver", "3 Quivers".
  const quiver = new RegExp(`^(?:(${NUM})\\s+)?Quivers?\\b\\s*(?:\\(?(?:with|containing)\\s+(${NUM})\\s+Arrows?\\)?)?`, 'i').exec(t);
  if (quiver) {
    const q = quiver[1] ? toNumber(quiver[1]) ?? 1 : 1;
    const item = quiver[2] ? `Quiver (${toNumber(quiver[2])} Arrows)` : 'Quiver';
    return Array.from({ length: q }, (_, k) => ({ kind: 'add', item, slot: slot ?? 'specialItems', optional: true, ...(q > 1 ? { each: [k + 1, q] as [number, number] } : {}) }) as ChartEffect);
  }
  // "11 Arrows": one entry, with its count.
  const arrows = new RegExp(`^(${NUM})\\s+Arrows?\\b`, 'i').exec(t);
  if (arrows) { const a = toNumber(arrows[1]) ?? 1; return [{ kind: 'add', item: `${a} Arrow${a === 1 ? '' : 's'}`, slot: slot && slot !== 'meals' ? slot : 'backpack', optional: true }]; }
  // "30 Feet of Rope": one Rope.
  const length = /^\d+\s+(?:Feet|Foot|ft\.?|Yards?|Metres?)\s+of\s+(.+)$/i.exec(t);
  if (length) return listedEffects(length[1], allBackpack);
  // The name: before a note in brackets or after a dash.
  const m = new RegExp(`^(?:(${NUM})\\s+)?(\\p{Lu}[\\p{L}’'-]*(?:\\s+(?:of|with)\\s+[\\p{L}’'-]+|\\s+[\\p{L}’'-]+)*?)\\s*(?:[(—–:]|$|\\s+(?:Adds|Restores|Increases|containing)\\b)`, 'u').exec(t);
  if (!m) return [];
  const n = m[1] ? toNumber(m[1]) ?? 1 : 1;
  let item = m[2].trim();
  if (/^Backpacks?$/.test(item)) return [{ kind: 'add', item: 'Backpack', slot: 'backpack', optional: true }];
  if (GENERIC.test(item)) return [];
  // "2 Spears": one button each.
  if (n > 1) item = singularName(item);
  const s: Slot = slot && slot !== 'meals' ? slot : WEAPONS.test(item) ? 'weapons' : allBackpack ? 'backpack' : 'backpack';
  return Array.from({ length: n }, (_, k) => ({ kind: 'add', item, slot: s, optional: true, ...(n > 1 ? { each: [k + 1, n] as [number, number] } : {}) }) as ChartEffect);
}

const SHOP_ENTRY = new RegExp(`^(.+?)(?:\\s*[—–:-]\\s*|\\s+)(${NUM})\\s+Gold Crowns?\\b\\s*(each|per\\b[^,;]*)?`, 'i');
/** "will also buy any Weapons that you may already have for 1 Gold Crown less than the price shown". */
const BUYS_BACK = new RegExp(`\\bwill (?:also )?buy (?:any|your) (Weapons?|items?)\\b[^.]*?\\bfor (${NUM}) Gold Crowns? less than\\b`, 'i');
const SHOP = /\b(purchase|buy|for sale|price tags?|priced|sells?|merchandise|costs?)\b/i;

/**
 * A shop's price list ("Sword—4 Gold Crowns ... You may enter and purchase any of the above items"):
 * a Buy button per entry priced in Gold Crowns. Things the reader can't keep (a Backpack, a room) are left out.
 */
export function shopEffects(entries: string[], context: string): ChartEffect[] {
  if (!SHOP.test(context) || /\b(sell|trade in|exchange)\b[^.]*\byour\b/i.test(context) && !/\b(buy|purchase)\b/i.test(context)) return [];
  return entries.flatMap((entry) => {
    const m = SHOP_ENTRY.exec(clean(entry));
    if (!m) return [];
    const price = toNumber(m[2]);
    if (!price) return [];
    // "Swords—5 Gold Crowns each": one Sword.
    // "Broadswords—7 Gold Crowns" on a weaponsmith's slate is the price of one, too.
    const raw = m[1].trim();
    const name = m[3] || (raw !== singularName(raw) && WEAPONS.test(singularName(raw))) ? singularName(raw) : raw;
    if (/^Meals?\b/i.test(name) || /\b(?:Foods?|Provisions|Rations?)$/i.test(name) || /\bper Meal\b/i.test(m[3] ?? '')) return [{ kind: 'add', item: 'Meal', slot: 'meals', optional: true, count: 1, price } as ChartEffect];
    return listedEffects(name).filter((e) => e.kind === 'add').slice(0, 1).map((e) => { const { each: _each, ...rest } = e as Extract<ChartEffect, { kind: 'add' }>; return { ...rest, price } as ChartEffect; });
  });
}

/** What a shop buys back from you: "for 1 Gold Crown less than the price shown". */
export function sellEffects(buys: ChartEffect[], context: string): ChartEffect[] {
  const m = BUYS_BACK.exec(context);
  if (!m) return [];
  const less = toNumber(m[2]) ?? 0;
  const weaponsOnly = /^Weapons?$/i.test(m[1]);
  return buys.flatMap((e) => (e.kind === 'add' && e.price && e.price > less && (!weaponsOnly || e.slot === 'weapons')
    ? [{ kind: 'sell', item: e.item, price: e.price - less, optional: true } as ChartEffect] : []));
}

/** Lists of things found ("A quick search of their bodies reveals the following items:"), each entry a Take button. */
export function listOffers(section: Element): { list: Element; effects: ChartEffect[] }[] {
  return Array.from(section.querySelectorAll('ul, ol, div.signpost')).flatMap((list) => {
    // A signpost's lines are split by <br>: "Broadswords—7 Gold Crowns<br/>Daggers—2 Gold Crowns".
    const entries = list.tagName === 'DIV'
      ? (list.innerHTML.split(/<br\s*\/?>/i).map((h) => { const d = list.ownerDocument.createElement('div'); d.innerHTML = h; return clean(d.textContent ?? ''); }).filter(Boolean))
      : Array.from(list.querySelectorAll('li')).map((li) => clean(li.textContent ?? ''));
    if (!entries.length) return [];
    const near = (el: Element | null) => (el && el.tagName === 'P' ? clean(el.textContent ?? '') : '');
    const before = near(list.previousElementSibling);
    const after = near(list.nextElementSibling);
    if (entries.some((e) => PRICED.test(e))) {
      const buys = shopEffects(entries, `${before} ${after}`);
      const effects = [...buys, ...sellEffects(buys, `${before} ${after}`)];
      return effects.length ? [{ list, effects }] : [];
    }
    if (list.tagName === 'DIV') return [];
    if (!/:\s*\d*\s*$/.test(before) && !LIST_OFFER.test(after)) return [];
    if (LIST_NOT.test(before) || LIST_NOT.test(after) || !LIST_OFFER.test(`${before} ${after}`)) return [];
    const allBackpack = /\ball of which are Backpack Items\b|\bthey are all Backpack Items\b/i.test(before);
    const effects = entries.flatMap((e) => listedEffects(e, allBackpack));
    return effects.length ? [{ list, effects }] : [];
  });
}
