// Choices that depend on a discipline ("If you have the Kai Discipline of Tracking, turn to 67"),
// an item ("If you possess a Rope, turn to 305") or gold ("pay the innkeeper 2 Gold Crowns and turn to 56").
import type { Character } from './character';
import { RULES } from './rules';

export interface ChoiceCheck {
  /** Whether the character can take this choice. */
  met: boolean;
  /** What to show, e.g. "You have Tracking" or "Requires Tracking, which you don't have". */
  label: string;
  /** The one to take, e.g. the choice a picked number leads to. */
  chosen?: boolean;
  /** Shown before the label in place of the usual mark, e.g. 📝 for a footnote. */
  icon?: string;
}

/** Every discipline name in every series, longest first so "Grand Huntmastery" wins over "Huntmastery". */
const ALL = [...new Set(Object.values(RULES).flatMap((r) => r.disciplines))].sort((a, b) => b.length - a.length);
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export interface DisciplineCondition { kind?: undefined; names: string[]; all: boolean; negated: boolean }
export interface ItemCondition { kind: 'item'; names: string[]; all: boolean; negated: boolean; /** "If you have ever been given...": had at any point counts. */ ever?: boolean }
/** Gold Crowns needed: at least `min`, or at most `max`. */
export interface GoldCondition { kind: 'gold'; min?: number; max?: number }
export type ChoiceCondition = DisciplineCondition | ItemCondition | GoldCondition;

const WORD_NUMBERS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50 };
const toNumber = (s: string) => (/^\d+$/.test(s) ? Number(s) : WORD_NUMBERS[s.toLowerCase()]);
const NEGATION = /\b(unless|not|no|neither|nor|without|lack)\b|n['’]t\b/i;

/** "pay him 10 Gold Crowns", "If you have no Gold Crowns", "2 Gold Crowns or less". */
function goldCondition(cond: string, earlierMin?: number): GoldCondition | undefined {
  // A gambling table's way out: "If you have lost all your Gold Crowns", "If you have winnings to collect, or if
  // you wish to withdraw with what money you have left".
  if (/\bif you have lost all (?:of )?your Gold Crowns\b/i.test(cond)) return { kind: 'gold', max: 0 };
  if (/\bif you have winnings to collect\b|\bwithdraw with (?:what|the) money you have left\b/i.test(cond)) return { kind: 'gold', min: 1 };
  // "If you do not, or if you do not have sufficient Gold Crowns" is also open to those who simply decline.
  if (/\bor if\b|\bless than\b/i.test(cond)) return undefined;
  if (/\bif you have no (?:Gold Crowns|money)\b/i.test(cond)) return { kind: 'gold', max: 0 };
  const m = /\b(\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty)\s+Gold Crowns?\b(.*)/i.exec(cond);
  if (m) {
    const n = toNumber(m[1]);
    if (!n && n !== 0) return undefined;
    if (/^\W*(\([^)]*\)\s*)?or less\b/i.test(m[2])) return { kind: 'gold', max: n };
    // Only when the choice asks you to have or hand over the gold, not e.g. "if you found 5 Gold Crowns".
    if (!/\b(possess|have|has|pay|give|hand|offer|spend|buy|purchase|afford)\b/i.test(cond)) return undefined;
    if (NEGATION.test(cond.slice(0, m.index))) return undefined;
    return { kind: 'gold', min: n };
  }
  if (earlierMin && /\b(sufficient|enough)\b[^,]*\bGold Crowns\b/i.test(cond)) {
    return NEGATION.test(cond) ? { kind: 'gold', max: earlierMin - 1 } : { kind: 'gold', min: earlierMin };
  }
  return undefined;
}

const WORD = `\\p{Lu}[\\p{L}\\p{N}’'-]*`;
const NAME = `${WORD}(?:\\s+(?:of|the|de|from)\\s+${WORD}|\\s+${WORD})*`;
const ITEM = new RegExp(`\\b(?:possess|have|has|carrying|carry|own)\\s+(?:(no|neither|either|not|any)\\s+)?(?:(?:a|an|the|some|any|one|your)\\s+)?(${NAME}(?:\\s*(?:,\\s*(?:or|and|nor)\\b|,|\\bor\\b|\\band\\b|\\bnor\\b)\\s*(?:(?:a|an|the|some|any)\\s+)?${NAME})*)`, 'u');
/** Capitalised words that aren't items. */
const NOT_ITEM = /\b(Gold|Crowns?|Lune|Ren|Kika|Nobles?|Special Items?|Backpack Items?|Weapons?|Kai|Magnakai|Discipline|Disciplines|Lone Wolf|Grand|Master|Lore-circle|Weaponmastery|Weaponskill)\b/;

