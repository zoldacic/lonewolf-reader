// Sections that ask you to "Pick a number from the Random Number Table" and then choose by it:
// "If the number you have picked is 0–4, turn to 23. If it is 5–9, turn to 165." With the
// adjustments the text makes ("If you have the Kai Discipline of Tracking, add 2 to the number").
import type { Character } from './character';
import { checkChoice, choiceCondition } from './choices';
import { enduranceDeltaIn } from './chartnotes';

/** Which totals a choice is for. */
export interface NumberRange {
  test: (n: number) => boolean;
  /** As the text puts it, e.g. "0–4", "7 or higher", "even". */
  label: string;
}

export interface Modifier {
  delta: number;
  /** The sentence that asks for it. */
  text: string;
  /** Whether it applies to this character; undefined if that can't be told. */
  applies?: boolean;
}

export interface RandomPick {
  /** The paragraph that asks for the number: the roll goes under it. */
  paragraph: Element;
  /** "(0 = 10)": a 0 counts as ten. */
  zeroIsTen: boolean;
  modifiers: Omit<Modifier, 'applies'>[];
  /** Per choice paragraph, in order: its range, if it chooses by the number. */
  ranges: (NumberRange | undefined)[];
  /** What happens for which number, told in the text rather than by choices. */
  outcomes: Outcome[];
  /** The number is a sum of gold: "to determine how much gold you have lost", "add 5 to it. This equals the number of Gold Crowns that you win". */
  gold?: GoldAmount;
}

export interface GoldAmount {
  /** −1: lost or given away; +1: won or found. */
  sign: 1 | -1;
  /** "add 5 to it". */
  add: number;
}

const GOLD_LOST = /\bhow much gold you have lost\b|\bequal to the number of Gold Crowns (?:that )?you (?:give|lose|pay|hand)\b/i;
const GOLD_WON = /\b(?:equals|is equal to) the number of Gold Crowns (?:that )?(?:you (?:win|find|receive)|inside|in (?:the|his|her))\b/i;
const ADD_TO_IT = /\badd (\d+) to it\b/i;

/** The sum of gold a pick decides, if that's what it decides. */
export function goldAmount(text: string): GoldAmount | undefined {
  const sign = GOLD_LOST.test(text) ? -1 : GOLD_WON.test(text) ? 1 : 0;
  if (!sign) return undefined;
  return { sign, add: Number(ADD_TO_IT.exec(text)?.[1] ?? 0) };
}

/** The Gold Crowns a roll gives (+) or takes (−), before what you have or can carry limits it. */
export function goldFor(pick: RandomPick, roll: number): number {
  if (!pick.gold) return 0;
  const n = (roll === 0 && pick.zeroIsTen ? 10 : roll) + pick.gold.add;
  return pick.gold.sign * n;
}

/** "If the number is 6–9, then you have been hit in the back and lose a further 4 ENDURANCE points." */
export interface Outcome {
  paragraph: Element;
  text: string;
  range: NumberRange;
  /** ENDURANCE gained or lost when it happens. */
  endurance: number;
}

const OUTCOME = /^\s*if (?:the number|your total|the total|your score|it is|you have (?:picked|chosen)|the result)\b/i;
/** The condition of an outcome sentence: up to the first comma outside brackets. */
const conditionPart = (s: string) => s.replace(/\([^)]*\)/g, (m) => m.replace(/,/g, '\u0000')).split(',')[0].replace(/\u0000/g, ',');

function outcomesIn(paragraphs: Element[]): Outcome[] {
  const out: Outcome[] = [];
  for (const p of paragraphs) {
    const sentences = sentencesOf(p.textContent ?? '');
    // Not "If it is 10 or lower, deduct 1": that adjusts the number.
    const adjusts = (x: string) => ADJUST.test(x) || ADJUST_SHORT.test(x.replace(/[.,)]+$/, '')) || /\b(reduce|increase) your (?:current )?(score|total)\b/i.test(x);
    const marks = sentences.map((x) => (OUTCOME.test(x) && !adjusts(x) ? numberRange(conditionPart(x)) : undefined));
    const count = marks.filter(Boolean).length;
    // "If the number picked is 7–9, your Backpack is intact... Lose 3 ENDURANCE points and run": one outcome, the whole paragraph.
    if (count === 1 && marks[0]) {
      const text = sentences.join(' ');
      out.push({ paragraph: p, text, range: marks[0], endurance: enduranceDeltaIn(text) });
      continue;
    }
    sentences.forEach((x, i) => {
      const range = marks[i];
      if (range) out.push({ paragraph: p, text: x, range, endurance: enduranceDeltaIn(x) });
    });
  }
  return out;
}

