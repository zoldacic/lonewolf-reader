import type { Series } from './books';
import { RULES } from './rules';
import { randomNumber } from './random';

export interface Character {
  series: Series;
  combatSkill: number;
  endurance: number;
  maxEndurance: number;
  disciplines: string[];
  /** Disciplines from an earlier series (e.g. Kai disciplines kept in Magnakai). */
  previousDisciplines: string[];
  /** Weapon(s) the Weaponskill-type discipline applies to. */
  skilledWeapons: string[];
  weapons: string[];
  backpack: string[];
  meals: number;
  specialItems: string[];
  gold: number;
  notes: string;
}

export function rollStats(series: Series, rng: () => number = Math.random) {
  const r = RULES[series];
  return {
    combatSkill: r.baseCombatSkill + randomNumber(rng),
    endurance: r.baseEndurance + randomNumber(rng),
  };
}

export function newCharacter(series: Series, combatSkill: number, endurance: number): Character {
  return {
    series,
    combatSkill,
    endurance,
    maxEndurance: endurance,
    disciplines: [],
    previousDisciplines: [],
    skilledWeapons: [],
    weapons: [],
    backpack: [],
    meals: 0,
    specialItems: [],
    gold: 0,
    notes: '',
  };
}

/**
 * Prepare a character from a finished book for the next one: Endurance is
 * restored to maximum, everything else is kept. Entering a new series keeps
 * the old disciplines aside and starts the new series' list empty.
 */
export function carryOver(prev: Character, nextSeries: Series): Character {
  const c: Character = structuredClone(prev);
  c.endurance = c.maxEndurance;
  if (nextSeries !== prev.series) {
    c.previousDisciplines = [...prev.previousDisciplines, ...prev.disciplines];
    c.disciplines = [];
    c.skilledWeapons = [];
    c.series = nextSeries;
  }
  return c;
}

/** How many disciplines a character should pick before starting this book. */
export function disciplinesToPick(c: Character, series: Series, carried: boolean): number {
  const r = RULES[series];
  if (c.disciplines.length < r.startingDisciplines) return r.startingDisciplines - c.disciplines.length;
  // One new discipline per completed book within the same series.
  return carried ? 1 : 0;
}

export function hasDiscipline(c: Character | undefined, name: string): boolean {
  return !!c && c.disciplines.includes(name);
}

export function canHeal(c: Character | undefined): boolean {
  if (!c) return false;
  const r = RULES[c.series];
  return r.healingBuiltIn || r.healing.some((d) => c.disciplines.includes(d));
}

export function backpackCount(c: Character): number {
  return c.backpack.length + c.meals;
}

export interface CombatModifiers {
  mindblast: boolean;
  weaponskill: boolean;
  unarmed: boolean;
  extra: number;
}

/** Default modifiers for a fight, from the character's disciplines and weapons. */
export function defaultModifiers(c: Character): CombatModifiers {
  const r = RULES[c.series];
  return {
    mindblast: !!r.mindblast && hasDiscipline(c, r.mindblast.name),
    weaponskill:
      !!r.weaponskill &&
      hasDiscipline(c, r.weaponskill.name) &&
      c.weapons.some((w) => c.skilledWeapons.includes(w)),
    unarmed: r.unarmedPenalty > 0 && c.weapons.length === 0,
    extra: 0,
  };
}

export function effectiveCombatSkill(c: Character, m: CombatModifiers): number {
  const r = RULES[c.series];
  let cs = c.combatSkill + m.extra;
  if (m.mindblast && r.mindblast) cs += r.mindblast.bonus;
  if (m.weaponskill && r.weaponskill) cs += r.weaponskill.bonus;
  if (m.unarmed) cs -= r.unarmedPenalty;
  return cs;
}