/**
 * "If you have a ticket for the journey to Port Bax", "If you do not have a pass": one thing, written in lower
 * case. Only when it is the whole condition, and not a kind of thing ("a sword" may be a Broadsword).
 */
const LOWER_ITEM = /^\s*if you (do not |don['’]t )?(?:have|possess) (?:a|an) ([a-z]+)\s*(?:,|\bfor\b|$)/i;
const NOT_LOWER_ITEM = /^(weapon|sword|skill|discipline|chance|choice|horse)$/;
/** "If you have collected the necessary documents on your quest". */
const COLLECTED = /^\s*if you (do not |don['’]t )?have (?:collected|obtained|got|found|acquired) the (?:necessary |required )?([a-z]+)\b/i;
function lowercaseItem(cond: string): ItemCondition | undefined {
  const c = COLLECTED.exec(cond);
  if (c && c[2] === c[2].toLowerCase()) return { kind: 'item', names: [c[2][0].toUpperCase() + c[2].slice(1)], all: false, negated: !!c[1] };
  const m = LOWER_ITEM.exec(cond);
  if (!m || m[2] !== m[2].toLowerCase() || NOT_LOWER_ITEM.test(m[2])) return undefined;
  return { kind: 'item', names: [m[2][0].toUpperCase() + m[2].slice(1)], all: false, negated: !!m[1] };
}

/**
 * A thing the choice has you show, hand over or use, which you must have: "If you want to show him the Seal of
 * Hammerdal (if you still have it)", "If you wish to use your Crystal Explosive".
 */
const USED = new RegExp(`\\b(?:wish|want|choose|decide|prefer)\\s+to\\s+(?:show|reveal|offer|give|hand(?:\\s+over)?|use|present)\\s+(?:(?:him|her|them|it|the\\s+[a-z]+)\\s+)?(?:the|your)\\s+(${NAME})`, 'u');
function usedItem(cond: string): ItemCondition | undefined {
  const m = USED.exec(cond);
  if (!m || NEGATION.test(cond.slice(0, m.index)) || NOT_ITEM.test(m[1]) || /\bSpell\b/.test(m[1])) return undefined;
  // "offer the Knight Bachelor a bribe": who you give it to, not the thing.
  if (/^\s+(?:a|an|the|some)\b/.test(cond.slice(m.index + m[0].length))) return undefined;
  return { kind: 'item', names: [m[1]], all: false, negated: false };
}

/** "the Seal of Hammerdal if you possess it", "the Seal of Hammerdal (if you still have it)". */
const IF_YOU_HAVE_IT = new RegExp(`\\b(?:the|your)\\s+(${NAME})\\s*\\(?\\s*if you (?:still )?(?:possess|have|carry) (?:it|one|them)\\b`, 'u');

/** "If you possess a Rope or a Grappling Hook", "If you have no Arrows". */
function itemCondition(cond: string): ItemCondition | undefined {
  // "If you have applied Baknar oil to your skin", "Unless you have rubbed Baknar oil into your skin".
  const applied = /\b(?:have|had)\s+(not\s+)?(?:applied|rubbed|smeared|coated yourself with)\s+(?:some\s+)?(\p{Lu}[\p{L}’'-]*\s+(?:oil|grease|salve|balm|ointment|paste))\b/u.exec(cond);
  if (applied) return { kind: 'item', names: [applied[2]], all: false, negated: !!applied[1] || /\bunless\b/i.test(cond) };
  if (!/\b(if|unless)\b/i.test(cond) || /\bor if\b|\brank\b/i.test(cond)) return undefined;
  const m = ITEM.exec(cond);
  if (!m) return lowercaseItem(cond) ?? usedItem(cond);
  const names = m[2].split(/\s*(?:,|\bor\b|\band\b|\bnor\b)\s*/).map((n) => n.replace(/^(a|an|the|some|any)\s+/i, '').trim()).filter(Boolean);
  if (!names.length || names.some((n) => NOT_ITEM.test(n))) return undefined;
  // A name followed by "and" plus another condition ("a Bow and wish to use it") is fine: the split only keeps names.
  const negated = (!!m[1] && m[1] !== 'either' && m[1] !== 'any') || NEGATION.test(cond.slice(0, m.index));
  // "a Torch and Tinderbox" needs both; "a Firesphere, or a Torch and Tinderbox" is too tangled to judge.
  const and = names.length > 1 && /\band\b/i.test(m[2]);
  const or = /\b(or|nor)\b/i.test(m[2]);
  if (and && or) return undefined;
  return { kind: 'item', names, all: and && !negated, negated };
}

/**
 * The disciplines a choice's condition names, and whether it asks for them or for their absence.
 * `earlier` are disciplines named by the section's previous choices, for "this Discipline" / "neither of these".
 */
export function choiceCondition(text: string, earlier: { last: string[]; seen: string[]; goldMin?: number } = { last: [], seen: [] }): ChoiceCondition | undefined {
  const t = text.replace(/\s+/g, ' ');
  // The condition is what comes before "turn to".
  const cond = t.split(/\bturn(?:ing)? to\b/i)[0];
  // "If you have ever been given a Crystal Star Pendant": had at any time, even if it's gone now.
  const ever = new RegExp(`\\b[Ii]f you have ever (?:been given|had|possessed|owned|carried) (?:a|an|the) (${NAME})`, 'u').exec(cond);
  if (ever) return { kind: 'item', names: [ever[1]], all: false, negated: false, ever: true };
  // "...you will have to risk showing him the Seal of Hammerdal if you possess it": only with it, whatever comes first.
  const named = IF_YOU_HAVE_IT.exec(cond);
  if (named && !NOT_ITEM.test(named[1])) return { kind: 'item', names: [named[1]], all: false, negated: false };
  // "If you possess a Magic Spear but do not wish to give it to Rhygar": only with it, though declining.
  const but = /^(.*?)\bbut\b(.*)$/i.exec(cond);
  if (but && /\b(choose|chose|wish|want) not to\b|\bdo not (wish|want)\b|\bdon['’]t (wish|want)\b/i.test(but[2])) {
    const have = itemCondition(but[1]);
    if (have && !have.negated) return have;
  }
  // "...or choose not to use them" is open to everyone.
  if (/\b(choose|chose|wish|want) not to\b|\bdo not wish\b|\bdon['’]t wish\b|\bnot wish\b|\brefuse\b/i.test(cond)) return undefined;
  const gold = goldCondition(cond, earlier.goldMin);
  if (gold) return gold;
  if (!/\b(if|unless)\b/i.test(cond)) return undefined;
  let rest = cond;
  const names: string[] = [];
  for (const d of ALL) {
    // Case-sensitive: "Healing" the discipline, not "this healing herb".
    const re = new RegExp(`\\b${escape(d)}\\b`);
    if (re.test(rest)) {
      names.push(d);
      rest = rest.replace(re, ' ');
    }
  }
  if (!names.length) {
    if (/\b(neither|either|any|both|all) of these\b|\bthese\b[^,]*\bDisciplines?\b/i.test(cond)) names.push(...earlier.seen);
    else if (/\bthis\b[^,]*\bDiscipline\b/i.test(cond)) names.push(...earlier.last);
    if (!names.length) return itemCondition(cond);
    const negated = /\b(unless|not|neither|nor|without|lack)\b|n['’]t\b/i.test(cond);
    return { names, all: false, negated };
  }
  const negated = /\b(unless|not|neither|nor|without|lack)\b|n['’]t\b/i.test(cond);
  const all = !negated && names.length > 1 && /\band\b/i.test(cond) && !/\bor\b/i.test(cond);
  // Keep the order in which the text names them.
  names.sort((a, b) => cond.toLowerCase().indexOf(a.toLowerCase()) - cond.toLowerCase().indexOf(b.toLowerCase()));
  return { names, all, negated };
}

/** Conditions for a section's choices, in order, resolving "this Discipline" from earlier choices. */
export function sectionConditions(choiceTexts: string[]): (ChoiceCondition | undefined)[] {
  const earlier = { last: [] as string[], seen: [] as string[], goldMin: undefined as number | undefined };
  let lastItems: string[] = [];
  return choiceTexts.map((t) => {
    let c = choiceCondition(t, earlier);
    // "If you have not applied this oil to your skin": the Baknar oil of the choice before.
    const thisOne = /\b(?:have|had)\s+(not\s+)?(?:applied|rubbed|smeared|coated yourself with|used)\s+(?:this|that|the)\s+([\p{Ll}]+)\b/u.exec(t.split(/\bturn(?:ing)? to\b/i)[0]);
    const named = thisOne && lastItems.find((n) => n.toLowerCase().endsWith(` ${thisOne[2]}`));
    if (!c && thisOne && named) c = { kind: 'item', names: [named], all: false, negated: !!thisOne[1] || /\bunless\b/i.test(t) };
    if (c?.kind === 'item') lastItems = c.names;
    if (c?.kind === 'gold') {
      if (c.min) earlier.goldMin = c.min;
    } else if (c && !c.kind && !c.negated) {
      earlier.last = c.names;
      earlier.seen = [...new Set([...earlier.seen, ...c.names])];
    }
    return c;
  });
}

/** Whether the character meets a choice's discipline condition; undefined if the choice has none. */
/** `everHeld`: items on the Action Chart at any earlier point, for "if you have ever been given...". */
export function checkChoice(c: ChoiceCondition | undefined, character: Character | undefined, everHeld: string[] = []): ChoiceCheck | undefined {
  if (!character || !c) return undefined;
  if (c.kind === 'gold') return checkGold(c, character.gold);
  if (c.kind === 'item' && c.ever) {
    const now = c.names.filter((n) => hasItem([...character.weapons, ...character.backpack, ...character.specialItems], n));
    if (now.length) return { met: true, label: `You have ${now.join(' and ')}` };
    const before = c.names.filter((n) => hasItem(everHeld, n));
    return before.length
      ? { met: true, label: `You were given ${before.join(' and ')} earlier` }
      : { met: false, label: `Requires ${c.names.join(' or ')}, which has never been on your Action Chart` };
  }
  if (c.kind === 'item') return checkItem(c, character);
  const owned = new Set([...character.disciplines, ...character.previousDisciplines]);
  const has = (d: string) => owned.has(d);
  const list = (names: string[], join: string) => names.join(join);
  if (c.negated) {
    const owned = c.names.filter(has);
    return owned.length
      ? { met: false, label: `Only without ${list(c.names, ' or ')}, and you have ${list(owned, ' and ')}` }
      : { met: true, label: `You don't have ${list(c.names, c.names.length > 1 ? ' or ' : '')}` };
  }
  const ownedNames = c.names.filter(has);
  const met = c.all ? ownedNames.length === c.names.length : ownedNames.length > 0;
  return met
    ? { met, label: `You have ${list(ownedNames, ' and ')}` }
    : { met, label: `Requires ${list(c.names, c.all ? ' and ' : ' or ')}, which you don't have` };
}

const crowns = (n: number) => `${n} Gold Crown${n === 1 ? '' : 's'}`;

function checkGold(c: GoldCondition, gold: number): ChoiceCheck {
  if (c.max !== undefined) {
    const what = c.max === 0 ? 'no Gold Crowns' : `${crowns(c.max)} or less`;
    return gold <= c.max ? { met: true, label: `You have ${crowns(gold)}` } : { met: false, label: `Only with ${what}, and you have ${crowns(gold)}` };
  }
  const min = c.min ?? 0;
  return gold >= min
    ? { met: true, label: `You have ${crowns(gold)}` }
    : { met: false, label: min === 1 ? 'Requires at least one Gold Crown' : `Requires at least ${crowns(min)}, and you have ${gold}` };
}

/** Item names compared loosely: case, apostrophes, a plural "s" and a leading article don't matter. */
export const itemWords = (s: string) =>
  s.toLowerCase().replace(/[’']/g, '').replace(/\(.*?\)/g, ' ').replace(/^\s*(\d+\s*x?|a|an|the|some)\s+/, '').split(/[^a-z0-9-]+/).filter(Boolean).map((w) => w.replace(/(?<=[a-z]{3})e?s$/, ''));

/** Whether an Action Chart entry is this item: "Rope" matches "Rope", "Arrows" matches "Quiver (6 Arrows)". */
export function hasItem(inventory: string[], name: string): boolean {
  const want = itemWords(name);
  if (!want.length) return false;
  return inventory.some((entry) => {
    const words = [...itemWords(entry), ...itemWords(/\((.*?)\)/.exec(entry)?.[1] ?? '')];
    return want.every((w) => words.includes(w));
  });
}

function checkItem(c: ItemCondition, character: Character): ChoiceCheck | undefined {
  // Notes count too: "Applied Baknar oil (this adventure)".
  const notes = (character.notes ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
  const inventory = [...character.weapons, ...character.backpack, ...character.specialItems, ...notes, ...(character.meals > 0 ? ['Meal'] : [])];
  // Nothing on the Action Chart: the reader isn't keeping track of items, so don't judge.
  if (!inventory.length) return undefined;
  const owned = c.names.filter((n) => hasItem(inventory, n));
  const list = c.names.join(c.all ? ' and ' : ' or ');
  if (c.all) {
    return owned.length === c.names.length
      ? { met: true, label: `You have ${list}` }
      : { met: false, label: `Requires ${list}, and ${c.names.filter((n) => !owned.includes(n)).join(' and ')} isn't on your Action Chart` };
  }
  if (c.negated) {
    return owned.length
      ? { met: false, label: `Only without ${list}, and you have ${owned.join(' and ')}` }
      : { met: true, label: `You don't have ${list}` };
  }
  return owned.length
    ? { met: true, label: `You have ${owned.join(' and ')}` }
    : { met: false, label: `Requires ${list}, which isn't on your Action Chart` };
}