const DASH = '\\s*(?:[–—]|-(?=\\s*[−-]?\\d))\\s*\\+?';
const int = (s: string) => Number(s.replace('−', '-'));

/** "If the number you have picked is 0–4", "If your total score is now 7 or higher". */
export function numberRange(choice: string): NumberRange | undefined {
  const cond = choice.replace(/\s+/g, ' ').split(/\bturn(?:ing)? to\b/i)[0];
  const m = /^\s*if (?:the number(?: that)?(?: you have (?:picked|chosen))?|your (?:total )?score|your total(?: score)?|the total|you have (?:picked|chosen)(?: a number)?(?: that)?(?: is)?|it)\b(?: is)?(?: now)?(.*)$/i.exec(cond);
  if (!m || /ENDURANCE|COMBAT SKILL|Gold/i.test(cond)) return undefined;
  const rest = m[1];
  if (/\beven\b/i.test(rest)) return { test: (n) => n % 2 === 0, label: 'even' };
  if (/\bodd\b/i.test(rest)) return { test: (n) => Math.abs(n % 2) === 1, label: 'odd' };
  let r = new RegExp(`([−-]?\\d+)${DASH}([−-]?\\d+)`).exec(rest);
  if (r) {
    const [a, b] = [int(r[1]), int(r[2])];
    return { test: (n) => n >= a && n <= b, label: `${r[1]}–${r[2]}` };
  }
  if ((r = /([−-]?\d+) or (lower|less|below|under|fewer)\b/i.exec(rest))) {
    const a = int(r[1]);
    return { test: (n) => n <= a, label: `${r[1]} or ${r[2]}` };
  }
  if ((r = /([−-]?\d+) or (higher|more|above|over|greater)\b/i.exec(rest))) {
    const a = int(r[1]);
    return { test: (n) => n >= a, label: `${r[1]} or ${r[2]}` };
  }
  if ((r = /\b(?:below|under|(?:less|lower|fewer) than) ([−-]?\d+)/i.exec(rest))) {
    const a = int(r[1]);
    return { test: (n) => n < a, label: `below ${r[1]}` };
  }
  if ((r = /\b(?:above|over|(?:more|higher|greater) than) ([−-]?\d+)/i.exec(rest))) {
    const a = int(r[1]);
    return { test: (n) => n > a, label: `above ${r[1]}` };
  }
  const nums = rest.match(/[−-]?\d+/g);
  if (nums && /^[\s\d,−-]*(?:,?\s*or\s*[−-]?\d+)?\s*,?\s*$/.test(rest)) {
    const set = nums.map(int);
    return { test: (n) => set.includes(n), label: nums.join(' or ') };
  }
  return undefined;
}

/** "add 2 to the number you have picked", "deduct 1 from your total". */
const ADJUST = /\b(add|deduct|subtract|take away)\s+(\d+)\s+(?:to|from)\s+(?:the|this|your)\s+(?:number|total|score)\b/i;
/** "if your current ENDURANCE points total is 10 or more, add 2; ... is 9 or less, deduct 1". */
const ADJUST_SHORT = /\b(add|deduct|subtract)\s+(\d+)\s*$/i;

function sentencesOf(text: string): string[] {
  return text.replace(/\s+/g, ' ').replace(/\b(i\.e|e\.g)\./g, (m) => m.replace(/\./g, '․')).split(/(?<=[.!?])\s+(?![^(]*\))/).map((s) => s.replace(/․/g, '.').trim()).filter(Boolean);
}

