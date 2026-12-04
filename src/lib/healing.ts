// Healing-type disciplines (Healing, Curing, Deliverance) restore 1 ENDURANCE point for each new
// section passed without a fight or a loss of ENDURANCE. What happened is kept so the section can say so.
import { canHeal, type Character } from './character';
import { chartEffects } from './chartnotes';
import { checkChoice } from './choices';
import { combatsIn, isNumberedId } from './gamebook';
import { RULES } from './rules';

export interface HealNote {
  /** The section it happened on arrival at. */
  section: string;
  /** The discipline that did it, e.g. "Healing". */
  discipline: string;
  /** ENDURANCE after healing. */
  to: number;
  max: number;
  /** Nothing restored: the book's limit (New Order: 10 points) is used up. */
  capped?: boolean;
}

export function healingDiscipline(c: Character): string {
  const r = RULES[c.series];
  return r.healing.find((d) => c.disciplines.includes(d)) ?? r.healing[0] ?? 'Healing';
}

/**
 * Healing on arriving at `target` for the first time: the character after it, the points restored
 * so far in the book, and the note to show (undefined when healing doesn't come into it).
 */
export function healOnArrival(
  character: Character | undefined, target: string, section: Element | undefined, visited: string[], healed = 0,
): { character: Character | undefined; healed: number; note?: HealNote } {
  const same = { character, healed };
  if (!character || !section || !isNumberedId(target) || visited.includes(target) || !canHeal(character)) return same;
  if (combatsIn(section).length > 0 || character.endurance <= 0 || character.endurance >= character.maxEndurance) return same;
  if (losesEndurance(section, character)) return same;
  const discipline = healingDiscipline(character);
  const cap = RULES[character.series].healingCapPerBook;
  if (cap !== undefined && healed >= cap) {
    return { ...same, note: { section: target, discipline, to: character.endurance, max: character.maxEndurance, capped: true } };
  }
  const to = character.endurance + 1;
  return {
    character: { ...character, endurance: to },
    healed: healed + 1,
    note: { section: target, discipline, to, max: character.maxEndurance },
  };
}

/**
 * The text takes ENDURANCE on arrival ("You stumble backwards, clutching your burnt face. Lose 2 ENDURANCE
 * points."): a section of injury, not of rest. A loss only on some outcome the reader picks doesn't count.
 */
function losesEndurance(section: Element, character: Character): boolean {
  return chartEffects(section).some(({ effects }) => effects.some((e) =>
    e.kind === 'endurance' && e.delta < 0 && !e.optional && (!e.cond || checkChoice(e.cond, character)?.met !== false)));
}
