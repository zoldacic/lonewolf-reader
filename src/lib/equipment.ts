// Starting equipment from a book's own "Equipment" section (Books 2 onwards):
//   "To find out how much gold is in the pouch, pick a number from the Random Number Table. Add 10..."
//   "...you are given a Map of the Southlands, a Badge of Rank..."
//   "You can take five items from the list below" + <li>Sword (Weapons)</li> <li>4 Meals (Meals)</li> ...
import type { Character } from './character';
import type { Gamebook } from './gamebook';
import { MAX_GOLD, type Slot } from './chartnotes';

export interface EquipmentOption {
  /** As the book lists it, e.g. "Chainmail Waistcoat". */
  name: string;
  slot: Slot;
  /** "4 Meals" -> 4, "2 Potions of Laumspur" -> 2. */
  count: number;
  /** Extra ENDURANCE it gives, e.g. Chainmail Waistcoat +4. */
  endurance: number;
  /** The book's note, e.g. "This adds 4 ENDURANCE points to your total." */
  note?: string;
}

export interface BookEquipment {
  /** Gold Crowns are a random number plus this. */
  goldBase?: number;
  /** Items everyone gets, e.g. the map. */
  given: EquipmentOption[];
  /** How many of the options may be taken. */
  choose: number;
  options: EquipmentOption[];
}

const NUMBERS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twenty: 20 };
const toNumber = (s: string) => (/^\d+$/.test(s) ? Number(s) : NUMBERS[s.toLowerCase()] ?? 0);
const clean = (s: string | null | undefined) => (s ?? '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim();

const SLOTS: [RegExp, Slot][] = [[/^Weapons?$/i, 'weapons'], [/^Backpack Items?$/i, 'backpack'], [/^Special Items?$/i, 'specialItems'], [/^Meals?$/i, 'meals']];

/** "Two Meals (Meals)", "2 Potions of Laumspur (Backpack Items). This restores..." */
export function parseOption(text: string): EquipmentOption | undefined {
  const m = /^(?:(\d+|one|two|three|four|five|six)\s+)?(.+?)\s*\(([^)]+)\)\s*\.?\s*(.*)$/i.exec(clean(text));
  if (!m) return undefined;
  const slot = SLOTS.find(([re]) => re.test(m[3].trim()))?.[1];
  if (!slot) return undefined;
  const count = m[1] ? toNumber(m[1]) : 1;
  // "Potions of Laumspur" -> "Potion of Laumspur" when there are several.
  let name = m[2].trim();
  if (count > 1 && slot !== 'meals') name = name.replace(/^(\w+?)s\b/, '$1');
  const note = m[4].trim() || undefined;
  const endurance = note && /\badds?\s+(\d+)\s+ENDURANCE/i.test(note) && !/\bwhen\b|\bswallowed\b|\brestore/i.test(note)
    ? Number(/(\d+)\s+ENDURANCE/i.exec(note)![1]) : 0;
  return { name, slot, count, endurance, note };
}

const HEADING = /^H[1-6]$/;

/** The book's Equipment section, up to its next heading ("How to Carry Equipment"). */
function equipmentNodes(gb: Gamebook): Element[] {
  const pageId = gb.anchors.get('equipmnt');
  const page = pageId ? gb.sections.get(pageId) : undefined;
  if (!page) return [];
  const start = page.querySelector('#equipmnt');
  const heading = start && (HEADING.test(start.tagName) ? start : start.closest('h1,h2,h3,h4,h5,h6'));
  const nodes: Element[] = [];
  // When the section is a page of its own, its heading was dropped: start from the top.
  let n: Element | null = heading && page.contains(heading) ? heading.nextElementSibling : page.firstElementChild;
  for (; n && !HEADING.test(n.tagName); n = n.nextElementSibling) nodes.push(n);
  return nodes;
}

export function bookEquipment(gb: Gamebook): BookEquipment | undefined {
  const nodes = equipmentNodes(gb);
  if (!nodes.length) return undefined;
  const text = clean(nodes.filter((n) => n.tagName === 'P').map((n) => n.textContent).join(' '));
  const gold = /\badd (\d+|ten|twenty) to (?:the )?number you have picked/i.exec(text);
  const choose = /\b(?:take|choose|select)\s+(?:any\s+|up to\s+)?(one|two|three|four|five|six|\d+)\b[^.]{0,40}\b(following|list|items)\b/i.exec(text);
  const options = nodes
    .filter((n) => /^(UL|OL)$/.test(n.tagName))
    .flatMap((ul) => Array.from(ul.querySelectorAll('li')))
    .map((li) => parseOption(li.textContent ?? ''))
    .filter((o): o is EquipmentOption => !!o);
  // What you're given before choosing: "a Map of the Southlands, a Badge of Rank", "a map of their land".
  const intro = clean(nodes.find((n) => n.tagName === 'P')?.textContent);
  const given: EquipmentOption[] = [];
  // "a map of the Republic of Anari and its surrounding lands" -> "Map of the Republic of Anari".
  const map = /\b(?:a|the)\s+[Mm]ap of\s+(?:the lands and territories of\s+)?((?:the\s+)?[A-Z][\w’'-]*(?:\s+(?:of\s+(?:the\s+)?)?[A-Z][\w’'-]*)*)?/.exec(intro);
  if (map) given.push({ name: map[1] ? `Map of ${map[1]}` : 'Map', slot: 'specialItems', count: 1, endurance: 0 });
  for (const m of intro.matchAll(/\b(?:a|an)\s+([A-Z][\w’'-]*(?:\s+(?:of|the)\s+[A-Z][\w’'-]*|\s+[A-Z][\w’'-]*)*)/g)) {
    if (!/^Map\b/.test(m[1])) given.push({ name: m[1], slot: 'specialItems', count: 1, endurance: 0 });
  }
  if (!options.length && gold === null) return undefined;
  return { goldBase: gold ? toNumber(gold[1]) : undefined, given, choose: choose ? toNumber(choose[1]) : 0, options };
}

/** Add an item unless it's already there ("adding to these any you may already possess"). */
function add(list: string[], name: string, times: number): string[] {
  const out = [...list];
  for (let i = 0; i < times; i++) out.push(name);
  return out;
}

const quiverName = (o: EquipmentOption) => (/^Quiver$/i.test(o.name) && /six Arrows/i.test(o.note ?? '') ? 'Quiver (6 Arrows)' : o.name);

/**
 * The character with the book's equipment: the given items, the options picked, and the gold
 * (random number + base, added to what a continuing character already has, at most 50).
 */
export function withEquipment(c: Character, eq: BookEquipment, picked: number[], goldRoll: number): Character {
  let out: Character = { ...c, weapons: [...c.weapons], backpack: [...c.backpack], specialItems: [...c.specialItems] };
  for (const o of [...eq.given, ...picked.map((i) => eq.options[i]).filter(Boolean)]) {
    if (o.slot === 'meals') { out.meals += o.count; continue; }
    if (o.slot === 'specialItems' && out.specialItems.includes(o.name)) continue;
    out = { ...out, [o.slot]: add(out[o.slot], quiverName(o), o.count) };
    if (o.endurance) out = { ...out, endurance: out.endurance + o.endurance, maxEndurance: out.maxEndurance + o.endurance };
  }
  if (eq.goldBase !== undefined) out.gold = Math.min(MAX_GOLD, out.gold + goldRoll + eq.goldBase);
  return out;
}