/** The section's number-picking, if it then chooses by the number or says what each number does. */
export function randomPick(section: Element): RandomPick | undefined {
  const paragraphs = Array.from(section.querySelectorAll('p'));
  const choices = paragraphs.filter((p) => p.classList.contains('choice'));
  const ranges = choices.map((p) => numberRange(p.textContent ?? ''));
  const text = paragraphs.filter((p) => !p.classList.contains('choice') && !/\bcombat\b/.test(p.className));
  // The last paragraph before the choices that mentions the table.
  const asks = text.filter((p) => /Random Number Table|pick a number/i.test(p.textContent ?? ''));
  const paragraph = asks[asks.length - 1];
  if (!paragraph) return undefined;
  const after = text.slice(text.indexOf(paragraph));
  const outcomes = outcomesIn(after);
  const gold = goldAmount(after.map((p) => p.textContent ?? '').join(' ').replace(/\s+/g, ' '));
  if (ranges.filter(Boolean).length < 2 && !outcomes.length && !gold) return undefined;
  const modifiers: Omit<Modifier, 'applies'>[] = [];
  let zeroIsTen = false;
  for (const p of after) {
    const t = p.textContent ?? '';
    if (/\(\s*0\s*=\s*10(?:\s+Gold Crowns?)?\s*\)|\b0 (?:counts|is counted|is treated) as (?:10|ten)\b|\bzero (?:counts|is counted) as (?:10|ten)\b/i.test(t)) zeroIsTen = true;
    for (const sentence of sentencesOf(t)) {
      for (const clause of sentence.split(/;\s*/)) {
        const m = ADJUST.exec(clause) ?? (/\b(number|total|score)\b/i.test(sentence) && /\bENDURANCE\b/.test(clause) ? ADJUST_SHORT.exec(clause.replace(/[.,)]+$/, '')) : null);
        if (!m) continue;
        const n = Number(m[2]);
        modifiers.push({ delta: /^add$/i.test(m[1]) ? n : -n, text: clause.replace(/^(also|now),?\s*/i, '').replace(/^\w/, (x) => x.toUpperCase()) });
      }
    }
  }
  return { paragraph, zeroIsTen, modifiers, ranges, outcomes, ...(gold ? { gold } : {}) };
}

/** Whether an adjustment applies to the character: by discipline, item or ENDURANCE; undefined if unclear. */
export function modifierApplies(text: string, c: Character | undefined): boolean | undefined {
  return modifierCheck(text, c)?.met;
}

/** The same, with the reason: "You have Hunting", "Your ENDURANCE is 18". No label when it always applies. */
export function modifierCheck(text: string, c: Character | undefined): { met: boolean; label?: string } | undefined {
  const cond = /\b(?:if|unless)\b[^;:]*?(?=,\s*(?:you\s+(?:may\s+)?|remember to\s+)?(?:add|deduct|subtract)\b|$)/i.exec(text)?.[0];
  if (!cond) return /^(?:(?:now|also|then),?\s+)?(add|deduct|subtract|take away|remember)\b/i.test(text) ? { met: true } : undefined;
  if (!c) return undefined;
  // "...your current ENDURANCE points score is 10 or higher".
  const ep = /\bENDURANCE\b[^,;]*?\b(\d+)\s+or\s+(lower|less|below|fewer|higher|more|above|greater)\b|\bENDURANCE\b[^,;]*?\b(higher|more|greater|lower|less|fewer) than (\d+)/i.exec(cond);
  if (ep) {
    const n = Number(ep[1] ?? ep[4]);
    const word = (ep[2] ?? ep[3]).toLowerCase();
    const up = /higher|more|above|greater/.test(word);
    const met = ep[1] ? (up ? c.endurance >= n : c.endurance <= n) : up ? c.endurance > n : c.endurance < n;
    return { met: /\bunless\b/i.test(cond) ? !met : met, label: `Your ENDURANCE is ${c.endurance}` };
  }
  // Rank, Lore-circles and the like aren't on the Action Chart.
  if (/\brank\b|Lore-circle|\bfor every\b/i.test(cond)) return undefined;
  const parsed = choiceCondition(cond);
  if (!parsed || parsed.kind === 'gold') return undefined;
  const check = checkChoice(parsed, c);
  if (!check) return undefined;
  // "Grand Weaponmastery with Bow": the discipline is only half of it.
  const weapon = /\bwith (?:a |the )?(\p{Lu}[\p{L}-]*)/u.exec(cond)?.[1];
  if (weapon && check.met && !parsed.negated && !c.skilledWeapons.some((w) => w.toLowerCase().includes(weapon.toLowerCase()))) return { met: false, label: `Not with ${weapon}` };
  return { met: check.met, label: check.label };
}

/** The number to choose by: the pick (0 as ten if the text says so) plus the adjustments that are on. */
export function pickTotal(pick: RandomPick, roll: number, on: boolean[]): number {
  const base = roll === 0 && pick.zeroIsTen ? 10 : roll;
  return pick.modifiers.reduce((sum, m, i) => sum + (on[i] ? m.delta : 0), base);
}
