// Stretches of a book where Hunting finds no food, set by one section and lifted by a later one:
// "The Kai Discipline of Hunting cannot be used when instructed to eat a Meal on your journey through the
// Wildlands" (Book 2, §346) until "You are leaving the Wildlands ... and may once again use Hunting" (§150).
import type { Gamebook } from './gamebook';

export interface HuntingBan {
  /** Where the text said so. */
  section: string;
  /** The rule as written. */
  text: string;
  /** The disciplines it names: "If you only possess the Kai Discipline of Hunting—not Huntmastery". */
  disciplines: string[];
}

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
const sentences = (text: string) => clean(text).split(/(?<=[.!?])\s+/).map((s) => s.replace(/^\(|\)$/g, ''));
const NEGATIVE = /\b(cannot|unable|not be used|may not|can['’]t|not able|no longer)\b/i;
/** Lasting: a journey or a region entered, not "in this instance". */
const LASTING = /\b(on your journey through|have entered|no longer)\b/i;
const AGAIN = /\b(?:may|can) once again use\b[^.]*\bHunt/i;
const NAMES = ['Grand Huntmastery', 'Huntmastery', 'Hunting'];

/** The ban a section's text sets, or `null` when it lifts one; undefined if it says nothing either way. */
export function huntingRule(text: string): Omit<HuntingBan, 'section'> | null | undefined {
  let rule: Omit<HuntingBan, 'section'> | null | undefined;
  for (const s of sentences(text)) {
    if (AGAIN.test(s)) rule = null;
    else if (/\bHunt/.test(s) && NEGATIVE.test(s) && LASTING.test(s)) {
      // Names after "not" are spared: "—not Huntmastery—".
      let rest = s;
      const disciplines: string[] = [];
      for (const n of NAMES) {
        const re = new RegExp(`(\\bnot\\s+)?\\b${n}\\b`);
        const m = re.exec(rest);
        if (!m) continue;
        rest = rest.replace(re, ' ');
        if (!m[1]) disciplines.push(n);
      }
      rule = { text: s, disciplines: disciplines.length ? disciplines : ['Hunting'] };
    }
  }
  return rule;
}

/** The ban in force at the end of a path through the book, if any. */
export function huntingBan(gb: Gamebook, path: string[]): HuntingBan | undefined {
  let ban: HuntingBan | undefined;
  for (const id of path) {
    const section = gb.sections.get(id);
    if (!section) continue;
    const text = Array.from(section.querySelectorAll('p')).filter((p) => !/\bchoice\b/.test(p.className)).map((p) => p.textContent ?? '').join(' ');
    const rule = huntingRule(text);
    if (rule === null) ban = undefined;
    else if (rule) ban = { ...rule, section: id };
  }
  return ban;
}

/** Whether the ban stops this character's Hunting-type discipline. */
export function bans(ban: HuntingBan | undefined, discipline: string | undefined): boolean {
  return !!ban && !!discipline && ban.disciplines.includes(discipline);
}
