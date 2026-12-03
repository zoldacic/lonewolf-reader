// Choices that depend on a discipline ("If you have the Kai Discipline of Tracking, turn to 67").
import type { Character } from './character';
import { RULES } from './rules';

export interface ChoiceCheck {
  /** Whether the character can take this choice. */
  met: boolean;
  /** What to show, e.g. "You have Tracking" or "Requires Tracking, which you don't have". */
  label: string;
}

/** Every discipline name in every series, longest first so "Grand Huntmastery" wins over "Huntmastery". */
const ALL = [...new Set(Object.values(RULES).flatMap((r) => r.disciplines))].sort((a, b) => b.length - a.length);
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export interface ChoiceCondition { names: string[]; all: boolean; negated: boolean }

/**
 * The disciplines a choice's condition names, and whether it asks for them or for their absence.
 * `earlier` are disciplines named by the section's previous choices, for "this Discipline" / "neither of these".
 */
export function choiceCondition(text: string, earlier: { last: string[]; seen: string[] } = { last: [], seen: [] }): ChoiceCondition | undefined {
  const t = text.replace(/\s+/g, ' ');
  // The condition is what comes before "turn to".
  const cond = t.split(/\bturn(?:ing)? to\b/i)[0];
  if (!/\b(if|unless)\b/i.test(cond)) return undefined;
  // "...or choose not to use them" is open to everyone.
  if (/\b(choose|chose|wish|want) not to\b|\bdo not wish\b|\bdon['’]t wish\b/i.test(cond)) return undefined;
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
    if (!names.length) return undefined;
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
  const earlier = { last: [] as string[], seen: [] as string[] };
  return choiceTexts.map((t) => {
    const c = choiceCondition(t, earlier);
    if (c && !c.negated) {
      earlier.last = c.names;
      earlier.seen = [...new Set([...earlier.seen, ...c.names])];
    }
    return c;
  });
}

/** Whether the character meets a choice's discipline condition; undefined if the choice has none. */
export function checkChoice(c: ChoiceCondition | undefined, character: Character | undefined): ChoiceCheck | undefined {
  if (!character || !c) return undefined;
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
